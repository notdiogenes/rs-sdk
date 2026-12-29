"""Goondelf techniques on the frozen Pursuit baseline, safety 50."""
import argparse
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import blue
import breakaway
import chase_timing
import learn
import mobile
import pivot
import pursuit_v8 as v8

BASE = Path(__file__).resolve().parent / 'encounter'
CELLS = v8.v1.CELLS
NORMAL = ('control', 'cycle', 'staff', 'restore', 'direct', 'under', 'south', 'follow')
SIZES = dict(duel=64, south=24, stairs=32, reactive=32)
ARMS = dict(duel=NORMAL, south=('control', 'direct', 'under', 'south'), stairs=('control', 'follow'),
            reactive=('control', 'staff', 'restore'))
FIRST = 1735100000


def schedule(panel, cell, first, count):
    actor = v8.fixtures(cell)[0]['selective']
    deep, dm = cell.endswith('30'), cell.startswith('deathmatch')
    rivals = {'pursuit': actor} if panel == 'duel' else {k: actor for k in breakaway.RUNNERS}
    if panel == 'south':
        rivals = {f'{r}/{p}': blue.release('tri', deep, dm) for r,p in v8.PROFILES}
    if panel == 'reactive':
        rivals = {'mage': actor}
    games, nets = pivot.schedule(first, count, dict.fromkeys(ARMS[panel], actor), rivals, deep, dm)
    for g in games:
        spec = dict(panel=panel, technique=g['candidate'])
        if panel == 'south':
            runner, prayer = g['rival'].split('/')
            g['breakaway'] = dict(strategy='frontier', runner=runner, prayer=prayer)
        if panel == 'stairs':
            spec['departure'] = dict(immediate=8, short=16, reactive=24)[g['rival']]
        g.update(measureCombat=True, recordDamage=True, recordTimeout=True, encounter=spec)
    return games, nets


def collect(folder, panel, cell, first, count, jobs):
    games, nets = schedule(panel, cell, first, count)
    temp = folder / f'work-{first}'
    learn.simulate(temp, games, jobs, networks=nets)
    rows = learn.load(temp, games, mobile=True)
    for g, r in zip(games, rows, strict=True):
        if g['gear'] != r['gear']:
            raise ValueError('Wrong equipment')
        if panel == 'duel':
            mobile.check_row(r, allow_timeout=True)
        yield g, r


def start(panel, cell, block):
    return FIRST + 100000 * list(SIZES).index(panel) + 10000 * CELLS.index(cell) + 1000 * block


def audit_seeds():
    prior = chase_timing.prior_seeds()
    for blocks in (*chase_timing.BLOCKS.values(), [(i, v8.N) for i in v8.RACES],
                   [(v8.FIRST + 10000*i, v8.COUNT) for i in range(4)], [(1600000000, 64)]):
        for first, n in blocks:
            prior.update(range(first, first+n))
    breakaway.check_seeds({p: [(start(p, c, b), n) for c in CELLS for b in range(2)]
                           for p, n in SIZES.items()}, prior)


def run(folder, panel, jobs):
    audit_seeds()
    folder.mkdir(parents=True, exist_ok=True)
    for cell in ('escape30', 'escape1', 'deathmatch30', 'deathmatch1'):
        for block in range(2):
            first = start(panel, cell, block)
            dest = folder / f'{first}.gz'
            if dest.exists():
                continue
            print(panel, cell, block, first, flush=True)
            with TemporaryDirectory(dir=folder) as tmp:
                with gzip.open(dest.with_suffix('.tmp'), 'wt', compresslevel=1) as out:
                    for g, r in collect(Path(tmp), panel, cell, first, SIZES[panel], jobs):
                        data = {k: r[k] for k in ('ticks','seed','dead','outcome','landed','poison','sample')}
                        data['rolls'] = r['audit']['rolls']
                        data['stairs'] = r.get('stairs')
                        data.update(arm=g['candidate'], rival=g['rival'], side=g['side'])
                        out.write(json.dumps(data, separators=(',', ':'))+'\n')
            dest.with_suffix('.tmp').replace(dest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('panel', choices=SIZES)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=5)
    args = parser.parse_args()
    if args.folder.resolve().is_relative_to(BASE):
        parser.error('Use scratch for full traces')
    run(args.folder.resolve(), args.panel, args.jobs)
