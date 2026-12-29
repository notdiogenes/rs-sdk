"""Fit combat pressure without changing the interception or stair rules."""
import gzip
import json

import fixed_pursuit as prior
from fixed_pursuit import bt, ct, ix, MODES
from counter_trials import common, duel

BASE = prior.BASE.parent/'sustained'
FIT = bt.blocks(2070000000, 5)
VALID = bt.blocks(2070100000, 12)
TEST = bt.blocks(2071000000, 48)
FIELD = bt.blocks(2071100000, 32)
GATE = {'field': bt.blocks(2071200000, 32), 'direct': bt.blocks(2071300000, 128),
        'south': bt.blocks(2071400000, 16, ix.CELLS[::2])}


def audit():
    ct.audit((prior.prev.TEST, [('escape22',2050000000,5)], prior.study.TEST,
              prior.rapid.TEST_STAIRS, prior.TEST, *prior.LEGACY.values(),
              FIT, VALID, FIELD, TEST, *GATE.values()))


def options(mode):
    policy = prior.models(mode)['fixed']
    pressure = policy['pressure']

    def variant(**settings):
        ice = dict(pressure['ice'], **settings)
        return dict(policy, pressure=dict(pressure, ice=ice))

    return dict(fixed=policy, short=variant(displayTicks=1), full=variant(displayTicks=3),
                patient=variant(displayTicks=3, guard=9), early=variant(displayTicks=3, guard=1),
                trade=variant(displayTicks=3, under=False),
                tight=variant(displayTicks=2, under=False, guard=7),
                sustain=variant(displayTicks=3, under=False, guard=9, opener=False),
                magic=variant(guard=1), whip=variant(guard=9, under=False, opener=False))


def opponents(mode):
    controls = ct.parent.CONTROLS[mode]
    return dict(sara=ix.V9, combined=bt.COMBINED, whipOnly=bt.REDS['whip']['rivalPolicy'],
                barrage=controls['barrage'], red4=controls['red4'], blue4=controls['blue4'],
                adaptive=prior.models(mode)['adaptive'], pursuit=prior.models(mode)['fixed'])


def train_rivals():
    return {m:{k:v for k,v in opponents(m).items() if k in ('sara','combined','barrage','red4','pursuit')}
            for m in MODES}


def play(folder, jobs, stage, spec, pool):
    return bt.batch(folder/stage, stage, spec,
                    lambda *a:duel.games(*a,pool,train_rivals()), jobs)


def rank(rows, mode, pool):
    board = []
    for arm in pool:
        g = [r for r in rows if r['arm']==arm and r['cell'].startswith(mode)]
        n = len(g)
        def total(k):
            return sum(r[k] for r in g)
        safety = total('utility')/(5*n)
        dps = total('damage')/(0.4*total('ticks'))
        stock = total('stock')/n
        value = safety + 0.1*dps + 0.005*stock
        board.append(dict(mode=mode, arm=arm, starts=n, wins=total('win'), deaths=total('dead'),
                          timeouts=sum(r['result']=='timeout' for r in g), score=safety, dps=dps,
                          incoming=total('taken')/(0.4*total('ticks')), reserve=stock,
                          meals=total('meals')/n, value=value))
    return sorted(board, key=lambda a:(a['timeouts'], -a['value'], a['arm']!='fixed', a['arm']))


def fit(folder=None, jobs=5):
    pool = {m:options(m) for m in MODES}
    board = []
    if folder:
        BASE.mkdir(exist_ok=True)
    for stage,spec in [('fit',FIT),('validation',VALID)]:
        file = BASE/(stage+'.csv.gz')
        if folder:
            rows = ct.parent.ref.measure(*play(folder,jobs,stage,spec,pool))
            # Rival ice ledger columns exist only when the opponent uses Ancients.
            rows = [{k:v for k,v in r.items() if not k.startswith("opp")} for r in rows]
            file.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
        else:
            rows = common.read(BASE,file.name)
        duel.check(rows,spec,pool,train_rivals())
        for m in MODES:
            ranked = rank(rows,m,pool[m])
            keep = [r['arm'] for r in ranked if r['arm']!='fixed'][:3]+['fixed'] if stage=='fit' else [ranked[0]['arm']]
            print(stage,m,keep,ranked[0],flush=True)
            pool[m] = {a:pool[m][a] for a in keep}
            board.extend(dict(stage=stage,selected=int(r['arm'] in keep),**r) for r in ranked)
    result = {m:dict(fixed=options(m)['fixed'],sustained=next(iter(pool[m].values()))) for m in MODES}
    ix.write_or_check(BASE/'selection.csv',common.csv_bytes(board),bool(folder))
    ix.write_or_check(BASE/'policies.json',(json.dumps(result,indent=2)+'\n').encode(),bool(folder))
    return result


def groups():
    yield 'revised', FIELD
    for name,spec in GATE.items():
        yield 'gate-'+name, spec
    for name in prior.study.GROUPS:
        yield name, [x for x in TEST if name in ('combat','south') or x[0].endswith(name[-2:])]


def schedule(models, name, cell, seed, count):
    mode = cell[:-2]
    arms = dict(v9=ix.V9, **models[mode])
    if name=='revised':
        return duel.games(cell,seed,count,{mode:arms},{mode:opponents(mode)})
    if name.startswith('gate-'):
        name = name[5:]
        games,nets = ix.schedule(name,cell,seed,count,arms)
        for g in games:
            g['encounter']['recordResources'] = True
        return games,nets
    return prior.prev.schedule(name,cell,seed,count,policies=models[mode],names=prior.study.GROUPS[name])


def run(folder, jobs=5):
    audit()
    models = fit()
    for name,spec in groups():
        path,games = bt.batch(folder/name,name,spec,lambda *a:schedule(models,name,*a),jobs)
        print('Completed',name,len(games),path,flush=True)
