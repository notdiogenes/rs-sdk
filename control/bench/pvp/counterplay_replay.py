"""Replay controls without the spare spear, study wrapper or roll audit."""
import argparse
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from counterplay import cases, schedule, learn


def replay(folder, cases=cases, schedule=schedule, arms=('control',)):
    for panel,cell,block,first,_ in cases():
        if panel != 'duel' or block:
            continue
        games,nets = schedule(panel,cell,first,4)
        games = [g for g in games if g['candidate'] in arms]
        for g in games:
            g.pop('measureCombat')
            if g['candidate']!='control':
                continue
            g.pop('encounter')
            for kit in g['gear']:
                if kit['studyLevel'] == 22:
                    # Same position with the ordinary inventory.
                    kit['midReplay'] = True
                kit.pop('studyLevel')
        with TemporaryDirectory(dir=folder) as tmp:
            work = Path(tmp)/'original'
            learn.simulate(work,games,1,networks=nets)
            got = learn.load(work,games,mobile=True)
            with gzip.open(folder/f'{first}.gz') as src:
                expected = {(r['seed'],r['side'],r['arm']):r for r in map(json.loads,src)
                            if r['arm'] in arms and r['seed']<first+4}
            for g,r in zip(games,got,strict=True):
                other = expected[g['seed'],g['side'],g['candidate']]
                for k in ('dead','ticks','outcome','poison','landed'):
                    if r[k] != other[k]:
                        raise ValueError((g['seed'],g['side'],k))
            print(cell,len(games),'exact matches',flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--adaptive',action='store_true')
    args=parser.parse_args()
    if args.adaptive:
        import adaptive_v9_final as v9
        replay(args.folder.resolve(),v9.cases,v9.schedule,('control','adaptive'))
    else:
        replay(args.folder.resolve())
