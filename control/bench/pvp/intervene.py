"""Reproduce Blue's matched interventions, Red's search and the frozen referee."""
import argparse
import gzip
import hashlib
import json
import math
from itertools import product
from pathlib import Path

import numpy as np

import blue
import intervene_blue as learner
import intervene_red as enemy
import intervene_referee as ref
import pivot
import rush_gate as gate
import short_reply as short
import tick_reply as tick
from hybrid_report import key, totals
from referee import describe, paired

HERE = Path(__file__).resolve().parent
MODEL = HERE/'intervene-model.json'
RESULTS = HERE/'intervene-results.json'
POOL = ('4/switch', '6/weave', '6/darts/4', '9/whip/11', '10/wave/12', '8/flames/14', '7/counter/10', '12/feint/7')
TRAIN = ('blue', 'screen', 'final')


def option(policy):
    kit, plan = short.fighter(short.BASE)
    rule = short.PRIOR['rule']
    check = dict(tick=rule['tick'], delay=0, cues=rule['cues'], intervene=policy)
    return kit, dict(plan, rushRead=dict(plan['rushRead'], recheck=check))


def blue_batch():
    return tick.schedule(102000000, 16, {a: option(dict(force=a)) for a in learner.ARMS}, POOL)


def detail(g, result):
    step = result['step'][g['side']]
    return step.get('intervention', {})


def play(root, stage, batch, jobs):
    return pivot.collect(root, stage, batch, jobs, size=1600, detail=detail)


def fighter(state, name, deep=True, dm=False):
    if name == 'frontier' or not deep or dm:
        return blue.release('frontier', deep, dm)
    if name == 'rush':
        return short.fighter(short.BASE)
    if name == 'blue':
        return option(state['blue']['policy'])
    raise ValueError(name)


def fixtures(stage, state):
    def actor(name, deep=True, dm=False):
        return fighter(state, name, deep, dm)

    if stage == 'blue':
        return blue_batch()
    if stage in ('screen', 'final'):
        names = enemy.POOL if stage == 'screen' else state['screen']['order'][:3]
        first, count = (102002000, 10) if stage == 'screen' else (102003000, 24)
        return tick.schedule(first, count, {a: actor(a) for a in ('rush', 'blue')}, names)
    return ref.fixtures(stage, actor, state['counter'])


def checked(raw, batch):
    rows = tick.checked(raw, batch)
    for g in batch[0]:
        r = rows[key(g)]
        setting = g['mobile'][g['side']].get('rushRead', {}).get('recheck', {}).get('intervene')
        if 'frames' not in r:
            if 'choice' in r or 'holdStats' in r or (setting and g['rival'] in POOL + enemy.POOL + ref.RESERVED):
                raise ValueError('Unexpected or missing intervention log')
            continue
        if not setting or r['rush'] != 3:
            raise ValueError('Unscheduled decision')
        frames = r['frames']
        if len(frames) > len(learner.TICKS) or any(
                len(x) != learner.WIDTH or x[0] != 1 or not all(map(math.isfinite, x)) for x in frames):
            raise ValueError('Invalid visible features')
        reached = [t for t in learner.TICKS if t < r['ticks']]
        choice = setting.get('force') or learner.choose(setting, frames)
        if choice != 'rush' and int(choice.split('/')[0]) not in reached:
            choice = 'rush'
        count = len(reached) if choice == 'rush' else reached.index(int(choice.split('/')[0]))+1
        if len(frames) != count or r['choice'] != choice:
            raise ValueError('Engine and replay choices differ')
        if choice == 'rush':
            if 'holdStats' in r:
                raise ValueError('Abstention held a weapon')
        else:
            stats = r['holdStats']
            if not 0 <= stats['completed'] <= stats['started'] <= 1:
                raise ValueError('Expected at most one attack')
    return list(rows.values())


def train(read):
    state = dict(safety=50)
    for stage in TRAIN:
        batch = fixtures(stage, state)
        rows = checked(read(stage, batch), batch)
        if stage == 'blue':
            state[stage] = learner.fit(rows)
        else:
            state[stage] = enemy.rank(rows)
    state['counter'] = state['final']['order'][0]
    return state


def fixed_batch():
    first, count, foes = ref.design('primary', None)
    actors = {name: option(dict(force=name)) for name in ('8/darts', '8/flames')}
    return tick.schedule(first, count, actors, foes)


def evaluate(root, state, jobs):
    for stage in ref.TEST:
        batch = fixtures(stage, state)
        rows = checked(play(root, stage, batch, jobs), batch)
        report = ref.score(stage, rows)
        print(stage, report['panel']['fighters']['blue'], flush=True)
    fixed = fixed_batch()
    checked(play(root, 'fixed', fixed, jobs), fixed)
    confirm = fixtures('confirm', state)
    checked(play(root, 'confirm', confirm, jobs), confirm)
    late = late_batch(state)
    checked(play(root, 'late', late, jobs), late)


def late_batch(state):
    policy = state['blue']['policy']
    masked = dict(policy, weights=[[[0]*18 for _ in learner.STYLES], *policy['weights'][1:]])
    first, count, foes = ref.design('primary', None)
    return tick.schedule(first, count, {'late': option(masked)}, foes)


def diagnostics(primary, fixed, late):
    """Reuse the primary matchups for timing contrasts. Keep one seed as a unit."""
    all_rows = primary + fixed + late
    lookup = {key(r): r for r in all_rows}
    first, n, foes = ref.design('primary', None)
    seeds = range(first, first+n)
    weights = np.random.default_rng(235).multinomial(n, np.full(n, 1/n), 5000)
    values, stats = {}, {}
    for a in ('blue', 'rush', '8/darts', '8/flames', 'late'):
        groups = [[lookup[s, a, b, i] for b in foes for i in (0, 1)] for s in seeds]
        values[a] = np.stack([totals(g) for g in groups])
        stats[a] = dict(**describe(values[a].sum(axis=0)), **ref.activity([r for g in groups for r in g]))
    counts = {}
    for i in (0, 1):
        counts[str(i)] = ref.activity([r for r in primary if r['candidate'] == 'blue' and r['side'] == i])
    identical = 0
    for s, i in product(seeds, (0, 1)):
        contexts = set()
        for b in foes:
            current = lookup[s, 'blue', b, i]
            contexts.add(tuple(current['frames'][0]))
            for a in ('8/darts', '8/flames', 'late'):
                other = lookup[s, a, b, i]
                if current['frames'][0] != other['frames'][0]:
                    raise ValueError('Mismatched timing context')
                if current['choice'] == other['choice'] and not gate.same(current, other):
                    raise ValueError('Same decision changed the outcome')
                if other['choice'] == 'rush' and not gate.same(other, lookup[s, 'rush', b, i]):
                    raise ValueError('Late abstention changed the outcome')
        identical += len(contexts) == 1
    pairs = [('blue', '8/darts'), ('blue', '8/flames'), ('late', 'blue'), ('late', 'rush')]
    return dict(fighters=stats, bySeat=counts, identicalEarlyContexts=identical,
                comparisons={a+'-'+b: paired(values[a], values[b], weights) for a, b in pairs})


def archive(stage):
    return gzip.decompress((HERE/'league'/f'intervene-{stage}.jsonl.gz').read_bytes())


def report(state, raw):
    data, counts, hashes = {}, {}, {}
    seen = set()
    for stage in (*TRAIN, *ref.TEST, 'confirm', 'fixed', 'late'):
        block = raw(stage)
        counts[stage] = len(block.splitlines())
        hashes[stage] = hashlib.sha256(block).hexdigest()
        seeds = {json.loads(line)['seed'] for line in block.splitlines()}
        if stage in ('fixed', 'late'):
            if seeds != primary_seeds:
                raise ValueError('Unpaired diagnostic')
            continue
        if seeds & seen:
            raise ValueError('Overlapping training or test seeds')
        seen.update(seeds)
        if stage in TRAIN:
            continue
        rows = checked(block, fixtures(stage, state))
        data[stage] = ref.score(stage, rows)
        chosen = [r for r in rows if ref.choice(r) != 'rush']
        data[stage]['completed'] = sum(r['holdStats']['completed'] for r in chosen)
        if stage == 'primary':
            primary_seeds, primary = seeds, rows
    fixed = checked(raw('fixed'), fixed_batch())
    late = checked(raw('late'), late_batch(state))
    timing = diagnostics(primary, fixed, late)
    return dict(safety=50, seeds=len(seen), training=sum(counts[s] for s in TRAIN),
                evaluation=sum(counts[s] for s in ref.TEST), starts=counts, sha256=hashes, **data, timing=timing)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'evaluate', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    if args.action == 'verify':
        state = train(lambda s, b: archive(s))
        if state != json.loads(MODEL.read_text()) or report(state, archive) != json.loads(RESULTS.read_text()):
            raise ValueError('Changed intervention policies or results')
        print('Reproduced the Blue policy, Red search and referee results')
        return
    if not args.root or args.jobs < 1:
        parser.error('Use a fresh output directory and at least one worker')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if args.action == 'train':
        state = train(lambda s, b: play(root, s, b, args.jobs))
        gate.save(root/MODEL.name, state)
        return
    frozen = json.loads(MODEL.read_text())
    if json.loads((root/MODEL.name).read_text()) != frozen or train(lambda s, b: raw(s)) != frozen:
        raise ValueError('Expected the frozen training run')
    evaluate(root, frozen, args.jobs)
    gate.save(root/RESULTS.name, report(frozen, raw))


if __name__ == '__main__':
    main()
