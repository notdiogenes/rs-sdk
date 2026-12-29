"""Audit frozen Reserve + Split and compare matched starts with all three controls."""
import argparse
import gzip
import json
from pathlib import Path

import counter_trials_referee as trials
import reserve_split as study
from reserve_split import ARMS, GROUPS, BASE, MODES, TEST, ct, ix

ref=trials.ref
common=ct.common
RUNNERS=tuple(dict.fromkeys(k for names in GROUPS.values() for k in names if k!='adaptive'))


def annotate(raw, *, start_tick=None, counters=None):
    data=trials.annotate(raw) if counters is None else counters
    frames=raw['sample']['frames']
    rival=raw['rival']
    start=start_tick if start_tick is not None else dict(double=10,turn=15,immediate=1,late=48,stairs=12,stairsLate=56).get(rival)
    reached=start is not None and raw['ticks']>start
    t=-1
    if reached:
        if rival.startswith('stairs'):
            t=next(iter(raw['stairs']['crossings']),-1)
        else:
            z=frames[start][3]
            t=next((j for j in range(start+1,len(frames)) if frames[j][3]<=z-2),-1)
    us=raw['side']
    holds=[j for j in range(1,len(frames)) if frames[j][4]>0>=frames[j-1][4]]
    return dict(data,reached=int(reached),moved=int(t>=0),
                caughtAfter=int(t>=0 and any(j>=t for j in holds)),
                movedWin=int(t>=0 and raw['dead'][1-us] and not raw['dead'][us]),
                attackedAfter=int(t>=0 and any(a['side']==us and a['tick']>=t for a in raw['rolls'])))


def extract(folder,policies):
    models={m:dict(p,**{k:p['adaptive'] if k in ('double','late') else dict(pressure={})
                         for k in RUNNERS}) for m,p in policies.items()}
    rows=[]
    for group in GROUPS:
        design=study.blocks(group)
        raw=folder/group/f'{design[0][1]}.gz'
        chunk=ref.extract(raw,models,design=design,arms=ARMS,control='adaptive',
                          challengers=ARMS[1:],annotate=annotate,turn_rivals=('double','turn'))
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
        if r['arm']=='adaptive':
            paired[key]={}
        arm=r['arm']
        paired[key][arm]=r
        parent='split' if arm=='reserveSplit' else 'adaptive'
        if r['first']==-1 or (arm in ('reserve','reserveSplit') and not r['pauses']):
            if dict(r,arm=parent)!=paired[key][parent]:
                raise ValueError(('Inactive decisions changed the match',key,arm))
    ref.verify_ledger(rows,ARMS)


def score(rows):
    data=trials.score(rows)
    for k in ('reached','moved','caughtAfter','movedWin','attackedAfter'):
        data[k]=sum(r[k] for r in rows)
    data.update(movedWinPct=common.rate(data['movedWin'],data['moved'],100),
                movedPct=common.rate(data['moved'],data['reached'],100),
                postMoveFreezePct=common.rate(data['caughtAfter'],data['moved'],100))
    return data


def effects(group,control):
    out=ref.paired(group,control)
    for label,metric in [('exit',lambda r:r['enemyExit']),('logout',lambda r:r['accepted']),
                         ('lost',lambda r:r['result']=='draw'),('contact',lambda r:r['contact']),
                         ('survival',lambda r:1-r['dead'])]:
        diff=[dict(cell=x['cell'],seed=x['seed'],value=100*(metric(x)-metric(y)))
              for x,y in zip(group,control,strict=True)]
        lo,hi=ref.ref.interval(diff,lambda r:r['value'])
        out[label+'PP']=common.rate(sum(r['value'] for r in diff),len(diff))
        out[label+'Low'],out[label+'High']=lo,hi
    return out


def tables(rows):
    scores,deltas,paired=[],[],[]
    for cell in (*MODES,*study.bt.CELLS):
        pool=[r for r in rows if r['cell'].startswith(cell)]
        for rival in ('adaptive','runners',*RUNNERS):
            subset=[r for r in pool if (r['rival'] in RUNNERS if rival=='runners' else r['rival']==rival)]
            groups={a:[r for r in subset if r['arm']==a] for a in ARMS}
            metrics={a:score(g) for a,g in groups.items()}
            label=dict(cell=cell,rival=rival)
            for arm,result in metrics.items():
                scores.append(dict(**label,arm=arm,**result))
            result=metrics['reserveSplit']
            for a in ARMS[:-1]:
                base=metrics[a]
                change={k:None if v is None or base[k] is None else round(v-base[k],5)
                        for k,v in result.items() if k not in ('low','high')}
                deltas.append(dict(**label,reference=a,**change))
                paired.append(dict(**label,reference=a,**effects(groups['reserveSplit'],groups[a])))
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
