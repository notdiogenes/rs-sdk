"""Fresh safety-50 qualification of the observed Saradomin loadout."""
import argparse
import csv
import json
from pathlib import Path

import adaptive_v9_final as prev
from adaptive_v9_final import v9
from loadouts import GOONDELF

BASE = v9.BASE.parent/'adaptive-sara'
RIVALS = (*v9.FIELD, 'pursuit')
CELLS = ('escape30','deathmatch30','escape22','deathmatch22')
OPTIONS = {f'{mode}{t}{int(op)}':dict(cast=mode,display=t,opener=op)
           for t in (0,1,2,3) for mode in ('never','guard','mix') for op in (False,True)}
OPTIONS['always']=dict(cast='always',display=0,opener=True)


def schedule(panel, cell, first, count, policies, rivals=RIVALS):
    dm=cell.startswith('deathmatch')
    level=int(cell[-2:])
    lineup,field,_=v9.prev.v8.fixtures(cell.replace('22','30'))
    field['pursuit']=lineup['selective']
    kit=dict(GOONDELF,deep=True,deathmatch=dm,studyLevel=level)
    actor=(kit,lineup['selective'][1])
    foes={k:(kit,field[k][1]) for k in rivals}
    games,nets=v9.pivot.schedule(first,count,dict.fromkeys(policies,actor),foes,True,dm)
    for g in games:
        spec=dict(technique='control',panel='duel')
        model=policies[g['candidate']]
        if model is not None:spec['successor']=model
        g.update(encounter=spec,measureCombat=True,recordDamage=True,recordTimeout=True)
    return games,nets


def options():
    model=prev.candidate()
    return {k:dict(model,pressure=v) for k,v in OPTIONS.items()}


SHORTLIST=('never31','mix31','never21','guard11','mix11','always','mix30')
TARGET=1841/517.6


def train_cases():
    for j,c in enumerate(CELLS):
        for b in (0,1):
            yield 'field',c,b,1850100000+1000*j+100*b,4


def train_schedule(*args):
    choices=options()
    return schedule(*args,{k:choices[k] for k in SHORTLIST})


def cases():
    for j,c in enumerate(CELLS):
        for b in (0,1):
            yield 'field',c,b,1851000000+1000*j+100*b,16


def audit():
    sets=[(s,n) for f in (prev.stairs.cases,prev.cases,train_cases,cases,validation_cases) for _,_,_,s,n in f()]
    v9.audit(sets+[(1850000000,1),(1850000010,1),(1850001000,1),(1850001100,1),(1853000000,6)])


def train(folder,jobs=5):
    audit()
    v9.prior.run_blocks(folder,jobs,None,train_cases,train_schedule)


def fit(rows):
    # Protect the weakest depth/mode and penalize starts lost to deaths or escapes.
    def utility(name):
        selected=[r for r in rows if r['arm']==name]
        if {r['cell'] for r in selected}!=set(CELLS) or len(selected)!=4:
            raise ValueError('Incomplete training cells')
        return min(float(r['dps'])-2*(1-float(r['winPct'])/100)-2*(1-float(r['survivalPct'])/100)
                   for r in selected)
    return max(SHORTLIST,key=utility)


def train_report(raw,out=BASE):
    import gzip
    rows=[]
    for p,c,b,s,n in train_cases():
        with gzip.open(raw/f'{s}.gz') as f:
            for x in map(json.loads,f):
                rows.append(dict(panel=p,cell=c,block=b,**prev.common.measure(x)))
    prev.common.validate(rows,train_cases,train_schedule)
    out.mkdir(exist_ok=True,parents=True)
    scores=list(prev.common.group_rows(rows))
    model=options()[fit(scores)]
    (out/'train.csv').write_bytes(prev.common.csv_bytes(scores))
    (out/'train-starts.csv.gz').write_bytes(gzip.compress(prev.common.csv_bytes(rows),mtime=0))
    (out/'policy.json').write_text(json.dumps(model,indent=2)+'\n')
    print(len(rows),'training starts',fit(scores),flush=True)
    return model


def frozen(out=BASE):
    starts=prev.common.read(out,'train-starts.csv.gz')
    prev.common.validate(starts,train_cases,train_schedule)
    scores=list(prev.common.group_rows(starts))
    if prev.common.csv_bytes(scores)!=(out/'train.csv').read_bytes():
        raise ValueError('Training score mismatch')
    model=options()[fit(scores)]
    if model!=json.loads((out/'policy.json').read_text()):raise ValueError('Training mismatch')
    return model


def policies(model):
    return dict(control=None,initial=prev.candidate(),adaptive=model)


def score(raw,jobs=5,out=BASE):
    audit()
    model=frozen(out)
    v9.prior.run_blocks(raw,jobs,None,cases,lambda *args:schedule(*args,policies(model)))


def validation_cases():
    for j,c in enumerate(CELLS):
        for b in (0,1):
            yield 'native',c,b,1852000000+1000*j+b*100,6
    for j,c in enumerate(CELLS[::2]):
        for b in (0,1):
            yield 'south',c,b,1852010000+1000*j+b*100,6


def extended(panel,c,first,n,model):
    if panel=='field':return schedule(panel,c,first,n,policies(model))
    level=int(c[-2:])
    if panel=='native':
        games,nets=schedule(panel,c,first,n,policies(model))
        lineup,field,_=v9.prev.v8.fixtures(c.replace('22','30'))
        field['pursuit']=lineup['selective']
        for g in games:
            g['gear'][1-g['side']]=dict(field[g['rival']][0],studyLevel=level)
        return games,nets
    games,nets=v9.schedule('south',c,first,n,model)
    result=[]
    for g in games:
        if g['candidate']=='conceal':continue
        g['gear']=[dict(GOONDELF,deep=True,deathmatch=False,studyLevel=level) for _ in (0,1)]
        if g['candidate']=='adaptive':
            result.append(dict(g,candidate='initial',encounter=dict(g['encounter'],successor=prev.candidate())))
        result.append(g)
    return result,nets


def validation(raw,jobs=5,out=BASE):
    audit()
    model=frozen(out)
    v9.prior.run_blocks(raw,jobs,None,validation_cases,lambda *args:extended(*args,model))


def all_cases():
    yield from cases()
    yield from validation_cases()


def report(raw=None,out=BASE):
    from adaptive_v9_report import build
    audit()
    model=frozen(out)
    if model!=json.loads((BASE.parent/'adaptive-sara-model.json').read_text()):
        raise ValueError('Fleet model mismatch')
    build(out,raw,model,all_cases,lambda *a:extended(*a,model),
          lambda p,c:[('control','initial'),('control','adaptive'),('initial','adaptive')],
          lambda p,c:tuple(policies(model)))
    with (out/'scores.csv').open() as f:
        rows={(r['panel'],r['cell'],r['arm']):r for r in csv.DictReader(f)}
    for c in CELLS:
        r=rows['field',c,'adaptive']
        p=rows['field',c,'control']
        print(c,r['wins'],r['deaths'],r['dps'],r['incomingDps'],r['score'],p['score'])
        if (int(r['starts'])!=576 or float(r['dps'])<=TARGET or int(r['timeout']) or
                float(r['score'])<float(p['score'])-.02):
            raise ValueError('Failed qualification '+c)
    starts=prev.common.read(out)
    summary=[]
    for (panel,cell,arm),row in rows.items():
        selected=[r for r in starts if (r['panel'],r['cell'],r['arm'])==(panel,cell,arm)]
        strikes=int(row['spellRolls'])-sum(int(row[k]) for k in ('wave','flames','casts'))
        if strikes<0:
            raise ValueError('Spell counts do not reconcile')
        data=dict(panel=panel,cell=cell,arm=arm,starts=row['starts'],strikeRolls=strikes,
                  binds=row['casts'],dps=row['dps'],incomingDps=row['incomingDps'],score=row['score'])
        for block in (0,1):
            subset=[r for r in selected if r['block']==block]
            dps=sum(r['dealt'] for r in subset)/(.4*sum(r['ticks'] for r in subset))
            data[f'dpsBlock{block+1}']=round(dps,5)
            if panel=='field' and arm=='adaptive' and (len(subset)!=288 or dps<=TARGET):
                raise ValueError(f'Failed per-block DPS qualification {cell} {block+1}')
        summary.append(data)
    file=out/'spells.csv'
    if raw:
        file.write_bytes(prev.common.csv_bytes(summary))
    elif file.read_bytes()!=prev.common.csv_bytes(summary):
        raise ValueError('Spell summary mismatch')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage',choices=('verify','train','benchmark','rebuild'),nargs='?',default='verify')
    parser.add_argument('--raw',type=Path,help='Local directory for raw server outputs')
    parser.add_argument('--output',type=Path,default=BASE)
    parser.add_argument('--jobs',type=int,default=5)
    args=parser.parse_args()
    if args.stage!='verify' and not args.raw:
        parser.error('--raw is required to train, benchmark or rebuild')
    raw=args.raw.resolve() if args.raw else None
    if args.stage=='train':
        train(raw,args.jobs)
        train_report(raw,args.output)
    elif args.stage=='benchmark':
        score(raw,args.jobs,args.output)
        validation(raw,args.jobs,args.output)
        report(raw,args.output)
    else:
        if args.stage=='rebuild':
            train_report(raw,args.output)
        report(raw if args.stage=='rebuild' else None,args.output)
