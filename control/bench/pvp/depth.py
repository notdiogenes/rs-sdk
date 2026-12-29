"""Independently evolve Blue escape decisions at Wilderness levels 1 and 30."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

import depth_referee as ref
import pivot
import population as league
import tick_reply
import wide
import wide_pool as pool
from rush_gate import save

HERE = Path(__file__).resolve().parent
MODEL = HERE/'depth-model.json'
RESULTS = HERE/'depth-results.json'
WIDE = json.loads(wide.MODEL.read_text())['final']['policy']
SPLIT = wide.wide_blue.prior()
CONTROLS = {'wide': WIDE, 'split': SPLIT}
EXTRA = ('7/whip/13/prayer', '10/weave/12/weapon', '13/darts/16/cast')
TRAIN = tuple(f'L{level}-{g}' for g in ('0', '1', '2', 'check') for level in (1, 30))


def population(level, history):
    """Vary the three enabled styles independently, preserving the action mask."""
    rng = np.random.default_rng([235, 106, level, len(history)])
    base = np.array(WIDE['weights'][:3])
    previous = np.array(SPLIT['weights'][:3])
    leader = np.array(history[-1]['policy']['weights'][:3]) if history else base
    runner = np.array(history[-1]['runner']['weights'][:3]) if history else previous
    cross = .7*leader + .3*runner
    options = CONTROLS.copy()

    def add(name, matrix):
        policy = dict(weights=matrix.round(5).tolist()+WIDE['weights'][3:])
        if policy in options.values():
            raise ValueError('Duplicate policy')
        options[name] = policy

    noise = rng.normal(0, .04 if level == 1 else .09, leader.shape)
    if history:
        add('leader', leader)
    else:
        add('blend', cross)
    add('plus', leader + noise)
    add('minus', leader - noise)
    # Explore extra pressure on visible low health without suppressing
    # the inherited reaction to danger on the fighter's own side.
    finish = leader.copy()
    finish[:, 13] += rng.uniform(.2, .85, 3)
    finish[:, 12] -= rng.uniform(.1, .45, 3)
    add('finish', finish)
    approach = cross.copy()
    approach[:, [10, 11, 14, 15, 17, 19]] += rng.normal(0, .22, (3, 6))
    add('range', approach)
    mix = leader.copy()
    if level == 1:
        # Recover predecessor attack preferences, retaining the latest
        # weights for damage, spells and health.
        cols = [0, 1, 2, 3, 4, 5, 6, 19]
        mix[:, cols] = .75*previous[:, cols] + .25*leader[:, cols]
    else:
        # Test deference to the inherited Rush during visible changes.
        mix[:, [12, 14, 15, 16, 18]] -= rng.uniform(.05, .55, (3, 5))
        mix[:, 0] -= rng.uniform(.05, .35, 3)
    add('selective', mix)
    return options


def schedule(stage, history):
    label, step = stage.split('-')
    level = int(label[1:])
    deep = level == 30
    if step == 'check':
        candidates = CONTROLS.copy()
        for i, entry in enumerate(history):
            if entry['policy'] not in candidates.values():
                candidates[f'g{i}'] = entry['policy']
        count = 8
    else:
        candidates = population(level, history)
        count = 3
    actors = {n: league.entrant('blue', p, deep, False) for n, p in candidates.items()}
    opponents = {n: pool.fighter(n, deep, False) for n in pool.TRAIN}
    if deep:
        opponents.update({n: tick_reply.opponent(n) for n in EXTRA})
    games, networks = [], {}
    for i, (name, foe) in enumerate(opponents.items()):
        seed = 106000000 + 1000*TRAIN.index(stage) + count*i
        group, nets = pivot.schedule(seed, count, actors, {name: foe}, deep, False)
        networks.update(nets)
        games.extend(group)
    return candidates, (games, networks)


def stats(fights):
    groups = {}
    for r in fights:
        groups.setdefault(r['rival'], []).append(r)
    if len({len(g) for g in groups.values()}) != 1:
        raise ValueError('Unbalanced training schedule')
    points = {n: pivot.fifths(group) for n, group in groups.items()}
    lowest = sorted(points, key=points.get)[:3]
    return dict(starts=len(fights), wins=sum(r['dead'] == [False, True] for r in fights),
                deaths=sum(r['dead'][0] for r in fights), points=sum(points.values()),
                tail=sum(points[n] for n in lowest), weakest=lowest, foes=len(points),
                actions=list(map(sum, zip(*(r['population']['actions'] for r in fights), strict=True))))


def rank(level, score, baseline):
    excess = max(0, score['deaths'] - baseline['deaths'])
    if level == 1:
        return (-excess, score['wins'], -score['deaths'], score['tail'])
    # Exact numerator of .75 * mean + .25 * weakest-three mean
    # minus the positive survival shortfall, scaled by 60 * starts.
    return (9*score['points'] + score['foes']*score['tail'] - 60*excess,
            -score['deaths'], score['wins'])


def select(level, candidates, rows):
    groups = {name: [] for name in candidates}
    for row in rows:
        groups[row['candidate']].append(row)
    scores = {n: stats(fights) for n, fights in groups.items()}
    order = sorted(scores, key=lambda n: rank(level, scores[n], scores['wide']), reverse=True)
    distinct = {}
    traces = {n: tuple(wide.trace(r) for r in sorted(g, key=lambda r: (r['seed'], r['side'])))
              for n, g in groups.items()}
    for n in order:
        scores[n]['changed'] = {c: sum(a != b for a, b in zip(traces[n], traces[c], strict=True))
                                 for c in CONTROLS}
        if all(scores[n]['changed'].values()):
            distinct.setdefault(traces[n], n)
    if not distinct:
        raise ValueError('No distinct challenger')
    first, *others = distinct.values()
    second = others[0] if others else 'wide'
    return dict(winner=order[0], champion=first, runnerName=second, policy=candidates[first],
                runner=candidates[second], scores=scores)


def train(read):
    history = {'L1': [], 'L30': []}
    final = {}
    for stage in TRAIN:
        label, step = stage.split('-')
        candidates, batch = schedule(stage, history[label])
        result = select(int(label[1:]), candidates, league.checked(read(stage, batch), batch))
        print(stage, result['winner'], result['champion'],
              {n: (v['wins'], v['deaths']) for n, v in result['scores'].items()}, flush=True)
        if step == 'check':
            final[label] = result
        else:
            history[label].append(result)
    return dict(safety=50, history=history, final=final)


def fixtures(stage, model):
    def actor(name, deep, dm):
        if name == 'blue':
            policy = model['final']['L30' if deep else 'L1']['policy']
        elif name in CONTROLS:
            policy = CONTROLS[name]
        else:
            return pool.fighter(name, deep, dm)
        return league.entrant('blue', policy, deep, dm)
    return ref.fixtures(stage, actor)


def archive(stage):
    return gzip.decompress((HERE/'league'/f'depth-{stage}.jsonl.gz').read_bytes())


def report(model, read):
    seen, hashes, counts, blocks = set(), {}, {}, {}
    for stage in (*TRAIN, *ref.TEST):
        raw = read(stage)
        hashes[stage] = hashlib.sha256(raw).hexdigest()
        counts[stage] = len(raw.splitlines())
        seeds = {json.loads(line)['seed'] for line in raw.splitlines()}
        if seen & seeds:
            raise ValueError('Overlapping seed blocks')
        seen.update(seeds)
        if stage in ref.TEST:
            rows = league.checked(raw, fixtures(stage, model))
            blocks[stage] = ref.checked(stage, rows)
    tests = {s: ref.summarize([s], blocks) for s in ref.TEST}
    pooled = {mode: ref.summarize([s for s in ref.TEST if mode in s], blocks)
              for mode in ('escape', 'deathmatch', 'reactive')}
    return dict(safety=50, seeds=len(seen), starts=counts, sha256=hashes, tests=tests, pooled=pooled)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'evaluate', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=8)
    args = parser.parse_args()
    if args.action == 'verify':
        model = train(lambda stage, batch: archive(stage))
        if model != json.loads(MODEL.read_text()) or report(model, archive) != json.loads(RESULTS.read_text()):
            raise ValueError('Changed depth specialists or results')
        print('Reproduced both specialists, both test blocks and pooled estimates')
        return
    if not args.root or not 1 <= args.jobs <= 9:
        parser.error('Specify a fresh directory and 1 to 9 workers')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if args.action == 'train':
        save(root/MODEL.name, train(lambda stage, batch: wide.play(root, stage, batch, args.jobs)))
        return
    model = json.loads(MODEL.read_text())
    if json.loads((root/MODEL.name).read_text()) != model or train(lambda s, b: raw(s)) != model:
        raise ValueError('Expected frozen Blue specialists')
    for stage in ref.TEST:
        batch = fixtures(stage, model)
        rows = league.checked(wide.play(root, stage, batch, args.jobs), batch)
        block = ref.checked(stage, rows)
        results = ref.summarize([stage], {stage: block})
        print(stage, {n: (v['wins'], v['deaths']) for n, v in results['panel']['fighters'].items()}, flush=True)
    save(root/RESULTS.name, report(model, raw))


if __name__ == '__main__':
    main()
