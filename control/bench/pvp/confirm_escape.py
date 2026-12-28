"""Independent, paired safety 50 confirmation with frozen level 30 policies."""
import argparse
from collections import Counter
from pathlib import Path

import numpy as np

from isolate import EXTENDED, FOCUS, HERE, NETWORKS, START, episodes, load, metrics, panel, save, score, setup

FIRST = 85100000
COUNT = 1536
POLICIES = ('adaptive', 'full', 'neither')
BATCH = 768


def schedule():
    if COUNT % EXTENDED:
        raise ValueError('Use complete blocks of opponent assignments')
    for block in range(COUNT//EXTENDED):
        for m in panel('focus'):
            seed = FIRST + block*EXTENDED + m['seed']-START
            for arm in POLICIES:
                yield arm, setup(dict(m, seed=seed), arm)


def collect(root, jobs):
    trials = list(schedule())
    for start in range(0, len(trials), BATCH):
        group = trials[start:start+BATCH]
        path = root/f'block-{start:05}.json'
        rows = []
        for (arm, m), (_, row) in zip(group, episodes(root, [m for _, m in group], jobs,
                                                     size=BATCH, networks=NETWORKS), strict=True):
            stats = score(m, row)
            rows.append(dict(seed=m['seed'], side=m['side'], arm=arm, rival=m['rival'],
                             ticks=row['ticks'], end=row['outcome'], counts=metrics(stats)))
        save(path, rows)
        print('Completed', start+len(rows), 'of', len(trials), flush=True)


PAIRS = [('neither', 'full'), ('neither', 'adaptive'), ('full', 'adaptive')]
COLS = ['fights', 'impacts', 'wins', 'survived', 'converted', 'quick']


def read_trials(root):
    for start in range(0, COUNT*2*len(POLICIES), BATCH):
        yield from load(root/f'block-{start:05}.json')


def validate(rows):
    starts = set()
    for (arm, m), row in zip(schedule(), rows, strict=True):
        key = row['seed'], row['side'], row['arm']
        if (m['context'] != FOCUS or key != (m['seed'], m['side'], arm)
                or row['rival'] != m['rival'] or key in starts):
            raise ValueError('Unpaired or repeated fight')
        starts.add(key)
        s = row['counts']
        if not (s['fights'] == 1 and 0 <= s['quick'] <= s['converted'] <= s['wins'] <= s['survived'] <= 1
                and s['converted'] == s['wins']*s['impacts']):
            raise ValueError('Inconsistent outcome')
    if len(starts) != COUNT*2*len(POLICIES):
        raise ValueError('Incomplete test panel')


def totals(rows):
    scores = {a: Counter() for a in POLICIES}
    for row in rows:
        scores[row['arm']].update(row['counts'])
    return scores


def paired(rows, *, policies=POLICIES, count=COUNT, first=FIRST, pairs=PAIRS, include_utility=False):
    # Each seed is one independent unit. Draw both seats and all policies
    # together, recomputing the changing conversion denominator in each draw.
    cells = {a: np.zeros((count, 2, len(COLS)), dtype=int) for a in policies}
    for row in rows:
        cells[row['arm']][row['seed']-first, row['side']] = [row['counts'][k] for k in COLS]
    rng = np.random.default_rng(235)
    blocks = {a: data.sum(axis=1) for a, data in cells.items()}
    draws = {a: [] for a in policies}
    for _ in range(50):
        idx = rng.integers(count, size=(200, count))
        for a, data in blocks.items():
            draws[a].append(data[idx].sum(axis=1))
    draws = {a: np.vstack(parts) for a, parts in draws.items()}
    comparisons = {}
    for a, b in pairs:
        result = {}
        for i, name in enumerate(COLS[2:], 2):
            den = int(i >= 4)
            def rate(arm):
                return draws[arm][:, i]/draws[arm][:, den]
            interval = np.quantile(100*(rate(a)-rate(b)), [.025, .975])
            delta = cells[a][:, :, i] - cells[b][:, :, i]
            result[name] = dict(gained=int((delta > 0).sum()), lost=int((delta < 0).sum()),
                                diffPP95=interval.round(3).tolist())
        if include_utility:
            def value(arm):
                table = draws[arm]
                return (table[:, 2] + 0.8*table[:, 3])/table[:, 0]
            result['utility95'] = np.quantile(value(a)-value(b), [.025, .975]).round(6).tolist()
        comparisons[f'{a}-{b}'] = result
    return comparisons


def replay(root):
    from run import run
    from mobile_compare import compare_arena
    trials = list(schedule())
    for start, lengths in [(510, [102, 133, 93]), (489, [259, 222, 259])]:
        for j, expected in enumerate(lengths):
            arm, m = trials[3*start+j]
            plans = [dict(plan, network=NETWORKS[k]) if k else plan
                     for plan, k in zip(m['mobile'], m['agents'], strict=True)]
            paths = []
            for mode in ('arena', 'direct'):
                path = root/f'{start}-{arm}-{mode}'
                run(path, mode, m['seed'], 1, 2, [50, 50], mobile=plans, gear=m['gear'])
                paths.append(path)
            result = compare_arena(*paths)
            row, = load(paths[1]/'result.json')['results']
            draw = start == 510 and arm == 'full'
            if (result['frames'] != expected+1 or result['outcome'] != ('draw' if draw else 'ko')
                    or row['dead'][m['side']] or row['dead'][1-m['side']] == draw):
                raise ValueError('Benchmark replay changed')
            print(start, arm, result, flush=True)


def report(root):
    rows = list(read_trials(root))
    validate(rows)
    by_rival = {}
    by_delay = {}
    for row, (_, m) in zip(rows, schedule(), strict=True):
        delay = m['mobile'][1-m['side']]['reacquire']
        by_delay.setdefault(str(delay), []).append(row)
        by_rival.setdefault(row['rival'], []).append(row)
    return dict(context=FOCUS, firstSeed=FIRST, seeds=COUNT, rounds=len(rows),
                scores=totals(rows), paired=paired(rows),
                rivals={k: totals(v) for k, v in sorted(by_rival.items())},
                delays={k: totals(v) for k, v in sorted(by_delay.items())})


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
    collect(root, args.jobs)
    save(root/'escape-confirmation.json', report(root))


if __name__ == '__main__':
    main()
