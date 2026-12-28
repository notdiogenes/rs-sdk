"""Check all three casting schedules with two Lite clients in the local arena."""
import argparse
from pathlib import Path

from compare import read
from matched_report import groups, read_group
from mobile_compare import compare_arena
from queue_report import reference_group
from queue_study import COUNT, FIRST, NETWORKS, PANEL, STRATEGIES, schedule, starts
from run import run


def cases(root):
    # First eligible switch per seat where both experiments change dispatch.
    # Do not condition on the outcome, consumption or a successful impact.
    found = set()
    stream = groups(root, 'panel')
    for i, m in enumerate(starts(FIRST, COUNT)):
        rows = read_group(stream, PANEL, i, m)
        side = m['side']
        if side in found or reference_group(rows['latest'], side) != 'prayer':
            continue
        if ('retry' not in rows['retry']['freezeLog']['queue']
                or rows['delay']['freezeLog']['queue']['estimate'] == 0):
            continue
        found.add(side)
        for arm in STRATEGIES:
            yield schedule(m, arm), arm, rows[arm]
        if len(found) == 2:
            return
    raise ValueError('Missing changed queue case')


def replay(root, out):
    replay_cases(cases(root), out)


def replay_cases(trials, out):
    out.mkdir(mode=0o700)
    for m, arm, expected in trials:
        plans = [dict(p, network=NETWORKS[k]) if k else p for p, k in zip(m['mobile'], m['agents'], strict=True)]
        paths = [out/f"{m['side']}-{arm}-{kind}" for kind in ('arena', 'direct')]
        for kind, path in zip(('arena', 'direct'), paths):
            run(path, kind, m['seed'], 1, 2, [50, 50], mobile=plans, gear=m['gear'])
        result = compare_arena(*paths)
        _, frames = read(paths[1])
        if [f['decisions'] for f in frames] != expected['audit']['commands']:
            raise ValueError('Measured and uninstrumented decisions disagree')
        print(arm, m['side'], result, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    replay(args.root.resolve(), args.out.resolve())
