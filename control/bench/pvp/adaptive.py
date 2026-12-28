"""Learn when to break off a late step-out cycle using only visible responses."""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
import json

import numpy as np

from walk_rl import (DELAYS, HERE, check_impact, collect, eligible, load, metrics,
                     quick, save, schedule, variant)
from mobile import utility

PEER = load(HERE/'walk-model.json')
STARTS = dict(train=82100000, test=82200000)
N = 384


def matches(stage):
    for m in schedule('test', PEER):
        yield dict(m, seed=STARTS[stage]+m['seed']-81300000)


def controls(root, jobs, stage):
    ms = list(matches(stage))
    rows = list(collect(root, ms, jobs))
    save(root/f'{stage}-controls.json', rows)
    print(stage, len(rows), 'controls', sum(bool(eligible(r)) for r in rows), 'adjacent', flush=True)
    return ms, rows


def observe(row):
    return (row['walk'] or {}).get('readout')


def option(policy):
    return dict(probe='tight', adaptive=policy)


def branches(root, jobs, stage, ms, base, policies):
    cases = [(i, d, a) for i, r in enumerate(base)
             if (eligible(r) if stage == 'train' else r['impact'] is not None)
             for d in DELAYS for a in policies]
    probes = [variant(ms[i], d, policies[a]) for i, d, a in cases]
    rows = {}
    with (root/f'{stage}-trials.jsonl').open('x') as out:
        for k, r in zip(cases, collect(root, probes, jobs), strict=True):
            before = base[k[0]]
            if before['log']:
                check_impact(before, r)
            elif r['impact'] != before['impact'] or r['log']:
                raise ValueError('Terminal impact changed')
            rows[k] = r
            out.write(json.dumps([*k, r])+'\n')
    print(stage, len(rows), 'trials', flush=True)
    return rows


def probe(root, jobs, ms, base):
    return branches(root, jobs, 'train', ms, base, dict(fixed=option('hold'), release=option('release')))


def paired(a, b):
    x, y = observe(a), observe(b)
    if x is None and y is None:
        if metrics(a) != metrics(b):
            raise ValueError('Changed outcomes before any adaptive decision')
        return
    if not x or not y or x['features'] != y['features'] or x['tick'] != y['tick']:
        raise ValueError('Decision mismatch')
    return x['features']


def value(r, safety):
    return (utility((r['wins'], r['survived'], 0), safety) + .20*quick(r)
            + .02*(r['post']-r['returns']))


def gain(features, model):
    return sum(x*w for x, w in zip(features, model['weights'], strict=True))


def fit(ms, base, trials):
    samples = []
    for (i, d, a), fixed in trials.items():
        if a != 'fixed':
            continue
        release = trials[i, d, 'release']
        features = paired(fixed, release)
        if features is None:
            continue
        s = ms[i]['safety']
        samples.append((features, value(release, s)-value(fixed, s), fixed, release))
    x = np.array([r[0] for r in samples])
    y = np.array([r[1] for r in samples])
    penalty = 32*np.eye(x.shape[1])
    penalty[0, 0] = 0
    model = dict(weights=np.linalg.solve(x.T@x + penalty, x.T@y).tolist())
    cells = {a: Counter() for a in ('fixed', 'release', 'adaptive')}
    changed = 0
    for features, _, fixed, release in samples:
        switch = gain(features, model) > 0
        changed += int(switch)
        for a, row in zip(cells, [fixed, release, release if switch else fixed], strict=True):
            cells[a].update(metrics(row))
    return model, dict(firstSeed=STARTS['train'], seeds=N, controls=len(base), trials=len(trials),
                       adjacent=sum(bool(eligible(r)) for r in base), decisions=len(samples),
                       releases=changed, scores=cells)


def read_trials(root, stage):
    with (root/f'{stage}-trials.jsonl').open() as f:
        return {(i, d, a): r for i, d, a, r in map(json.loads, f)}


def learn(root, ms, base, trials):
    model, training = fit(ms, base, trials)
    save(root/'adaptive-model.json', model)
    save(root/'adaptive-training.json', training)
    print('fit', training['decisions'], 'decisions', training['releases'], 'releases', flush=True)
    return model


def policies(model):
    return dict(pressure=None, previous=PEER, fixed=option('hold'), adaptive=option(model))


def evaluate(root, jobs, ms, base, model):
    return branches(root, jobs, 'test', ms, base, policies(model))


ACTORS = ('pressure', 'previous', 'fixed', 'adaptive')
PAIRS = [('fixed', 'pressure'), ('adaptive', 'pressure'), ('adaptive', 'fixed'), ('adaptive', 'previous')]
SIGNALS = ['returnMark', 'earlyMark', 'positiveMark', 'dealt', 'incomingSpell', 'prayerChange',
           'weaponChange', 'hpRise', 'unanswered', 'lowNoReturn']


def measures(r):
    out = metrics(r)
    read = observe(r)
    if read:
        out.update(dict(decisions=1, releases=int(read['release'])))
        out.update(dict(zip(SIGNALS, read['features'][12:], strict=True)))
    return out


def summarize(rows, weights):
    scores = {a: Counter() for a in ACTORS}
    delays = {d: {a: Counter() for a in ACTORS} for d in DELAYS}
    seeds = defaultdict(lambda: {a: Counter() for a in ACTORS})
    for seed, d, records in rows:
        for a, r in records.items():
            data = measures(r)
            scores[a].update(data)
            delays[d][a].update(data)
            seeds[seed][a].update(data)
    if len(seeds) != N:
        raise ValueError('Missing seeds')
    draws = {}
    for a in ACTORS:
        cells = [seeds[k][a] for k in sorted(seeds)]
        arr = np.array([[c['fights'], c['impacts'], c['wins'], c['survived'], c['converted'], c['quick'],
                         c['post']-c['returns']] for c in cells], dtype=float)
        draws[a] = weights @ arr
    intervals = {}
    for a, b in PAIRS:
        diff = draws[a]-draws[b]
        bounds = {}
        for i, name in enumerate(['wins', 'survived', 'converted', 'quick', 'net'], 2):
            delta = diff[:, i]*(1 if name == 'net' else 100)/draws[a][:, int(i >= 4)]
            bounds[name] = np.quantile(delta, [.025, .975]).round(3).tolist()
        intervals[f'{a}-{b}'] = bounds
    return dict(scores=scores, byDelay=delays, paired95=intervals)


def report(ms, base, trials, model):
    rows = []
    groups = defaultdict(list)
    sensitivity = Counter()
    examples = []
    for i, (m, r) in enumerate(zip(ms, base, strict=True)):
        seen = []
        for d in DELAYS:
            actors = {a: trials[i, d, a] if r['impact'] is not None else r for a in ACTORS}
            fixed, adaptive = actors['fixed'], actors['adaptive']
            features = paired(fixed, adaptive)
            if features is not None:
                decision = observe(adaptive)['release']
                seen.append((features, decision))
                if decision != (gain(features, model) > 0):
                    raise ValueError('Different inference on saved model')
                if not decision and metrics(adaptive) != metrics(fixed):
                    raise ValueError('Different outcomes without a policy change')
            row = (m['seed'], d, actors)
            groups[m['context']].append(row)
            rows.append(row)
        if len(seen) == len(DELAYS):
            sensitivity['allDelays'] += 1
            if len({choice for _, choice in seen}) > 1:
                sensitivity['changed'] += 1
                if all(x[:12] == seen[0][0][:12] for x, _ in seen):
                    sensitivity['onlyBehaviorChanged'] += 1
                    if seen[0][1] != seen[-1][1]:
                        examples.append(dict(seed=m['seed'], context=m['context'], side=m['side'],
                                             rival=m['rival'], immediate=observe(trials[i, 0, 'adaptive']),
                                             delayed=observe(trials[i, 3, 'adaptive'])))
    if len(groups) != 6 or any(len(g) != 2*N*len(DELAYS) for g in groups.values()):
        raise ValueError('Unbalanced panel')
    # Every bootstrap draw keeps all policies, seats and delays for a seed together.
    weights = np.random.default_rng(235).multinomial(N, np.full(N, 1/N), 5000).astype(float)
    return dict(firstSeed=STARTS['test'], seeds=N, controls=len(base), trials=len(trials),
                sensitivity=sensitivity, examples=examples,
                adjacent=sum(bool(eligible(r)) for r in base), pooled=summarize(rows, weights),
                panels={k: summarize(g, weights) for k, g in groups.items()})


def replay(root):
    from pursuit_rl import verify_ko
    ms = list(matches('test'))
    model = load(HERE/'adaptive-model.json')
    for i, d, ticks in [(69, 0, 178), (69, 3, 163), (568, 0, 139)]:
        verify_ko(root, f'adaptive-{i}-{d}', variant(ms[i], d, option(model)), ticks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=4)
    parser.add_argument('--replay', action='store_true')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    if args.replay:
        replay(root)
        return
    ms, base = controls(root, args.jobs, 'train')
    model = learn(root, ms, base, probe(root, args.jobs, ms, base))
    ms, base = controls(root, args.jobs, 'test')
    trials = evaluate(root, args.jobs, ms, base, model)
    save(root/'adaptive-results.json', report(ms, base, trials, model))


if __name__ == '__main__':
    main()
