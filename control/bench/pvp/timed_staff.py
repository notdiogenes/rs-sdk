"""Post-decision equipment replay. These starts do not enter the release gates."""
import argparse
import gzip
import json
from pathlib import Path

from timed_v12 import BASE, PANELS, STAFF, bt, common, ix, schedule

# Repeat the entire failed cell and 32 Arena seeds from each setting.
REPLAY = {'field':[r for r in PANELS['field'] if r[0]=='deathmatch22'],
          'arena':[(c,s,32) for c,s,_ in PANELS['arena']]}


def old_staff(panel,*args):
    games,nets = schedule(panel,*args)
    games = [g for g in games if g['candidate']=='timed']
    for g in games:
        g['gear'] = [dict(k,spare=2415) if k['spare']==STAFF else k for k in g['gear']]
    return games,nets


def run(folder,jobs):
    for name,spec in REPLAY.items():
        bt.batch(folder/('legacy-'+name),name,spec,lambda *a:old_staff(name,*a),jobs)


def replay(folder):
    data = []
    for name,spec in REPLAY.items():
        seed_map = {s+i:c for c,s,n in spec for i in range(n)}
        filename = f'{spec[0][1]}.gz'
        with gzip.open(folder/('legacy-'+name)/filename) as src:
            legacy = list(map(json.loads,src))
        with gzip.open(folder/name/f'{PANELS[name][0][1]}.gz') as src:
            current = (r for r in map(json.loads,src) if r['seed'] in seed_map and r['arm']=='timed')
            for old,new in zip(legacy,current,strict=True):
                key = {k:new[k] for k in ('seed','side','rival')}
                if any(old[k]!=v for k,v in key.items()):
                    raise ValueError('Staff replay misaligned')
                row = dict(panel=name,cell=seed_map[key['seed']],**key)
                for label,record,staff in [('sara',old,2415),('ancient',new,STAFF)]:
                    stats = common.measure(record)
                    frames = record['sample']['frames']
                    spells = [h for h in record['rolls'] if h['side']==key['side'] and h['style']=='barrage']
                    if any(frames[h['tick']+1][6]!=staff for h in spells):
                        raise ValueError('Staff mismatch')
                    for k in ('win','ticks','attacks','dealt','taken','casts'):
                        row[label+k.title()] = stats[k]
                row['sameRolls'] = int(old['rolls']==new['rolls'])
                data.append(row)
    (BASE/'staff.csv.gz').write_bytes(gzip.compress(common.csv_bytes(data),mtime=0))
    return data


def report(folder=None):
    rows = replay(folder) if folder else common.read(BASE,'staff.csv.gz')
    expected = (dict(panel=name,cell=c,seed=g['seed'],side=g['side'],rival=g['rival'])
                for name,spec in REPLAY.items() for c,s,n in spec for g in old_staff(name,c,s,n)[0])
    for row,fixture in zip(rows,expected,strict=True):
        if any(row[k]!=v for k,v in fixture.items()):
            raise ValueError('Unmatched replay')
    summary = []
    for name in REPLAY:
        panel = [r for r in rows if r['panel']==name]
        for cell in ('all',*sorted({r['cell'] for r in panel})):
            data = [r for r in panel if cell=='all' or r['cell']==cell]
            item = dict(panel=name,cell=cell,starts=len(data),
                        sameRolls=sum(r['sameRolls'] for r in data),
                        gained=sum(r['ancientWin']>r['saraWin'] for r in data),
                        lost=sum(r['ancientWin']<r['saraWin'] for r in data))
            for key in ('sara','ancient'):
                def total(k):
                    return sum(r[key+k] for r in data)
                item[key+'Wins'] = total('Win')
                item[key+'Dps'] = common.rate(total('Dealt'),total('Ticks')*.4)
                item[key+'Incoming'] = common.rate(total('Taken'),total('Ticks')*.4)
                item[key+'DamagePerAttack'] = common.rate(total('Dealt'),total('Attacks'))
            summary.append(item)
    ix.write_or_check(BASE/'staff.csv',common.csv_bytes(summary),bool(folder))
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run',type=Path,help='Directory with the original qualification logs')
    parser.add_argument('--jobs',type=int,default=1)
    args = parser.parse_args()
    if args.run:
        run(args.run,args.jobs)
    print(report(args.run))
