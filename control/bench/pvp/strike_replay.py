"""Replay real one-attack movement and observed returns in two local Lite clients."""
import argparse
from pathlib import Path

from queue_replay import replay_cases
from strike_rl import PANEL, confirmed, decision, groups, load, matches, read_group, schedule


def cases(root, stage):
    # One fight in each seat. First ordinary staff swing or first confirmed
    # retreat with a spell return. No selection on winner, damage or survival.
    model = load(root/'strike-model.json')
    stream = groups(root, stage)
    stress = stage == 'retreat'
    arms = ('latest',) if stress else PANEL
    chosen, fallback = {}, {}
    for i, m in enumerate(matches(stage)):
        s = m['side']
        r = read_group(stream, arms, i, m)['latest']
        d = decision(r, s)
        if s in chosen or not d:
            continue
        if stress and not confirmed(r, s, d['tick']):
            continue
        rolls = {q['tick']: q['style'] for q in r['audit']['rolls'] if q['side'] == s}
        if any('back' in trip for trip in d['trips']) and s not in fallback:
            fallback[s] = (schedule(m, 'latest', model), stage, r)
        if any('back' in trip and rolls[trip['fired']] == ('flames' if stress else 'melee')
               for trip in d['trips']):
            chosen[s] = (schedule(m, 'latest', model), stage, r)
        if len(chosen) == 2:
            yield from (chosen[j] for j in range(2))
            return
    # Some schedules only produce automatic swings on one side.
    if len(fallback) != 2 or (not stress and not chosen):
        raise ValueError('Missing replay or staff swing')
    yield from (chosen.get(s, fallback[s]) for s in range(2))


def trials(root):
    for stage in ('retreat', 'test'):
        yield from cases(root, stage)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    replay_cases(trials(args.root.resolve()), args.out.resolve())
