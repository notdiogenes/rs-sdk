"""Repeat the first changed commands of each new intervention in the Lite arena."""
import argparse
from pathlib import Path

from compare import read
from matched import COUNT, FIRST, NETWORKS, PROBES, decision, starts, trial
from matched_report import first_difference, groups
from mobile_compare import compare_arena
from run import run


def cases(root, side):
    found = set()
    rows = {}
    for i, a, r in groups(root, 'probes'):
        if i % 2 != side:
            continue
        rows[a] = r
        if a != PROBES[-1]:
            continue
        for arm, ref in [('pure', 'chase'), ('wait1', 'base'), ('wait2', 'base')]:
            if arm in found or first_difference(rows[ref], rows[arm], i % 2) is None:
                continue
            found.add(arm)
            yield i, arm, rows[arm]
        if len(found) == 3:
            return
        rows.clear()
    raise ValueError('Missing changed intervention')


def replay(root, out, side):
    matches = list(starts(FIRST, COUNT))
    out.mkdir(mode=0o700)
    for i, arm, expected in cases(root, side):
        m = trial(matches[i], arm)
        plans = [dict(p, network=NETWORKS[k]) if k else p for p, k in zip(m['mobile'], m['agents'], strict=True)]
        paths = [out/f'{arm}-{kind}' for kind in ('arena', 'direct')]
        for kind, path in zip(('arena', 'direct'), paths):
            run(path, kind, m['seed'], 1, 2, [50, 50], mobile=plans, gear=m['gear'])
        result = compare_arena(*paths)
        direct, frames = read(paths[1])
        if ([f['decisions'] for f in frames] != expected['audit']['commands']
                or decision(direct['results'][0], m['side']) != decision(expected, m['side'])):
            raise ValueError('Batch and uninstrumented direct replay disagree')
        print(arm, m['side'], result, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--side', required=True, type=int, choices=(0, 1))
    args = parser.parse_args()
    replay(args.root.resolve(), args.out.resolve(), args.side)
