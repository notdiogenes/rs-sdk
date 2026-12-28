"""Matched safety-50 evaluation of the combined tribrid policy."""
import argparse
import json
from pathlib import Path

from arena import fleet_match, round_policy
from field_rl import episodes

# Keep the original, fixed five-opponent panel for all historical comparisons.
GROUPS = ('feint', 'field', 'tri', 'mixed', 'bis')

PARENTS = ('field', 'feint')
MODES = ('escape', 'deathmatch')
PANELS = {'pilot': (91000000, 12), 'first': (91100000, 64), 'screen': (91300000, 16), 'confirm': (91200000, 64),
          'darts': (91400000, 32)}


def combined(name, plans):
    if name in ('probe', 'advance', 'guarded', 'rush'):
        plan = combined('hybrid', plans)
        route = dict(plan['hybrid'], signal='probe')
        if name != 'probe':
            route['pressure'] = 'guard' if name == 'guarded' else name
        return dict(plan, hybrid=route)
    if name == 'hybrid':
        name = 'weapon' if plans['feint']['freeze']['deathmatch'] else 'patient'
    if name not in ('weapon', 'either', 'patient', 'guard'):
        raise ValueError(name)
    use_prayer = name in ('either', 'guard')
    route = dict(opening=plans['field']['field'], signal='either' if use_prayer else 'weapon')
    return dict(plans['feint'], hybrid=route, confirmProtection=name in ('patient', 'guard'))


def guarded_policy(deep, deathmatch):
    """Return the verified safety-50 kit and policy for a local Lite or direct duel."""
    plans = {}
    for parent in PARENTS:
        kits, actor = fleet_match(parent, 50, deep, deathmatch)
        plans[parent] = round_policy(actor['policy'], deathmatch)
    return dict(kits[1], deep=deep, deathmatch=deathmatch), combined('guarded', plans)


def opponents(panel):
    if panel == 'darts':
        return ('darts',)
    return GROUPS[:3] if panel == 'screen' else GROUPS


def schedule(panel, candidates, rivals=None):
    if rivals is None:
        rivals = opponents(panel)
    first, count = PANELS[panel]
    games, networks = [], {}
    for mode in MODES:
        dm = mode == 'deathmatch'
        for deep in (False, True):
            kits, plans = {}, {}
            for name in GROUPS:
                gear, opponent = fleet_match(name, 50, deep, dm)
                kits[name] = dict(gear[1], deep=deep, deathmatch=dm)
                plan = dict(round_policy(opponent['policy'], dm))
                if 'network' in plan:
                    networks[name] = plan.pop('network')
                plans[name] = plan
            if panel == 'darts':
                kits['darts'] = kits['feint']
                plans['darts'] = dict(plans['feint'], offense='darts')
                networks['darts'] = networks['feint']
            for name in candidates:
                if name not in PARENTS:
                    kits[name] = kits['feint']
                    plans[name] = combined(name, plans)
                    networks[name] = networks['feint']
            for index in range(count):
                seed = first + (2*int(dm)+int(deep))*count + index
                for rival in rivals:
                    for candidate in candidates:
                        for side in (0, 1):
                            order = [candidate, rival][::1-2*side]
                            games.append(dict(seed=seed, safety=50, candidate=candidate, rival=rival, side=side,
                                              agents=[k if k in networks else None for k in order],
                                              gear=[kits[k] for k in order], mobile=[plans[k] for k in order]))
    return games, networks


def record(game, row):
    side = game['side']
    order = (side, 1-side)
    dead = [row['dead'][i] for i in order]
    direct = [sum(amount for _, amount in row['landed'][i]) for i in order]
    return dict(seed=game['seed'], candidate=game['candidate'], rival=game['rival'], side=side,
                switch=row['step'][side].get('switch') if 'step' in row else None,
                dead=dead, result=row['outcome'], ticks=row['ticks'], direct=direct,
                poison=[row['poison'][i] for i in order])


def collect(root, panel, candidates, jobs=6):
    games, networks = schedule(panel, candidates)
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = root / (panel+'-'+'-'.join(candidates)+'.jsonl')
    with path.open('x') as out:
        for game, row in episodes(root, games, jobs, size=1280, networks=networks):
            out.write(json.dumps(record(game, row), separators=(',', ':'))+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('panel', choices=PANELS)
    parser.add_argument('candidates', nargs='+')
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    args = parser.parse_args()
    collect(args.out.resolve(), args.panel, args.candidates, args.jobs)
