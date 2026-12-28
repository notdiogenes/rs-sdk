"""Paired tick, protection and outcome measurements for Frontier."""
import argparse
import json
from pathlib import Path

import numpy as np

from frontier import GROUPS, MODES, SEEDS, schedule
from hybrid_report import comparisons, key, summary, totals

PILOT = ('guarded', 'instant', 'repeat', 'paced')
TIMING = ('quiet', 'sustain', 'window')


def check(path, stage, arms):
    with (path/(stage+'.jsonl')).open() as f:
        data = [json.loads(line) for line in f]
    games, _ = schedule(stage, arms)
    for g, row in zip(games, data, strict=True):
        kit = g['gear'][0]
        if (key(g) != key(row) or row['deep'] != kit['deep'] or row['mode'] != MODES[int(kit['deathmatch'])]
                or row['ticks'] <= 0 or not 0 <= row['attackInputs'] <= row['inputs'] <= row['ticks']
                or (kit['deathmatch'] and row['result'] != 'ko') or any(row['dead']) != (row['result'] == 'ko')):
            raise ValueError(f'Mismatched record {key(g)}')
    return data


def measurements(rows):
    result = summary(totals(rows))
    for k in ('inputs', 'attackInputs', 'prayers', 'rolls', 'readyTicks'):
        result[k] = sum(x[k] for x in rows)
        result[k+'Per100'] = round(result[k]*100/result['ticks'], 4)
    for k in ('wave', 'ranged', 'melee', 'flames', 'bind', 'dagger'):
        n, matched = np.sum([x[k] for x in rows], axis=0).tolist()
        if n:
            result[k] = dict(rolls=n, protected=matched, pct=round(100*matched/n, 4))
    return result


def report(rows, start, count, arms, spells=False):
    groups = {'arena': GROUPS, 'wave': ('wave',), 'weave': ('weave',), 'darts': ('darts',)}
    if spells:
        groups = {k: groups[k] for k in ('wave', 'weave')}
    lookup = {key(r): r for r in rows}
    if len(lookup) != len(rows):
        raise ValueError('Duplicate observation')
    results = dict(firstSeed=start, seedsPerDepth=count, starts=len(rows), safety=50)
    for i, mode in enumerate(MODES):
        first = start + 2*i*count
        results[mode] = {}
        for group, rivals in groups.items():
            sums, table = {}, {}
            for arm in arms:
                parts = [[lookup[s, arm, rival, seat] for rival in rivals for seat in (0, 1)]
                         for s in range(first, first+2*count)]
                sums[arm] = np.stack([totals(x) for x in parts])
                matches = sum(parts, [])
                table[arm] = measurements(matches)
                if len(rivals) > 1:
                    table[arm]['byRival'] = {r: measurements([x for x in matches if x['rival'] == r]) for r in rivals}
            pairs = [(k, 'guarded') for k in arms if k != 'guarded']
            if 'punish' in arms:
                pairs += [('punish', 'counter'), ('punish', 'clock')]
            results[mode][group] = dict(scores=table, paired=comparisons(sums, pairs, count))
    return results

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    choice = parser.add_mutually_exclusive_group()
    choice.add_argument('--pilot', action='store_true')
    choice.add_argument('--spells', action='store_true')
    choice.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    if args.pilot:
        label = 'pilot'
        extra = ('clock', 'commit')
        arms = PILOT + TIMING + extra
        rows = (check(args.root, label, PILOT) + check(args.root, 'timing', TIMING) +
                check(args.root, 'long', extra))
    elif args.spells:
        label = 'spells'
        arms = ('guarded', 'clock', 'reserve', 'punish', 'counter')
        rows = check(args.root, label, arms)
    elif args.verify:
        label = 'verify'
        arms = ('guarded', 'clock', 'punish', 'counter')
        rows = check(args.root, label, arms)
    else:
        label = 'confirm'
        arms = ('guarded', 'clock')
        rows = check(args.root, label, arms)
    data = report(rows, *SEEDS[label], arms, args.spells or args.verify)
    (args.root / ('frontier-'+label+'.json')).write_text(json.dumps(data, indent=2)+'\n')
