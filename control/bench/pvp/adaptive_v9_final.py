"""Final prospective comparison after the stair and recast timing pilots."""
import argparse
import csv
import json
from pathlib import Path

import adaptive_v9_stairs as stairs
from adaptive_v9_report import v9, build, common

BASE = v9.BASE/'final'


def candidate():
    return dict(stairs.candidate(), recast=True)


def cases():
    for p,c,b,s,n in v9.cases():
        yield p,c,b,s+2000000,n


def audit():
    v9.audit([(s,n) for f in (stairs.cases,cases) for _,_,_,s,n in f()])


def arms(panel,cell):
    original=v9.arms(panel,cell)
    if panel in ('south','retreat') and cell in ('escape30','escape22'):
        return (*original,'initial')
    return original


def schedule(panel,cell,first,n):
    games,nets=v9.schedule(panel,cell,first,n,candidate())
    if 'initial' not in arms(panel,cell):
        return games,nets
    initial=v9.frozen()
    result=[]
    for g in games:
        result.append(g)
        if g['candidate']=='adaptive':
            result.append(dict(g,candidate='initial',encounter=dict(g['encounter'],successor=initial)))
    return result,nets


def comparisons(panel,cell):
    policies=arms(panel,cell)
    return [('control',a) for a in policies[1:]]+[(a,'adaptive') for a in policies[1:] if a!='adaptive']


def compare(folder,write=False):
    """One line for every metric, including comparator arms when applicable."""
    grouped={}
    with (folder/'scores.csv').open() as f:
        for r in csv.DictReader(f):
            p,c,arm=(r.pop(k) for k in ('panel','cell','arm'))
            grouped.setdefault((p,c),{})[arm]=r
    result=[]
    for (p,c),data in grouped.items():
        for metric,x in data['adaptive'].items():
            y=data['control'][metric]
            delta=round(float(x)-float(y),5) if x and y else None
            row=dict(panel=p,cell=c,metric=metric,pursuit=y,adaptive=x,delta=delta)
            for comp in ('conceal','staff','follow','wait','pursue','initial'):
                row[comp]=data.get(comp,{}).get(metric)
            result.append(row)
    path=folder/'comparison.csv'
    blob=common.csv_bytes(result)
    if write:
        path.write_bytes(blob)
    elif path.read_bytes()!=blob:
        raise ValueError('Comparison mismatch')


def report(raw=None,output=BASE):
    audit()
    model=candidate()
    build(output,raw,model,cases,schedule,comparisons,arms)
    compare(output,raw is not None)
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
        audit()
        v9.prior.run_blocks(args.raw.resolve(),args.jobs,None,cases,schedule)
    report(args.raw,args.output)
