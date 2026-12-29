"""Train on observed responses, then freeze a single policy for each mode."""
import gzip
import json

import ice_duel_referee as ref
from ice_duel_referee import duel, bt, common, ix, MODES

BASE = ref.BASE.parent/'adaptive-counter'
ARCHIVE = json.loads((ref.BASE/'policies.json').read_text())
CONTROLS = {m:dict(barrage=ARCHIVE[m]['original'],combined=bt.COMBINED,
                   red4=ARCHIVE[m]['red4'],blue4=ARCHIVE[m]['blue4']) for m in MODES}
TEST = bt.blocks(2021000000,48)


def options(m):
    p=CONTROLS[m]['barrage']
    def build(spells,bait,guard,cycle,forget=32):
        counter=dict(spells=spells,bait=bait,guard=guard,cycle=cycle,forget=forget)
        ice=dict(p['pressure']['ice'],counter=counter)
        return dict(p,pressure=dict(p['pressure'],ice=ice))
    return dict(patient=build(2,3,8,0), quick=build(2,3,1,0),
                delay=build(2,5,7,3), steady=build(2,3,6,5),
                pivot=build(3,4,7,0,48), short=build(2,3,6,0,18),
                read=build(2,4,1,3), late=build(2,5,7,0),
                disrupt=build(2,3,7,4), follow=build(2,3,7,3))


def design(phase):
    return bt.blocks(2020000000+phase*100000,(6,16)[phase])


def audit():
    old=[(s,n) for _,spec in ref.fixture_groups() for _,s,n in spec]
    new=[(s,n) for spec in (design(0),design(1),TEST) for _,s,n in spec]
    duel.seed_audit(old+new)


def play(folder,jobs,name,spec,pool):
    return bt.batch(folder,name,spec,lambda *a:duel.games(*a,pool,CONTROLS),jobs)


def pool():
    return {m:options(m) for m in MODES}


def receipt(path,fixtures):
    rows=list(duel.observations(path,fixtures))
    with gzip.open(path) as src:
        for r,a in zip(rows,map(json.loads,src),strict=True):
            log=a['sample'].get('counters',[])
            r.update(reply=sum(x[1] for x in log),cycle=sum(x[2] for x in log),
                     switches=sum(x[3] for x in log),first=log[0][0] if log else -1)
    return rows


def fit(folder=None,jobs=5,dest=BASE):
    audit()
    models=pool()
    board=[]
    if folder:
        dest.mkdir(exist_ok=True)
    for phase,name in enumerate(('fit','validation')):
        spec=design(phase)
        archive=dest/(name+'.csv.gz')
        if folder:
            rows=receipt(*play(folder,jobs,name,spec,models))
            archive.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
        else:
            rows=common.read(dest,archive.name)
        duel.check(rows,spec,models,CONTROLS)
        for m in MODES:
            order=duel.selection(rows,m,models[m])
            passed=order[:(3 if not phase else 1)]
            models[m]={s['arm']:models[m][s['arm']] for s in passed}
            print(name,m,list(models[m]),order[0],flush=True)
            for score in order:
                g=[r for r in rows if r['arm']==score['arm'] and r['cell'].startswith(m)]
                board.append(dict(stage=name,selected=int(score in passed),**score,
                                  detected=sum(r['first']>=0 for r in g),
                                  **{k:sum(r['win'] for r in g if r['rival']==k) for k in CONTROLS[m]}))
    result={m:dict(CONTROLS[m],adaptive=next(iter(models[m].values()))) for m in MODES}
    ix.write_or_check(dest/'selection.csv',common.csv_bytes(board),bool(folder))
    ix.write_or_check(dest/'policies.json',(json.dumps(result,indent=2)+'\n').encode(),bool(folder))
    return result
