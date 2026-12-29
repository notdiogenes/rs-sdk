"""Matched controls for mode selection, late pursuit and stair reacquisition."""
import argparse
import gzip
import json
from pathlib import Path

import mode_intercept as study
import reserve_split_referee as previous
from mode_intercept import ARMS, BASE, GROUPS, MODES, TEST, ix
from reserve_split_referee import ref, common, RUNNERS

EXTRA=('stairs16','stairs24')
PAIRS=(('byMode','reserveSplit'),('intercept','byMode'),('complete','intercept'),
       ('complete','adaptive'),('complete','reserveSplit'),('complete','byMode'))


def prefix(raw):
    log=raw['sample']
    if raw['arm']=='complete':
        return 'intercept',next(iter((raw.get('stairs') or {}).get('reengage',[])),None)
    if raw['arm']=='intercept':
        return 'byMode',next(iter(log.get('breaks',[])),None)
    return 'adaptive',next((x[0] for x in log.get('counters',[])),None)


def annotate(raw, departure=None, *, legacy=False):
    frames=raw['sample']['frames']
    breaks=raw['sample'].get('breaks',[])
    stairs=raw['stairs'] or {}
    reentry=stairs.get('reengage',[])
    if any(t not in stairs['regained'] or frames[t][:2]!=frames[t][2:4] for t in reentry):
        raise ValueError('Reentry order without visible overlap')
    start=departure if departure is not None else {'stairs16':16,'stairs24':24}.get(raw['rival'])
    variant='adaptive' if raw['arm']=='adaptive' else 'reserveSplit'
    counters=None
    if legacy:
        if raw['sample'].get('counters') or breaks or reentry or len(frames[0]) not in (22,26):
            raise ValueError('Expected standard v9 without counterplay')
        counters=dict(pauses=0,resumes=0,falseStarts=0,inactive=0,offensive=0,both=0,firstPause=-1)
    result=previous.annotate(dict(raw,arm=variant),start_tick=start,counters=counters)
    crossed=stairs.get('crossings',[])
    hits=[a['tick'] for a in raw['rolls'] if a['side']==raw['side']]
    after=[t-crossed[0] for t in hits if crossed and t>=crossed[0]]
    late=raw['rival']=='late' and raw['ticks']>48
    frozen=bool(late and frames[48][27]>0)
    releases=sum(a[4]>0>b[4] for a,b in zip(frames,frames[1:]))
    return dict(result,releases=releases,breakTicks=len(breaks),breakFirst=breaks[0] if breaks else -1,
                reentry=len(reentry),postCross=int(bool(after)),firstDelay=after[0] if after else 0,
                frozenAtBreak=int(frozen),lostFrozen=int(frozen and raw['outcome']=='draw'),
                wonFrozen=int(frozen and raw['dead'][1-raw['side']] and not raw['dead'][raw['side']]))


def extract(folder,policies):
    models={m:dict(p,**{k:p['adaptive'] if k in ('double','late') else dict(pressure={})
                         for k in (*RUNNERS,*EXTRA)}) for m,p in policies.items()}
    rows=[]
    for group in GROUPS:
        design=study.blocks(group)
        path=folder/group/f'{design[0][1]}.gz'
        chunk=ref.extract(path,models,design=design,arms=ARMS,control='adaptive',
                          challengers=ARMS[1:],annotate=annotate,turn_rivals=('double','turn'),match_prefix=prefix)
        for r in chunk:
            r['panel']=group
        print(group,len(chunk),flush=True)
        rows.extend(chunk)
    return rows


def validate(rows):
    expected=(g for group in GROUPS for spec in study.blocks(group)
              for g in study.schedule(group,*spec)[0])
    paired={}
    for r,g in zip(rows,expected,strict=True):
        gear=g['gear'][0]
        cell=('deathmatch' if gear['deathmatch'] else 'escape')+str(gear['studyLevel'])
        if ((r['cell'],r['seed'],r['side'],r['arm'],r['rival'])!=
            (cell,g['seed'],g['side'],g['candidate'],g['rival']) or r['ticks']<=0
            or r['result'] not in ('ko','draw','exit','logout','timeout')
            or r['win']+r['dead']!=int(r['result']=='ko')
            or r['accepted']!=int(r['result']=='logout')
            or r['accepted'] and not (r['stairs'] and r['requests'])
            or r['movedWin']>r['win'] or not 0<=r['caughtAfter']<=r['moved']<=r['reached']):
            raise ValueError(('Invalid fixture or outcome',r['seed']))
        key=r['seed'],r['side'],r['rival']
        arm=r['arm']
        if arm=='adaptive':
            paired[key]={}
        paired[key][arm]=r
        same=None
        if arm=='byMode' and cell.startswith('deathmatch'):
            same='reserveSplit'
        elif arm=='complete' and not r['reentry']:
            same='intercept'
        elif arm=='intercept' and not r['breakTicks']:
            same='byMode'
        elif arm in ('reserveSplit','byMode') and r['first']==-1:
            same='adaptive'
        if same and dict(r,arm=same)!=paired[key][same]:
            raise ValueError(('Control mismatch',key,arm,same))
        if (r['breakTicks'] and arm not in ('complete','intercept') or
            r['reentry'] and (arm!='complete' or not r['stairs'])):
            raise ValueError('Unexpected action')
    ref.verify_ledger(rows,ARMS)


def score(rows):
    data=previous.score(rows)
    for field in ('releases','breakTicks','reentry','postCross','frozenAtBreak','lostFrozen','wonFrozen'):
        data[field]=sum(r[field] for r in rows)
    data.update(breakStarts=sum(bool(r['breakTicks']) for r in rows),
                reentryStarts=sum(bool(r['reentry']) for r in rows),
                firstDelay=common.rate(sum(r['firstDelay'] for r in rows),data['postCross']))
    for i in (0,1):
        data[f'seat{i}logouts']=sum(r['accepted'] for r in rows if r['side']==i)
    return data


def tables(rows):
    scores,deltas,paired=[],[],[]
    for cell in (*MODES,*study.bt.CELLS):
        pool=[r for r in rows if r['cell'].startswith(cell)]
        for rival in ('adaptive','runners',*RUNNERS,*EXTRA):
            subset=[r for r in pool if (r['rival'] in RUNNERS if rival=='runners' else r['rival']==rival)]
            groups={a:[r for r in subset if r['arm']==a] for a in ARMS}
            metrics={a:score(g) for a,g in groups.items()}
            for arm,result in metrics.items():
                scores.append(dict(cell=cell,rival=rival,arm=arm,**result))
            for arm,base in PAIRS:
                label=dict(cell=cell,rival=rival,arm=arm,reference=base)
                baseline=metrics[base]
                change={k:None if v is None or baseline[k] is None else round(v-baseline[k],5)
                        for k,v in metrics[arm].items() if k not in ('low','high')}
                deltas.append(dict(**label,**change))
                paired.append(dict(**label,**previous.effects(groups[arm],groups[base])))
    return [('scores',scores),('differences',deltas),('paired',paired)]


def report(folder=None):
    study.audit()
    policies={m:study.models(m) for m in MODES}
    rows=extract(folder,policies) if folder else common.read(BASE)
    validate(rows)
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',
          sum(r['ticks'] for r in rows),'ticks',sum(r['result']=='timeout' for r in rows),'timeouts',flush=True)
    if folder:
        BASE.mkdir(exist_ok=True)
        (BASE/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    ix.write_or_check(BASE/'policies.json',(json.dumps(policies,indent=2)+'\n').encode(),bool(folder))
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
        study.run(args.raw.resolve(),args.jobs)
    report(None if args.action=='verify' else args.raw)
