"""Train one survival-aware Blue against frozen sparring partners at safety 50."""
import argparse
from collections import defaultdict
from fractions import Fraction
import gzip
import hashlib
import json
from pathlib import Path

import pivot
import population as league
import wide_blue
import wide_pool as pool
import wide_referee as ref
from rush_gate import save

HERE = Path(__file__).resolve().parent
MODEL = HERE/'wide-model.json'
RESULTS = HERE/'wide-results.json'
REPEAT = HERE/'wide-repeat.json'
TRAIN = ('gen0', 'gen1', 'gen2', 'validate')
CONTROLS = ('prior', 'neutral')
MODES = ('escape', 'deathmatch')


def schedule(stage, history):
    index = TRAIN.index(stage)
    if index != len(history):
        raise ValueError('Wrong training checkpoint')
    if stage == 'validate':
        candidates = dict(prior=wide_blue.prior(), neutral=wide_blue.baseline())
        for i, entry in enumerate(history):
            if entry['policy'] not in candidates.values():
                candidates[f'g{i}'] = entry['policy']
        count = 8
    else:
        candidates = wide_blue.population(history)
        count = 2
    games, networks = [], {}
    # Each opponent, level and mode gets its own seeds, shared across candidates.
    for j, cell in enumerate(pivot.HISTORY):
        deep, dm = cell.endswith('30'), cell.startswith('deathmatch')
        actors = {n: league.entrant('blue', p, deep, dm) for n, p in candidates.items()}
        for k, foe in enumerate(pool.TRAIN):
            seed = 105000000 + 1000*index + (j*len(pool.TRAIN)+k)*count
            rivals = {foe: pool.fighter(foe, deep, dm)}
            group, nets = pivot.schedule(seed, count, actors, rivals, deep, dm)
            for name, net in nets.items():
                if networks.setdefault(cell+'/'+name, net) != net:
                    raise ValueError('Inconsistent network')
            for g in group:
                g['agents'] = [cell+'/'+name if name else None for name in g['agents']]
            games.extend(group)
    return candidates, (games, networks)


def measure(rows):
    """Compute exact fractions for ranking. Count a mutual knockout as a death."""
    alive = sum(not r['dead'][0] for r in rows)
    wins = sum(r['dead'] == [False, True] for r in rows)
    return Fraction(5*wins + 4*alive, 5*len(rows)), Fraction(alive, len(rows))


def profile(rows):
    scores = {}
    for mode in MODES:
        fights = [r for r in rows if r['cell'].startswith(mode)]
        groups = defaultdict(list)
        for r in fights:
            groups[r['rival']].append(r)
        if set(groups) != set(pool.TRAIN) or len({len(g) for g in groups.values()}) != 1:
            raise ValueError('Uneven opponent exposure')
        utility, survival = measure(fights)
        ordered = sorted((measure(g)[0], n) for n, g in groups.items())
        tail = sum(v for v, _ in ordered[:3])/3
        scores[mode] = dict(utility=utility, survival=survival, tail=tail,
                            objective=(2*utility+tail+survival)/4,
                            weakest=[n for _, n in ordered[:3]],
                            wins=sum(r['dead'] == [False, True] for r in fights),
                            deaths=sum(r['dead'][0] for r in fights), starts=len(fights))
    return scores


def objective(modes, prior):
    penalty = max([Fraction(0)] + [prior[m]['survival'] - modes[m]['survival'] for m in MODES])
    return sum(modes[m]['objective'] for m in MODES)/2 - penalty


def trace(row):
    return (tuple(row['dead']), row['ticks'], tuple(row['direct']), tuple(row['poison']), row['result'])


def select(candidates, rows):
    """Report the raw winner separately from the strongest distinct new policy."""
    games = {name: [] for name in candidates}
    for r in rows:
        games[r['candidate']].append(r)
    signatures, modes, scores = {}, {}, {}
    for name, fights in games.items():
        fights.sort(key=lambda r: (r['seed'], r['side']))
        signatures[name] = tuple(map(trace, fights))
        modes[name] = profile(fights)
    ranks = {name: objective(m, modes['prior']) for name, m in modes.items()}
    for name, fights in games.items():
        changed = {c: sum(x != y for x, y in zip(signatures[name], signatures[c], strict=True))
                   for c in CONTROLS}
        logs = [r['population'] for r in fights]
        scores[name] = dict(objective=float(ranks[name]), exact=str(ranks[name]), changed=changed,
                            actions=list(map(sum, zip(*(log['actions'] for log in logs), strict=True))))
        for mode in MODES:
            scores[name][mode] = {k: float(v) if isinstance(v, Fraction) else v
                                  for k, v in modes[name][mode].items()}

    def rank(name):
        m = modes[name]
        return (ranks[name], min(m[k]['survival'] for k in MODES),
                sum(m[k]['utility'] for k in MODES), name == 'prior')

    order = sorted(candidates, key=rank, reverse=True)
    unique = {}
    for name in order:
        if name not in CONTROLS and all(scores[name]['changed'].values()):
            unique.setdefault(signatures[name], name)
    if not unique:
        raise ValueError('No distinct Blue challenger')
    champion, *others = unique.values()
    runner = others[0] if others else 'prior'
    return dict(winner=order[0], champion=champion, policy=candidates[champion],
                runnerName=runner, runner=candidates[runner], scores=scores)


def train(read):
    history = []
    for stage in TRAIN:
        candidates, batch = schedule(stage, history)
        result = select(candidates, league.checked(read(stage, batch), batch))
        print(stage, result['champion'], result['winner'],
              {n: round(s['objective'], 5) for n, s in result['scores'].items()}, flush=True)
        if stage == 'validate':
            return dict(safety=50, history=history, final=result)
        history.append(result)


def play(root, stage, batch, jobs):
    return pivot.collect(root, stage, batch, jobs, size=4000, detail=league.detail)


def fixtures(stage, model):
    def actor(name, deep, dm):
        if name == 'blue':
            return league.entrant('blue', model['final']['policy'], deep, dm)
        return pool.fighter(name, deep, dm)
    return ref.fixtures(stage, actor)


def archive(stage):
    return gzip.decompress((HERE/'league'/f'wide-{stage}.jsonl.gz').read_bytes())


def report(model, read):
    seen, hashes, counts = set(), {}, {}
    blocks, records = {}, {}
    for stage in (*TRAIN, *ref.TEST):
        raw = read(stage)
        hashes[stage] = hashlib.sha256(raw).hexdigest()
        counts[stage] = len(raw.splitlines())
        seeds = {json.loads(line)['seed'] for line in raw.splitlines()}
        if seen & seeds:
            raise ValueError('Overlapping seed blocks')
        seen.update(seeds)
        if stage in ref.TEST:
            records[stage] = league.checked(raw, fixtures(stage, model))
            blocks[stage] = ref.score(stage, records[stage])
    return dict(safety=50, training=sum(counts[s] for s in TRAIN[:-1]), validation=counts['validate'],
                evaluation=sum(counts[s] for s in ref.TEST), seeds=len(seen), starts=counts, sha256=hashes,
                combined=ref.combined(records), **blocks)


def repeat(model, data):
    rows = league.checked(data, fixtures('repeat', model))
    return dict(sha256=hashlib.sha256(data).hexdigest(), **ref.score('repeat', rows))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'evaluate', 'repeat', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=8)
    args = parser.parse_args()
    if args.action == 'verify':
        model = train(lambda stage, batch: archive(stage))
        if model != json.loads(MODEL.read_text()) or report(model, archive) != json.loads(RESULTS.read_text()):
            raise ValueError('Changed Blue selection or results')
        if repeat(model, archive('repeat')) != json.loads(REPEAT.read_text()):
            raise ValueError('Changed reactive repeat')
        print('Reproduced Blue selection and paired comparisons')
        return
    if not args.root or not 1 <= args.jobs <= 9:
        parser.error('Specify a fresh directory and 1 to 9 workers')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if args.action == 'train':
        save(root/MODEL.name, train(lambda stage, batch: play(root, stage, batch, args.jobs)))
        return
    state = json.loads(MODEL.read_text())
    if json.loads((root/MODEL.name).read_text()) != state or train(lambda stage, batch: raw(stage)) != state:
        raise ValueError('Expected frozen Blue policy')
    if args.action == 'repeat':
        data = play(root, 'repeat', fixtures('repeat', state), args.jobs)
        save(root/REPEAT.name, repeat(state, data))
        return
    for stage in ref.TEST:
        batch = fixtures(stage, state)
        rows = league.checked(play(root, stage, batch, args.jobs), batch)
        result = ref.score(stage, rows)
        print(stage, {a: v['utility50'] for a, v in result['panel']['fighters'].items()}, flush=True)
    save(root/RESULTS.name, report(state, raw))


if __name__ == '__main__':
    main()
