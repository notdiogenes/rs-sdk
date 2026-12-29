"""Frontier II. One pre-fight choice by level and rules, frozen before testing."""
import argparse
from pathlib import Path

import field_rl
import permanent as v1
import pivot

ROUTES = {
    'escape1': 'split-redDM-g1-alt1',
    'escape30': 'rush',
    'deathmatch1': 'population-red-g2-alt1',
    'deathmatch30': 'popBlue',
}
RACERS = ('frontierII', 'frontier', 'rush', 'depth', 'wide', 'reaper', 'script')
FIRST = {'fixed': 1346000000, 'current': 1347000000}
COUNTS = {'fixed': 32, 'current': 8}
HERE = Path(__file__).resolve().parent
BASE = HERE/'frontier-ii'


def entrant(deep, deathmatch):
    """Return v1 kit and policy at safety 50. No opponent data is available."""
    cell = ('deathmatch' if deathmatch else 'escape') + ('30' if deep else '1')
    actors, ids = v1.frozen(cell)
    return actors[ids[ROUTES[cell]]]


def fixtures(panel, cell):
    actors, ids = v1.frozen(cell)
    lineup = dict.fromkeys(RACERS)
    for name in lineup:
        if name == 'frontierII':
            lineup[name] = entrant(cell.endswith('30'), cell.startswith('deathmatch'))
        else:
            source = 'population-red-g2-alt1' if name == 'reaper' else name
            lineup[name] = actors[ids[source]]
    if panel == 'current':
        import evolving
        _, foes = evolving.fixtures(cell)
    else:
        foes = {name: actors[ids[name]] for name in v1.FIELD}
    start = FIRST[panel] + 10000*v1.CELLS.index(cell)
    return lineup, foes, start


def unique(actors):
    keys = {}
    for name, value in actors.items():
        keys.setdefault(v1.digest(value), []).append(name)
    return keys


def play(panel, cell, folder, jobs):
    return play_lineup(folder, jobs, cell, COUNTS[panel], *fixtures(panel, cell))


def play_lineup(folder, jobs, cell, n, lineup, foes, first):
    players, opponents = unique(lineup), unique(foes)
    names = {key: lineup[aliases[0]] for key, aliases in players.items()}
    field = {aliases[0]: foes[aliases[0]] for aliases in opponents.values()}
    games, nets = pivot.schedule(first, n, names, field, cell.endswith('30'), cell.startswith('deathmatch'))
    for game in games:
        game['recordDamage'] = True
        plan = game['mobile'][game['side']]
        if 'legacyMeal' in plan:
            game['legacyMeal'] = plan['legacyMeal']
    rows = [[m['candidate'], *v1.compact(m, r)] for m, r in
            field_rl.episodes(folder, games, jobs, size=2200, networks=nets)]
    expected = {(key, seed, foe, seat) for key in names for seed in range(first, first+n)
                for foe in field for seat in (0, 1)}
    if len(rows) != len(expected) or {tuple(r[:4]) for r in rows} != expected:
        raise ValueError('Missing or duplicate fight')
    return v1.compressed(sorted(rows))


def run(folder, jobs=6):
    folder.mkdir(parents=True, exist_ok=True)
    for panel in FIRST:
        for cell in v1.CELLS:
            path = folder / f'{panel}-{cell}.jsonl.gz'
            if not path.exists():
                print(panel, cell, flush=True)
                path.write_bytes(play(panel, cell, folder, jobs))


if __name__ == '__main__':
    from frontier_ii_report import report

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['run', 'report', 'verify'])
    parser.add_argument('folder', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=6)
    args = parser.parse_args()
    if args.action != 'verify' and (not args.folder or args.folder.resolve().is_relative_to(BASE)):
        parser.error('Choose a scratch directory outside the published results')
    folder = (args.folder or BASE).resolve()
    if args.action == 'run':
        run(folder, args.jobs)
    report(folder, args.action == 'verify')
