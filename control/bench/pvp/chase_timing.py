"""Compare conventional chase with reserved Entangle against the original five policies."""
import argparse
from collections import Counter
from pathlib import Path

import numpy as np

import breakaway
import breakaway_report as evidence

BASE = breakaway.HERE / 'chase-timing'
NEW = 'repeatReserve'
ARMS = (*breakaway.ARMS, NEW)
BLOCKS = {30: ((1591000000, 192), (1592000000, 192)),
          1: ((1593000000, 48), (1594000000, 48))}


def prior_seeds():
    seeds = set()
    for level, blocks in breakaway.BLOCKS.items():
        for j, (start, count) in enumerate(blocks, 1):
            part = evidence.load(breakaway.BASE/f'level{level}-{j}.csv.gz')
            evidence.check(part, start, count)
            seeds.update(row['seed'] for row in part)
    return seeds


def archive(folder, level, block):
    first, n = BLOCKS[level][block-1]
    path = folder / f'level{level}-{block}.csv.gz'
    path.write_bytes(evidence.compact(folder, first, n, ARMS))
    return evidence.load(path)


def verify_or_write(folder, name, rows, verify):
    path = folder / name
    data = evidence.table(rows)
    if verify:
        if path.read_bytes() != data:
            raise ValueError(f'Stale {name}')
    else:
        path.write_bytes(data)


def score100(row):
    """Escape score at safety 50, scaled by 100."""
    return 100*(row['result'] == 'win') + 80*(row['result'] not in ('death', 'mutual'))


def breakdown(folder, verify):
    """Within-runner contrasts, transitions and the effect of the southward lead."""
    changes, switches = [], []
    # Reuse the primary report's within-block draws for comparable intervals.
    rng = np.random.default_rng(235)
    for level, blocks in BLOCKS.items():
        rows = []
        for j, (start, n) in enumerate(blocks, 1):
            part = evidence.load(folder/f'level{level}-{j}.csv.gz')
            evidence.check(part, start, n, ARMS)
            rows.extend(part)
        weights = np.hstack([rng.multinomial(n, np.full(n, 1/n), size=5000)
                             for _, n in blocks]).astype(float)
        for rival in ('all', *breakaway.RUNNERS):
            roster = {name: [r for r in rows if r['strategy'] == name and rival in ('all', r['runner'])]
                      for name in ('repeat', NEW, 'adaptive', 'reserve')}
            per_seed = 2*len(breakaway.RUNNERS) if rival == 'all' else 2

            def effect(values):
                means = np.array(values).reshape(-1, per_seed).mean(axis=1)
                ci = np.quantile(weights @ means / len(means), [.025, .975])
                return [round(float(x), 5) for x in (means.mean(), *ci)]

            for test, control in ((NEW, 'repeat'), (NEW, 'reserve'), ('reserve', 'adaptive')):
                pairs = list(zip(roster[test], roster[control], strict=True))
                counts = Counter((a['result'], b['result']) for a, b in pairs)
                labels = dict(level=level, runner=rival, strategy=test, control=control)
                for (after, before), n in sorted(counts.items()):
                    switches.append(dict(**labels, before=before, after=after, starts=n))
                for metric, outcomes in [('win', ('win',)), ('death', ('death', 'mutual')),
                                         ('exit', ('runner', 'both')), ('lost', ('lost',))]:
                    delta, lo, hi = effect([100*((a['result'] in outcomes)-(b['result'] in outcomes))
                                            for a, b in pairs])
                    changes.append(dict(**labels, metric=metric, starts=len(pairs),
                                        deltaPP=delta, low=lo, high=hi))
                delta, lo, hi = effect([score100(a)-score100(b) for a, b in pairs])
                changes.append(dict(**labels, metric='score100', starts=len(pairs),
                                    deltaPP=delta, low=lo, high=hi))
            # Compare the effect of reservation with and without a southward lead.
            wins = {key: np.array([int(r['result'] == 'win') for r in data])
                    for key, data in roster.items()}
            delta, lo, hi = effect(100*((wins[NEW]-wins['repeat'])-(wins['reserve']-wins['adaptive'])))
            changes.append(dict(level=level, runner=rival, strategy='reservationWithoutLead',
                                control='reservationWithLead', metric='win', starts=len(wins[NEW]),
                                deltaPP=delta, low=lo, high=hi))
    verify_or_write(folder, 'effects.csv', changes, verify)
    verify_or_write(folder, 'transitions.csv', switches, verify)


def report(folder, verify=False):
    evidence.report(folder, verify, arms=ARMS, blocks_by_level=BLOCKS,
                    controls=('repeat', 'frontier', 'adaptive', 'reserve'))
    breakdown(folder, verify)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('run', 'report', 'verify'))
    parser.add_argument('folder', nargs='?', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=7)
    args = parser.parse_args()
    out = (args.folder or BASE).resolve()
    if args.action != 'verify':
        if not args.folder or out.is_relative_to(BASE) or out.is_relative_to(breakaway.BASE):
            parser.error('Choose a scratch directory outside both archives')
        if args.action == 'run':
            breakaway.collect(out, args.jobs, ARMS, BLOCKS, prior_seeds())
        for level, blocks in BLOCKS.items():
            for j in range(1, len(blocks)+1):
                archive(out, level, j)
    report(out, args.action == 'verify')
