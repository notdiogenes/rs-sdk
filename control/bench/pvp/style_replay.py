"""Replay measured style changes in the local arena with two Lite clients."""
import argparse
from pathlib import Path

from queue_replay import replay_cases
from style_rl import FROZEN, confirmed, decision, groups, load, matches, read_group, schedule


def cases(root, stage):
    champion = load(root/'style-champion.json')
    model = load(root/'style-model.json')
    stream, forced = groups(root, stage), groups(root, stage+'cover')
    # Select by action in each seat, with no filtering on win or damage.
    wanted = {(s, 'latest') for s in range(2)}
    if stage == 'retreat':
        wanted.update((s, a) for s in range(2) for a in ('flames', 'whip', 'darts', 'foil'))
    for i, m in enumerate(matches(stage)):
        s = m['side']
        rows = read_group(stream, ('previous', 'latest'), i, m)
        r = rows['latest']
        d = decision(r, s)
        if (s, 'latest') in wanted:
            displays = any(q['side'] == s and q['style'] == 'melee' and q['tick']+1 < r['ticks']
                           and (r['audit']['commands'][q['tick']+1][s] or {}).get('equip') == 811
                           for q in r['audit']['rolls'])
            if (stage == 'retreat' and d and confirmed(r, s, d['tick'])) or (stage == 'patient' and displays):
                wanted.remove((s, 'latest'))
                yield schedule(m, 'latest', champion), stage, r
        if stage == 'retreat' and decision(rows['previous'], s):
            variants = read_group(forced, FROZEN[1:], i, m)
            for a, variant in variants.items():
                if (s, a) not in wanted:
                    continue
                trips = decision(variant, s)['trips']
                if a == 'flames':
                    if not any(t.get('final') and 'fired' in t for t in trips):
                        continue
                elif not any('back' in t for t in trips):
                    continue
                wanted.remove((s, a))
                yield schedule(m, a, model), a, variant
        if not wanted:
            return
    raise ValueError(f'Missing replay actions {wanted}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    trials = (case for stage in ('patient', 'retreat') for case in cases(args.root.resolve(), stage))
    replay_cases(trials, args.out.resolve())
