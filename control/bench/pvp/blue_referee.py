"""Independent comparison of the frozen retrained Blue and three prior controls."""
import argparse
from itertools import combinations
from pathlib import Path
import gzip
import json

import blue_retrain as bt
from blue_retrain import BASE, CELLS, common, ix, rf, ref

ARMS = ('interceptor','combined','prior','blue')
FIRST = 1960000000
PANELS = dict(ref.PANELS,againstCombined=32)


def cases(first=FIRST):
    yield from ref.cases(first)
    for k,c in enumerate(CELLS):
        for b in (0,1):
            yield 'againstCombined',c,b,first+600000+k*1000+b*100,32


def audit():
    ref.audit()
    used = {s+i for base in (ref.ORIGINAL,ref.CURRENT) for _,_,_,s,n in ref.cases(base) for i in range(n)}
    schedules = [*[(s,n) for _,_,_,s,n in cases()],
                 *((s,n) for phase in (0,1) for _,s,n in bt.design(phase))]
    ix.audit(schedules+[(1935700000,1000)])
    for s,n in schedules:
        batch = set(range(s,s+n))
        if s<1950000000 or used.intersection(batch):
            raise ValueError('Reserved seed collision')
        used.update(batch)


def schedule(panel,c,first,n,models):
    if panel=='againstCombined':
        return bt.games_for(c,first,n,models[c[:-2]],dict(fixed=dict(rivalPolicy=bt.COMBINED)))
    return ref.schedule(panel,c,first,n,models)


def run(raw,jobs):
    audit()
    frozen = bt.fit()
    for panel in PANELS:
        spec = [(c,s,n) for p,c,b,s,n in cases() if p==panel]
        path,games = bt.batch(raw,panel,spec,lambda c,s,n:schedule(panel,c,s,n,frozen),jobs)
        print('Finished',panel,len(games),path.name,flush=True)


def reduce_panel(panel,path,first=FIRST,annotate=None,tracked=('blue',),*,arms=ARMS,fixtures=None):
    design = cases(first) if fixtures is None else fixtures()
    cells = {seed:(c,b) for p,c,b,s,n in design if p==panel for seed in range(s,s+n)}
    rows = rf.standard.reduce_block(path,panel,'mixed',0,arms,triggers=True)
    with gzip.open(path) as src:
        for row,raw in zip(rows,map(json.loads,src),strict=True):
            row['cell'],row['block'] = cells[row['seed']]
            row.update(rf.observe(raw,panel))
            log = raw['sample']
            if annotate:
                row.update(annotate(raw))
            moves = log.get('repairs',[])
            attacks = [a['tick'] for a in raw['rolls'] if a['side']==raw['side']]
            row.update(repairs=len(moves),resumedCast=sum(any(t<u<=t+10 for u in attacks) for t in moves),
                       lastRoll=max((a['tick'] for a in raw['rolls']),default=-1))
            for k,label in [('estimates','estimate'),('shadow','shadow'),('remaining','remaining')]:
                seq = log.get(k,[])
                applicable = row['arm'] in tracked or (row['arm']=='prior' and k=='estimates')
                if len(seq)!=(row['ticks'] if applicable else 0):
                    raise ValueError('Unexpected Blue trace length '+k)
                for t in rf.LANDMARKS:
                    row[label+str(t)] = seq[t] if len(seq)>t else -999
    return rows


def validate(rows,policies,first=FIRST,tracked=('blue',)):
    rf.validate(rows,ARMS,lambda:cases(first),lambda *a:schedule(*a,policies),dm_exempt=('prior','blue'))
    for r in rows:
        if (not 0<=r['resumedCast']<=r['repairs'] or (r['arm'] not in tracked and r['repairs'])):
            raise ValueError('Unexpected recovery')
        for t in rf.LANDMARKS:
            for k in ('estimate','shadow','remaining'):
                present = r['arm'] in tracked or (k=='estimate' and r['arm']=='prior')
                if (r[k+str(t)]!=-999) != (present and r['ticks']>t):
                    raise ValueError('Observation from wrong arm or tick')
            if r['arm'] in tracked and r['ticks']>t and r['remaining'+str(t)] not in (0,1,2):
                raise ValueError('Bad meal estimate')


def recovery(rows,first=FIRST):
    for p,c,b,_,_ in cases(first):
        if b:
            continue
        for arm in ARMS:
            g = [r for r in rows if (r['panel'],r['cell'],r['arm'])==(p,c,arm)]
            moved = [r for r in g if r['repairs']]
            yield dict(panel=p,cell=c,arm=arm,starts=len(g),timeouts=sum(r['result']=='timeout' for r in g),
                       moved=len(moved),steps=sum(r['repairs'] for r in g),
                       rolledWithin10=sum(r['resumedCast'] for r in g),
                       winsAfterMove=sum(r['win'] for r in moved),deathsAfterMove=sum(r['dead'] for r in moved))


def meal_error(rows):
    for mode in bt.MODES:
        for t in rf.LANDMARKS:
            g = [r for r in rows if r['arm']=='blue' and r['cell'].startswith(mode)
                 and r['block'] and r['ticks']>t]
            delta = [r['remaining'+str(t)]-r['left'+str(t)] for r in g]
            yield dict(mode=mode,tick=t,n=len(g),exact=delta.count(0),under=sum(v<0 for v in delta),
                       over=sum(v>0 for v in delta),maxError=max(map(abs,delta)))


def extras(primary,rows):
    levels = []
    for level in ('22','30'):
        group = [r for r in primary if r['cell'].endswith(level)]
        levels.extend(dict(level=level,**r) for r in ref.by_mode(group,ARMS))
    yield 'levels',levels
    direct = []
    for panel,rival in [('direct','interceptor'),('againstCombined','combined')]:
        for arm in ARMS:
            games = [r for r in rows if r['panel']==panel and r['arm']==arm]
            m = rf.metrics(games)
            direct.append(dict(opponent=rival,arm=arm,soleLosses=m['deaths']-m['mutual'],
                               **{k:m[k] for k in ('starts','wins','mutual','winPct','survivalPct','dps',
                                                    'incomingDps','netDps','meanTicks','netStock')}))
    yield 'head-to-head',direct


def report(folder=None,dest=BASE):
    audit()
    policies = bt.fit(dest=dest)
    if folder:
        rows = []
        for j,panel in enumerate(PANELS):
            phase = reduce_panel(panel,folder/f'{FIRST+j*100000}.gz')
            rows.extend(phase)
            print(panel,len(phase),flush=True)
    else:
        rows = common.read(dest)
    validate(rows,policies)
    score(rows,dest,bool(folder))


def score(rows,dest,write,first=FIRST,additional=None):
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',sum(r['ticks'] for r in rows),'ticks')
    if write:
        (dest/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    def save(name,table):
        data = list(table)
        ix.write_or_check(dest/(name+'.csv'),common.csv_bytes(data),write)
        print(name,len(data),flush=True)
    if additional:
        for name,table in additional(rows):
            save(name,table)
    primary = [r for r in rows if r['panel']!='againstCombined']
    for name,table in extras(primary,rows):
        save(name,table)
    save('summary',ref.by_mode(primary,ARMS))
    save('summary-paired',ref.aggregate_effects(primary,first,ARMS))
    save('recovery',recovery(rows,first))
    stalls = [{k:r[k] for k in ('panel','cell','arm','rival','seed','side','ticks','lastRoll','endHP','rivalHP')}
              for r in rows if r['result']=='timeout']
    if stalls:
        save('timeouts',stalls)
    save('meal-errors',meal_error(rows))
    save('calibration',ref.calibration(rows,('estimate','shadow')))
    save('estimates',ref.diagnostic(rows))
    save('sensitivity',ref.sensitivity(rows))
    for k in ('combined','prior'):
        save('blue-minus-'+k,ref.blue_differences(rows,k))
    for name,table in rf.tables(rows,ARMS,lambda:cases(first),list(combinations(ARMS,2))):
        save(name,table)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('train','diagnose','followup','test','reduce','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=5)
    args = parser.parse_args()
    if args.action!='verify' and not args.raw:
        parser.error('Supply a scratch directory with --raw')
    if args.jobs<1:
        parser.error('Expected at least one worker')
    if args.action=='train':
        audit()
        bt.fit(args.raw.resolve(),jobs=args.jobs)
    elif args.action=='followup':
        bt.followup(args.raw.resolve())
    elif args.action=='diagnose':
        bt.diagnose(args.raw.resolve())
    else:
        if args.action=='test':
            run(args.raw.resolve(),args.jobs)
        report(None if args.action=='verify' else args.raw)
