"""Local safety-50 comparisons. No training or Arena settings."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import gzip
import json
import encounter as prev
import learn
import mobile
import pivot

BASE = Path(__file__).resolve().parent / 'counterplay'
METHODS = ('peek', 'conceal', 'adapt', 'route', 'spear')
ARMS = dict(duel=('control', *METHODS, 'staff', 'cycle'), south=('control', 'route', 'spear'),
            stairs=('control', 'route'), recovery=('control', 'recover'), reactive=('control', 'adapt', 'staff', 'conceal'),
            timing=('control','earlyKit','lateKit','rapid','conceal','commit'),
            retreat=('control', *METHODS))
# Independent seeds for each panel, mode, spawn, and replication.
COUNTS = dict(duel=(80, 40, 20), south=(16, 8, 4), stairs=(20, 0, 6),
              recovery=(32, 0, 0), reactive=(24, 0, 0), timing=(36, 0, 0), retreat=(40, 24, 8))
LEVELS = (30, 22, 1)
MODES = ('escape', 'deathmatch')
PILOT = 1782000000


def cases():
    for j, level in enumerate(LEVELS):
        for p, panel in enumerate(ARMS):
            count = COUNTS[panel][j]
            if count:
                for i, mode in enumerate(MODES):
                    if panel == 'retreat' and mode != 'escape':
                        continue
                    for block in range(2):
                        first = 1783000000 + j*100000 + p*10000 + i*1000 + block*100
                        yield panel, mode+str(level), block, first, count


def schedule(panel, cell, first, count):
    level = int(cell.removeprefix('deathmatch').removeprefix('escape'))
    deep, dm = level != 1, cell.startswith('deathmatch')
    fixture = cell.replace('22', '30')
    actor = prev.v8.fixtures(fixture)[0]['selective']
    rivals = {'pursuit': actor}
    if panel == 'south':
        rivals = {f'{r}/{p}': prev.blue.release('tri', deep, dm) for r,p in prev.v8.PROFILES}
    elif panel == 'stairs':
        rivals = dict.fromkeys(prev.breakaway.RUNNERS, actor)
    elif panel in ('recovery', 'reactive'):
        rivals = {'shover' if panel == 'recovery' else 'mage': actor}
    games, nets = pivot.schedule(first, count, dict.fromkeys(ARMS[panel], actor), rivals, deep, dm)
    for g in games:
        spec = dict(panel=panel, technique=g['candidate'])
        if panel == 'south':
            runner, prayer = g['rival'].split('/')
            g['breakaway'] = dict(strategy='frontier', runner=runner, prayer=prayer)
        if panel == 'retreat':
            spec['departure'] = 80
        if panel == 'stairs':
            spec['departure'] = dict(immediate=8, short=16, reactive=24)[g['rival']]
        g.update(measureCombat=True, recordDamage=True, recordTimeout=True, encounter=spec,
                 gear=[dict(kit, studyLevel=level) for kit in g['gear']])
    return games, nets


def prior_seeds():
    prior = prev.chase_timing.prior_seeds()
    prior.update(range(PILOT, PILOT+10000))
    for blocks in (*prev.chase_timing.BLOCKS.values(), [(i, prev.v8.N) for i in prev.v8.RACES],
                   [(prev.v8.FIRST + 10000*i, prev.v8.COUNT) for i in range(4)], [(1600000000, 64)],
                   [(prev.start(p,c,b), n) for p,n in prev.SIZES.items() for c in prev.CELLS for b in range(2)]):
        for first, n in blocks:
            prior.update(range(first, first+n))
    return prior


def audit_seeds():
    prior = prior_seeds()
    prev.breakaway.check_seeds({'counterplay': [(s,n) for _,_,_,s,n in cases()]}, prior)


def run(folder, jobs, only=None):
    audit_seeds()
    run_blocks(folder, jobs, only, cases, schedule)


def run_blocks(folder, jobs, only, cases, schedule):
    folder.mkdir(parents=True, exist_ok=True)
    for panel, cell, block, first, n in cases():
        if block:
            continue
        pair = [s for p,c,b,s,n0 in cases() if (p,c)==(panel,cell)]
        missing = [s for s in pair if not (folder / f'{s}.gz').exists()]
        if not missing or (only and panel != only):
            continue
        print(panel, cell, missing, flush=True)
        games = []
        for seed in missing:
            chunk, nets = schedule(panel, cell, seed, n)
            games.extend(chunk)
        with TemporaryDirectory(dir=folder) as tmp:
            work = Path(tmp) / str(first)
            try:
                learn.simulate(work, games, min(jobs, len(games)), networks=nets)
            except Exception:
                for log in work.glob('*/engine.log'):
                    if not (log.parent/'result.json').exists():
                        print(log.read_text()[-1300:], flush=True)
                raise
            rows = learn.load(work, games, mobile=True)
            for j,seed in enumerate(missing):
                dest = folder / f'{seed}.gz'
                lower,upper = j*len(chunk),(j+1)*len(chunk)
                with gzip.open(dest.with_suffix('.tmp'), 'wt', compresslevel=1) as out:
                    for g,r in zip(games[lower:upper], rows[lower:upper], strict=True):
                        if g['gear'] != r['gear']:
                            raise ValueError('Wrong equipment')
                        if panel in ('duel', 'timing'):
                            mobile.check_row(r, allow_timeout=True)
                        data = {k: r[k] for k in ('ticks','seed','dead','outcome','landed','poison','sample','hp')}
                        if 'decisionsV9' in r:
                            data['policy'] = r['decisionsV9']
                        data.update(rolls=r['audit']['rolls'], stairs=r.get('stairs'), arm=g['candidate'],
                                    rival=g['rival'], side=g['side'])
                        out.write(json.dumps(data, separators=(',', ':'))+'\n')
                dest.with_suffix('.tmp').replace(dest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--panel', choices=ARMS)
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=6)
    args = parser.parse_args()
    if args.folder.resolve().is_relative_to(BASE):
        parser.error('Use scratch for full traces')
    run(args.folder.resolve(), args.jobs, args.panel)
