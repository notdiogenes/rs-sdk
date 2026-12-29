"""Local Pursuit qualification. Keep the v1 field and runner panel separate."""
import argparse
import gzip
from itertools import product
from pathlib import Path

import blue
import breakaway
import breakaway_report as race
import chase_timing
import field_rl
import frontier_ii
import permanent as v1
import pivot

BASE = v1.HERE/'pursuit-v8'
RACES = (1601000000, 1602000000)
FIRST = 1603000000
COUNT = 32
N = 64
HUNTERS = ('selective', 'repeatReserve', 'repeat', 'frontier')
RACERS = (*HUNTERS, 'rush', 'depth', 'reaper')
PRAYERS = ('magic', 'melee', 'reactive')
PROFILES = tuple(product(breakaway.RUNNERS, PRAYERS))
EXTRA = ('depth', 'reaper')


def audit():
    prior = chase_timing.prior_seeds()
    for level, blocks in chase_timing.BLOCKS.items():
        for j, (start, n) in enumerate(blocks, 1):
            rows = race.load(chase_timing.BASE/f'level{level}-{j}.csv.gz')
            race.check(rows, start, n, chase_timing.ARMS)
            prior.update(r['seed'] for r in rows)
    ranges = [(1600000000, 64), *((start, N) for start in RACES)]
    ranges.extend((FIRST + i*10000, COUNT) for i in range(len(v1.CELLS)))
    breakaway.check_seeds({'qualification': ranges}, prior)


def fixtures(cell):
    pool, ids = v1.frozen(cell)
    field = {name: pool[ids[name]] for name in v1.FIELD}
    field.update(depth=pool[ids['depth']], reaper=pool[ids['population-red-g2-alt1']])
    players = {name: field[name] for name in RACERS if name in field}
    kit, opening = field['frontier']
    for name in HUNTERS[:-1]:
        players[name] = (kit, dict(opening, chase=name)) if cell == 'escape30' else field['frontier']
    return players, field, FIRST + 10000*v1.CELLS.index(cell)


def runner_games(first, count):
    lineup, _, _ = fixtures('escape30')
    actors = {k: lineup[k] for k in HUNTERS}
    targets = {f'{r}/{p}': blue.release('tri', True, False) for r,p in PROFILES}
    games, nets = pivot.schedule(first, count, actors, targets)
    for g in games:
        r, p = g['rival'].split('/')
        # 'frontier' leaves the candidate's ordinary tactics() decision intact.
        g.update(breakaway=dict(strategy='frontier', runner=r, prayer=p), recordDamage=True, recordTimeout=True)
    return games, nets


def runners(folder, first, n, jobs):
    games, nets = runner_games(first, n)
    rows = []
    for g, r in field_rl.episodes(folder, games, jobs, size=1152, networks=nets):
        name, prayer = g['rival'].split('/')
        data = [g['candidate'], name, g['side'], r['seed'], r['outcome'], r['dead'], r['landed'], r['raceFrames']]
        rows.append(dict(prayer=prayer, **race.measure(data)))
    return gzip.compress(race.table(rows), mtime=0)


def play_field(folder, jobs):
    for cell in ('escape30', 'escape1', 'deathmatch1', 'deathmatch30'):
        print(cell, flush=True)
        path = folder/f'{cell}.jsonl.gz'
        path.write_bytes(frontier_ii.play_lineup(folder, jobs, cell, COUNT, *fixtures(cell)))


if __name__ == '__main__':
    from pursuit_v8_report import report

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['run', 'report', 'verify'])
    parser.add_argument('folder', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=7)
    args = parser.parse_args()
    folder = (args.folder or BASE).resolve()
    if args.action != 'verify' and (not args.folder or folder.is_relative_to(BASE)):
        parser.error('Use a scratch output directory')
    if args.action == 'run':
        audit()
        folder.mkdir(parents=True)
        for j, start in enumerate(RACES, 1):
            (folder/f'runners-{j}.csv.gz').write_bytes(runners(folder, start, N, args.jobs))
        play_field(folder, args.jobs)
    report(folder, args.action == 'verify')
