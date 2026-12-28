"""Matched tests of the arena timing rules. Run from the PvP benchmark directory."""
import argparse
import json
from pathlib import Path

from field_rl import episodes
from hybrid import GROUPS, MODES, record, schedule as base_schedule

CASES = ('wave', 'weave', 'darts', 'feint', 'field', 'tri', 'mixed', 'bis')
SEEDS = {'pilot': (92000000, 8), 'timing': (92000000, 8), 'long': (92000000, 8), 'confirm': (92100000, 32),
         'spells': (92200000, 12), 'verify': (92300000, 32)}


def cases(stage):
    return ('wave', 'weave') if stage in ('spells', 'verify') else CASES


def schedule(stage, arms):
    start, count = SEEDS[stage]
    # Use the established kits and frozen safety-50 configurations in each mode.
    games, nets = base_schedule('confirm', ['guarded'])
    fixtures = {(g['gear'][0]['deep'], g['gear'][0]['deathmatch'], g['rival']): g
                for g in games if g['side'] == 0}
    out = []
    for dm in (False, True):
        for deep in (False, True):
            for i in range(count):
                seed = start + (2*int(dm) + int(deep))*count + i
                for rival in cases(stage):
                    game = fixtures[deep, dm, rival if rival in GROUPS else 'feint']
                    policy, other = game['mobile']
                    if rival in ('wave', 'weave', 'darts'):
                        # Keep defense, healing and escape. Only the test rival is constrained.
                        other = dict(other, offense=rival)
                        for k in ('freeze', 'intercept', 'walkUnder', 'pursuit'):
                            other.pop(k)
                    for arm in arms:
                        plan = policy if arm == 'guarded' else dict(policy, hybrid=dict(policy['hybrid'], timing=arm))
                        for side in (0, 1):
                            order = slice(None, None, 1-2*side)
                            out.append(dict(game, seed=seed, side=side, candidate=arm, rival=rival,
                                            measureCombat=True, gear=game['gear'][order],
                                            mobile=[plan, other][order], agents=game['agents'][order]))
    return out, nets


def metrics(game, row):
    side, audit = game['side'], row['audit']
    own = [r for r in audit['rolls'] if r['side'] == side]
    incoming = [r for r in audit['rolls'] if r['side'] != side]
    commands = [pair[side] for pair in audit['commands'][:-1]]
    base = record(game, row)
    base['mode'] = MODES[int(game['gear'][0]['deathmatch'])]
    base['deep'] = game['gear'][0]['deep']
    base['inputs'] = sum(c is not None for c in commands)
    base['attackInputs'] = sum(bool(c and ('cast' in c or 'attack' in c)) for c in commands)
    base['prayers'] = sum(bool(c and 'pray' in c) for c in commands)
    base['rolls'] = len(own)
    base['readyTicks'] = sum(f[0] for f in audit['frames'][:-1])
    for style in ('wave', 'ranged', 'melee', 'flames', 'bind', 'dagger'):
        rolls = [r for r in incoming if r['style'] == style]
        base[style] = [len(rolls), sum(r['protected'] for r in rolls)]
    return base


def collect(path, stage, arms, jobs):
    games, nets = schedule(stage, arms)
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (path/(stage+'.jsonl')).open('x') as out:
        for game, row in episodes(path, games, jobs, size=1024, networks=nets):
            out.write(json.dumps(metrics(game, row), separators=(',', ':'))+'\n')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('stage', choices=SEEDS)
    parser.add_argument('arms', nargs='+', choices=('guarded', 'instant', 'repeat', 'paced', 'quiet', 'sustain', 'window', 'clock', 'commit', 'reserve', 'punish', 'counter'))
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    args = parser.parse_args()
    collect(args.root.resolve(), args.stage, args.arms, args.jobs)
