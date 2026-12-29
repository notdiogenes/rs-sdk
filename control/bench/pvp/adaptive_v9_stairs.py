"""Fresh-seed Deathmatch confirmation of a post-study reacquisition change."""
import argparse
import json
from pathlib import Path

from adaptive_v9_report import v9, build

BASE = v9.BASE/'reacquire'
ARMS = ('control', 'follow', 'adaptive', 'resume')


def cases():
    for i,(level,n) in enumerate(((30,16),(22,12),(1,4))):
        for b in (0,1):
            yield 'stairs','deathmatch'+str(level),b,1832000000+i*1000+b*100,n


def schedule(panel,cell,first,n):
    model=v9.frozen()
    games,nets=v9.schedule(panel,cell,first,n,model)
    result=[]
    for g in games:
        if g['candidate'] not in ARMS:
            continue
        result.append(g)
        if g['candidate']=='adaptive':
            spec=dict(g['encounter'],successor=dict(model,reacquire=True))
            result.append(dict(g,candidate='resume',encounter=spec))
    return result,nets


def comparisons(panel,cell):
    return [(r,'resume') for r in ARMS[:-1]]


def candidate():
    return dict(v9.frozen(),reacquire=True)


def report(raw=None,output=BASE):
    v9.audit([(s,n) for _,_,_,s,n in cases()])
    model=candidate()
    build(output,raw,model,cases,schedule,comparisons,lambda p,c:ARMS)
    file=output/'candidate.json'
    if raw:
        file.write_text(json.dumps(model,indent=2)+'\n')
    elif json.loads(file.read_text())!=model:
        raise ValueError('Candidate mismatch')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--output',type=Path,default=BASE)
    parser.add_argument('--jobs',type=int,choices=range(1,7),default=5)
    args=parser.parse_args()
    if args.raw:
        v9.audit([(s,n) for _,_,_,s,n in cases()])
        v9.prior.run_blocks(args.raw.resolve(),args.jobs,None,cases,schedule)
    report(args.raw,args.output)
