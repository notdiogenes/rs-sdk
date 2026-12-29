"""Build or verify the v9 scorecards. Preserve pairs by seed and profile."""
import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path

import adaptive_v9 as v9
import counterplay_report as common

EXTRA = ('stepEligible','stepStarts','stepOrders','spellOrders','climbEligible','climbOrders','climbApproved',
         'stepChanged','stairChanged','postWin','postStart','froze','rollsStopped')


def reduce_block(file,panel,cell,block,policy_arms=('adaptive','wait','pursue','resume','initial'), *, triggers=False):
    rows=[]
    with gzip.open(file) as src:
        for raw in map(json.loads,src):
            r=common.measure(raw)
            events=raw.get('policy',{})
            stair=raw.get('stairs') or {}
            post=int(panel=='retreat' and r['ticks']>80)
            arm=r['arm']
            if (arm in policy_arms)!=bool(events):
                raise ValueError('Wrong policy')
            r.update(stepEligible=int('hold' in events),stepStarts=int(bool(events.get('steps'))),
                     stepOrders=events.get('steps',0),spellOrders=events.get('spells',0),
                     climbEligible=int('climb' in events),climbOrders=len(stair.get('follows',[])),
                     climbApproved=events.get('follows',0),
                     stepChanged=int(bool(events.get('steps') or events.get('spells'))),
                     stairChanged=int(bool(stair.get('follows'))),
                     postWin=r['win']*post,postStart=post,froze=int(bool(r['impacts'])),
                     rollsStopped=int(r['ticks']>=300 and all(a['tick']<r['ticks']-100 for a in raw['rolls'])))
            if triggers:
                trace=raw['sample']
                r.update(commits=trace.get('commits',0), returns=trace.get('returns',0),
                         onset=trace.get('onset',-1), chaseTicks=trace.get('chaseTicks',0))
            rows.append(dict(panel=panel,cell=cell,block=block,**r))
    return rows


def metrics(rows):
    score=common.metrics(rows)
    score.update({k:sum(r[k] for r in rows) for k in EXTRA})
    score.update(postWinPct=common.rate(score['postWin'],score['postStart'],100),
                 enteredPct=common.rate(score['stepStarts'],score['stepEligible'],100),
                 reengagedPct=common.rate(score['resumed'],score['stairStarts'],100),
                 hitRateOut=common.rate(score['hits'],sum(x['ticks'] for x in rows)*.4),
                 hitRateIn=common.rate(score['hitsTaken'],sum(x['ticks'] for x in rows)*.4),
                 ownEscapes=sum(r['ownExit'] and not r['dead'] for r in rows))
    return score


def comparisons(panel,cell):
    policies=v9.arms(panel,cell)
    return [('control',a) for a in policies[1:]]+[(a,'adaptive') for a in policies[1:-1]]


def outcomes(rows):
    return list(common.group_rows(rows,metrics=metrics))


def validate(rows,model,cases=v9.cases,schedule=None):
    common.validate(rows,cases,schedule or (lambda *args:v9.schedule(*args,model)))
    for r in rows:
        if r['shoves'] or (r['stepStarts'] and not r['stepEligible']) or r['postWin']>r['postStart']:
            raise ValueError('Unexpected adaptive action')
        if r['arm'] in ('adaptive','resume') and r['panel']=='stairs' and r['stairChanged'] and not r['climbApproved']:
            raise ValueError('Ungated stair follow')
        if r['arm']=='adaptive' and r['stepEligible'] and not r['cell'] in ('escape30','escape22'):
            raise ValueError('Step-out outside deep Escape')


def by_rival(rows):
    groups=defaultdict(list)
    for r in rows:
        groups[r['panel'],r['cell'],r['arm'],r['rival']].append(r)
    return [dict(panel=p,cell=c,arm=a,rival=o,**metrics(group)) for (p,c,a,o),group in groups.items()]


def report(folder,raw=None,model_dir=v9.BASE):
    v9.audit()
    model=v9.frozen(model_dir)
    build(folder,raw,model,v9.cases,None,comparisons,v9.arms)


def build(folder,raw,model,cases,schedule,pairs,arms):
    if raw:
        folder.mkdir(exist_ok=True,parents=True)
        rows=[]
        for p,c,b,seed,_ in cases():
            rows.extend(reduce_block(raw/f'{seed}.gz',p,c,b))
        validate(rows,model,cases,schedule)
        (folder/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    else:
        rows=common.read(folder)
        validate(rows,model,cases,schedule)
    tables=dict(scores=outcomes(rows), rivals=by_rival(rows),
                blocks=list(common.group_rows(rows,True,metrics)),
                paired=list(common.effects(rows,cases,pairs,arms,extra=True)))
    for name,data in tables.items():
        file=folder/f'{name}.csv'
        blob=common.csv_bytes(data)
        if raw:
            file.write_bytes(blob)
        elif blob!=file.read_bytes():
            raise ValueError('Score mismatch in '+name)
    print(len(rows),'evaluations,',sum(r['ticks'] for r in rows),'ticks,',
          len({r['seed'] for r in rows}),'test seeds',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--output',type=Path,default=v9.BASE)
    parser.add_argument('--model',type=Path,default=v9.BASE)
    args=parser.parse_args()
    report(args.output,args.raw,args.model)
