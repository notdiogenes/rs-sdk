"""Independent validation of the visible rapid-crossing rule."""
import argparse
import gzip
import json
from pathlib import Path

import mode_intercept_referee as main
from mode_intercept import bt, ct, ix, models, TEST, prev
from mode_intercept_referee import common

BASE=main.BASE/'rapid'
TEST_STAIRS=bt.blocks(2052000000,16)
TIMES=(8,10,12,14,16,20,24,56)
ARMS=('intercept','complete','rapid')


def audit():
    ct.audit((prev.TEST,[('escape22',2050000000,5)],TEST,TEST_STAIRS))


def policies(m):
    p=models(m)
    return dict(intercept=p['intercept'],complete=p['complete'],rapid=dict(p['intercept'],reentry='rapid'))


def schedule(c,s,n):
    rivals={f'stairs{t}':dict(panel='stairs',departure=t) for t in TIMES}
    return bt.games_for(c,s,n,policies(c[:-2]),rivals)


def blocks(level):
    return [spec for spec in TEST_STAIRS if spec[0].endswith(level)]


def run(folder,jobs):
    audit()
    for level in ('22','30'):
        path,games=bt.batch(folder,level,blocks(level),schedule,jobs)
        print(level,len(games),path,flush=True)


def prefix(raw):
    return 'intercept',next(iter(raw['stairs']['reengage']),None)


def annotate(raw):
    s=raw['stairs']
    brief=next((end for start,end in zip(s['regained'],s['lost'][1:]) if end-start<=2),None)
    if raw['arm']=='rapid' and any(brief is None or t<=brief for t in s['reengage']):
        raise ValueError('Attack before brief contact')
    return dict(main.annotate(raw,int(raw['rival'][6:])),brief=int(brief is not None))


def extract(folder):
    pool={m:dict(policies(m),**{f'stairs{t}':dict(pressure={}) for t in TIMES}) for m in main.MODES}
    rows=[]
    for level in ('22','30'):
        design=blocks(level)
        path=folder/f'{design[0][1]}.gz'
        rows.extend(main.ref.extract(path,pool,design=design,arms=ARMS,control='intercept',
                                     challengers=ARMS[1:],annotate=annotate,match_prefix=prefix))
    return rows


def validate(rows):
    paired={}
    expected=(g for level in ('22','30') for spec in blocks(level) for g in schedule(*spec)[0])
    for r,g in zip(rows,expected,strict=True):
        gear=g['gear'][0]
        cell=('deathmatch' if gear['deathmatch'] else 'escape')+str(gear['studyLevel'])
        key=r['seed'],r['side'],r['rival']
        if ((cell,g['seed'],g['side'],g['rival'],g['candidate']) != (r['cell'],*key,r['arm'])
                or g['safety']!=50 or g['gear'][1]!=gear or not gear['goondelf']
                or r['win']+r['dead']!=int(r['result']=='ko')
                or r['accepted']!=int(r['result']=='logout')
                or r['reentry']>r['regained']
                or (r['arm']=='rapid' and r['reentry'] and not r['brief'])):
            raise ValueError(('Bad crossing record',key))
        if r['arm']=='intercept':
            paired[key]=r
        elif not r['reentry'] and dict(r,arm='intercept')!=paired[key]:
            raise ValueError(('Inactive variant changed combat',key))
    main.ref.verify_ledger(rows,ARMS)


def tables(rows):
    scores,paired,diffs=[],[],[]
    for cell in ('all',*main.MODES,*bt.CELLS):
        pool=[r for r in rows if cell=='all' or r['cell'].startswith(cell)]
        for rival in ('all',*(f'stairs{t}' for t in TIMES)):
            subset=[r for r in pool if rival=='all' or r['rival']==rival]
            groups={a:[r for r in subset if r['arm']==a] for a in ARMS}
            metrics={a:dict(main.score(g),brief=sum(r['brief'] for r in g)) for a,g in groups.items()}
            for arm,result in metrics.items():
                scores.append(dict(cell=cell,rival=rival,arm=arm,**result))
            for arm,base in [('complete','intercept'),('rapid','intercept'),('rapid','complete')]:
                label=dict(cell=cell,rival=rival,arm=arm,reference=base)
                baseline=metrics[base]
                change={k:None if v is None or baseline[k] is None else round(v-baseline[k],5)
                        for k,v in metrics[arm].items() if k not in ('low','high')}
                diffs.append(dict(**label,**change))
                paired.append(dict(**label,**main.previous.effects(groups[arm],groups[base])))
    return [('scores',scores),('differences',diffs),('paired',paired)]
def report(folder=None):
    audit()
    chosen={m:policies(m) for m in main.MODES}
    rows=extract(folder) if folder else common.read(BASE)
    validate(rows)
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',
          sum(r['ticks'] for r in rows),'ticks',sum(r['result']=='timeout' for r in rows),'timeouts',flush=True)
    if folder:
        BASE.mkdir(exist_ok=True,parents=True)
        (BASE/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    ix.write_or_check(BASE/'policies.json',(json.dumps(chosen,indent=2)+'\n').encode(),bool(folder))
    for name,table in tables(rows):
        ix.write_or_check(BASE/(name+'.csv'),common.csv_bytes(table),bool(folder))
        print(name,len(table),len(table[0]),flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=('run','reduce','verify'))
    p.add_argument('--raw',type=Path)
    p.add_argument('--jobs',type=int,default=5)
    args=p.parse_args()
    if args.action!='verify' and not args.raw:
        p.error('Specify --raw for new or archived engine traces')
    if args.jobs<1:
        p.error('Expected a positive worker count')
    if args.action=='run':
        run(args.raw.resolve(),args.jobs)
    report(None if args.action=='verify' else args.raw)
