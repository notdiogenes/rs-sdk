"""Verify first-return timing against both clients in the local arena."""
import argparse
from pathlib import Path

from queue_replay import replay_cases
from release_rl import COUNT, PANEL, TEST, groups, load, offer, read_group, schedule, starts


def cases(root):
    # No outcomes enter selection. Prefer a low-HP press and a retreat-cue
    # return in opposite seats. Break ties by original panel order.
    panel, forced = groups(root, 'test'), groups(root, 'testpress')
    model = load(root/'release-model.json')
    selected = {}
    for i, m in enumerate(starts(TEST, COUNT)):
        rows = read_group(panel, PANEL, i, m)
        s = m['side']
        d = offer(rows['latest'], s)
        if not d:
            continue
        rows.update(read_group(forced, ('press',), i, m))
        rank = (d['press'] == (s == 0), d['low'] if s == 0 else d['retreat'])
        if s not in selected or rank > selected[s][0]:
            selected[s] = rank, m, rows
        if len(selected) == 2 and all(all(x[0]) for x in selected.values()):
            break
    for side in (0, 1):
        _, m, rows = selected[side]
        d = offer(rows['latest'], side)
        print('Selected', m['seed'], side, d['press'], d['low'], d['retreat'], flush=True)
        for arm in ('latest', 'previous' if d['press'] else 'press'):
            yield schedule(m, arm, model), arm, rows[arm]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    replay_cases(cases(args.root.resolve()), args.out.resolve())
