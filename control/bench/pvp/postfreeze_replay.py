"""Check new and previous policies on both seats with a pair of Lite clients."""
import argparse
from pathlib import Path

from matched_report import groups, read_group
from postfreeze import COUNT, PANEL, TEST, choice, load, schedule, starts
from queue_replay import replay_cases


def cases(root):
    # Prefer a changed command, then a recovered freeze, then any eligible
    # decision. Take the earliest seed within the priority, ignoring outcomes.
    stream = groups(root, 'test')
    model = load(root/'postfreeze-model.json')
    best = {}
    for i, m in enumerate(starts(TEST, COUNT)):
        rows = read_group(stream, PANEL, i, m)
        side = m['side']
        a, b = rows['latest'], rows['previous']
        if not choice(a, side):
            continue
        rank = (a['audit']['commands'] != b['audit']['commands'],
                'retry' in a['freezeLog']['queue'])
        if side not in best or rank > best[side][0]:
            best[side] = rank, m, rows
        if len(best) == 2 and all(all(v[0]) for v in best.values()):
            break
    if len(best) != 2:
        raise ValueError('Missing eligible seat')
    for side in (0, 1):
        rank, m, rows = best[side]
        print('Choice', side, m['seed'], rank, flush=True)
        for arm in ('previous', 'latest'):
            yield schedule(m, arm, model), arm, rows[arm]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    replay_cases(cases(args.root.resolve()), args.out.resolve())
