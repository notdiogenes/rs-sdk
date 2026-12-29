"""Frozen one-change comparisons against the shipped Interceptor."""
import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path

import numpy as np

import interceptor_v10 as v10
from interceptor_v10 import ix, common, standard

BASE = Path(__file__).resolve().parent/'refinements'
V10 = json.loads(v10.RELEASE.read_text())
P = V10['pressure']
C = P['intercept']


def test_policy(**change):
    return dict(V10, pressure=dict(P, **change))


MODELS = dict(interceptor=V10, disengage=test_policy(disengage=True),
              strike=test_policy(intercept=dict(C, strike='guard', guardTicks=5)),
              step=test_policy(intercept=dict(C, localStep=True)),
              refreeze=test_policy(intercept=dict(C, conditional=True)),
              predict=test_policy(predictMelee=True))
TURNS = (8, 12, 20)


def cases():
    for panel, offset, count in [('turn',0,24), ('direct',1,64), ('south',2,8), ('field',3,8)]:
        for k, cell in enumerate(v10.go.CELLS):
            if panel=='south' and cell.startswith('deathmatch'):
                continue
            for b in (0,1):
                yield panel,cell,b,1880000000+offset*10000+k*1000+b*100,count


def audit():
    ix.audit([(s,n) for f in (v10.development,v10.cases,v10.confirmation,cases)
              for _,_,_,s,n in f()]+[(1872000000,6),(1885000000,50)])


def schedule(panel,cell,first,count):
    games,nets=ix.schedule('direct' if panel=='turn' else panel,cell,first,count,MODELS)
    result=[]
    for g in games:
        study=g['encounter']
        study['recordResources']=True
        if panel=='direct':
            study['rivalPolicy']=V10
        if panel=='turn':
            study.pop('rivalPolicy')
            for start in TURNS:
                result.append(dict(g,rival=f'turn{start}',encounter=dict(study,turnAt=start,panel='south')))
        else:
            result.append(g)
    return result,nets


def run(folder,jobs):
    audit()
    folder.mkdir(parents=True, exist_ok=True)
    config=folder/'models.json'
    if config.exists() and json.loads(config.read_text())!=MODELS:
        raise ValueError('Frozen rules changed')
    config.write_text(json.dumps(MODELS, indent=2)+'\n')
    v10.go.v9.prior.run_blocks(folder,jobs,None,cases,schedule)


LANDMARKS = (20, 40, 80)
MEAL = 20


def reserve(f):
    return f[16] - f[18] + MEAL * (f[17] - f[19])


def observe(raw, panel):
    frames = raw['sample']['frames']
    i = raw['side']
    out, inc = raw['landed'][::1-2*i]
    end = frames[-1]
    if frames[0][16:20] != [99, 2, 99, 2] or end[16:20:2] != raw['hp'][::1-2*i]:
        raise ValueError('Resource ledger mismatch')
    counter = [a for a in raw['rolls'] if a['side'] != i and a['style']=='melee']
    low = frames[0][3]
    turn = -1
    if panel == 'turn':
        for t, f in enumerate(frames):
            low = min(low, f[3])
            if frames[0][3]-low >= 3 and f[3]-low >= 2:
                turn = t
                break
    r = dict(turned=int(turn >= 0), foughtBack=int(turn >= 0 and any(a['tick'] >= turn for a in counter)),
             meleeIn=len(counter), guardedIn=sum(a['protected'] for a in counter),
             meals=2-end[17], rivalMeals=2-end[19], endHP=end[16], rivalHP=end[18],
             endPrayer=end[20], rivalPrayer=end[21], stock=end[16]+MEAL*end[17],
             rivalStock=end[18]+MEAL*end[19], stranded=int(not end[16] and end[17]>0),
             rivalStranded=int(not end[18] and end[19]>0))
    for t in LANDMARKS:
        f = frames[t] if t < raw['ticks'] else None
        net = sum(d for u,d in out if u <= t) - sum(d for u,d in inc if u <= t)
        values = [*f[16:22], net, max(abs(f[0]-f[2]), abs(f[1]-f[3])), max(0,f[4]), f[7]] if f else [-1]*10
        r.update({k+str(t):v for k,v in zip(('hp','food','opp','left','pp','oppPP','net','dist','hold','pray'), values)})
    return dict(r, **opening(raw, frames, i, out, inc))


def opening(raw, f, i, out, inc):
    # Distinguish a successful hold from an accurate roll or a visible splash.
    own = [a for a in raw['rolls'] if a['side']==i]
    first = next((a['tick'] for a in own if a['style'] in ('bind','blitz','barrage')), -1)
    t = next((t for t,v in enumerate(f) if v[4] > 0), -1)
    r = dict(firstCast=first, firstStuck=int(t>0 and first>=0 and t-first in (1,2)),
             holdTick=t, duration=0, prior=0, follow=0, outgoing=0, incoming=0,
             ate=0, spent=0, swing=0, complete=0)
    if t < 0:
        return r
    # First 20 held ticks, or until the fight or shorter hold ends.
    stop = min(t+20, t+f[t][4], raw['ticks'])
    if raw.get('stairs'):
        stop = next((u for u in range(t+1,stop) if f[u][4]<=0),stop)
    later = [d for a,(u,d) in zip((a for a in own if a.get('damage')),out)
             if t <= a['tick'] and t < u <= stop and a['style']!='bind']
    r.update(duration=f[t][4], prior=reserve(f[t]), complete=int(t+20 < raw['ticks'] and stop==t+20),
             follow=len(later), outgoing=sum(later), incoming=sum(d for u,d in inc if t < u <= stop),
             ate=f[t][19]-f[stop][19], spent=f[t][17]-f[stop][17], swing=reserve(f[stop])-reserve(f[t]))
    return r


def extract(raw, case):
    p,c,b,s,_ = case
    file = raw/f'{s}.gz'
    rows = standard.reduce_block(file,p,c,b,MODELS,triggers=True)
    with gzip.open(file) as src:
        for row,r in zip(rows,map(json.loads,src),strict=True):
            row.update(observe(r,p))
    return rows


def validate(rows, models=MODELS, scenarios=cases, fixtures=schedule, dm_exempt='predict'):
    if isinstance(dm_exempt,str):
        dm_exempt = (dm_exempt,)
    standard.validate(rows, models, scenarios, fixtures)
    ref = {(r['seed'],r['side'],r['rival']):r for r in rows if r['arm']=='interceptor'}
    for r in rows:
        if r['commits']-r['returns'] not in (0,1) or (r['onset']>=0) != bool(r['commits']):
            raise ValueError('Inconsistent pursuit')
        if r['cell'].startswith('deathmatch'):
            k = r['seed'],r['side'],r['rival']
            if r['commits'] or (r['arm'] not in dm_exempt and dict(r,arm='interceptor') != ref[k]):
                raise ValueError(f'Deathmatch divergence at {k}')
        if any((r['hp'+str(t)] >= 0) != (r['ticks'] > t) for t in LANDMARKS):
            raise ValueError('Terminal observation')
        if not (0 <= r['guardedIn'] <= r['meleeIn'] and 0 <= r['foughtBack'] <= r['turned']):
            raise ValueError('Invalid opponent counters')


def metrics(rows):
    m = v10.metrics(rows)
    n = len(rows)
    def total(k):
        return sum(r[k] for r in rows)
    m.update({k:total(k) for k in ('turned','foughtBack','meleeIn','guardedIn','stranded','rivalStranded',
                                   'dealt','taken','follow','outgoing','incoming','spent','ate','complete')})
    m.update({k:common.rate(total(k),n) for k in ('meals','rivalMeals','endHP','rivalHP','endPrayer',
                                                   'rivalPrayer','stock','rivalStock')})
    m.update(guardedInPct=common.rate(m['guardedIn'],m['meleeIn'],100),
             netStock=common.rate(total('stock')-total('rivalStock'),n),
             netDamage=common.rate(total('dealt')-total('taken'),n),
             cleanExits=sum(r['result']=='exit' and r['enemyExit'] for r in rows))
    return m


def tables(rows, models=MODELS, scenarios=cases, comparisons=None):
    scores = list(common.group_rows(rows, metrics=metrics))
    yield 'scores', scores
    yield 'exits', list(v10.exit_breakdown(rows))
    base = {(r['panel'],r['cell']):r for r in scores if r['arm']=='interceptor'}
    diffs = []
    for r in scores:
        if r['arm']=='interceptor':
            continue
        ref = base[r['panel'],r['cell']]
        diffs.append({k:v if k in ('panel','cell','arm') else
                      None if v is None or ref[k] is None else round(v-ref[k],5)
                      for k,v in r.items()})
    yield 'differences', diffs
    yield 'blocks', list(common.group_rows(rows,True,metrics))
    rivals = defaultdict(list)
    for r in rows:
        rivals[r['panel'],r['cell'],r['arm'],r['rival']].append(r)
    yield 'rivals', [dict(panel=p,cell=c,arm=a,rival=k,**metrics(group))
                     for (p,c,a,k),group in rivals.items()]
    pairs = comparisons or [('interceptor',a) for a in list(models)[1:]]
    extra = ('exitPP','meals','rivalMeals','stock','rivalStock','netStock','netDamage','chaseTicks','shared')
    paired = [dict(r,exitPP=100*int(r['result']=='exit' and r['enemyExit']),
                   netStock=r['stock']-r['rivalStock'],netDamage=r['dealt']-r['taken']) for r in rows]
    yield 'paired', list(common.effects(paired,scenarios,lambda p,c:pairs,lambda p,c:models,
                                       extra=True,per_start=extra))
    yield 'forecasts', list(forecasts(rows))
    yield 'holds', list(holds(rows))
    yield 'leads', list(leads(rows))


def estimate(X, y, train):
    """Ridge logit. Standardize on the training seeds and leave the intercept free."""
    mean, sd = X[train].mean(0), X[train].std(0)
    design = np.column_stack([np.ones(len(X)), (X-mean)/np.where(sd>0,sd,1)])
    A = design[train]
    weights = np.zeros(A.shape[1])
    penalty = np.eye(len(weights))
    penalty[0,0] = 0
    def sigmoid(z):
        return 1/(1+np.exp(-np.clip(z,-35,35)))
    for _ in range(40):
        p = sigmoid(A @ weights)
        h = A.T @ ((p*(1-p))[:,None]*A) + penalty
        step = np.linalg.solve(h, A.T @ (p-y[train]) + penalty @ weights)
        weights -= step
        if np.abs(step).max() < 1e-9:
            break
    return sigmoid(design[~train] @ weights)


def evaluate(y, pred):
    neg = np.sort(pred[y==0])
    pos = pred[y==1]
    auc = None
    if len(neg) and len(pos):
        auc = (np.searchsorted(neg,pos,'left')+np.searchsorted(neg,pos,'right')).mean()/(2*len(neg))
    return dict(test=len(y),wins=int(y.sum()),accuracy=round(float(((pred>=.5)==y).mean()),5),
                brier=round(float(((pred-y)**2).mean()),5),
                auc=None if auc is None else round(float(auc),5))


def forecasts(rows):
    # One reference arm. No duplicates from behaviorally identical challengers.
    for mode in ('escape','deathmatch'):
        base = [r for r in rows if r['arm']=='interceptor' and r['cell'].startswith(mode)]
        for t in LANDMARKS:
            group = [r for r in base if r['ticks']>t]
            train = np.array([r['block']==0 for r in group])
            test = [r for r in group if r['block']==1]
            y = np.array([r['win'] for r in group])
            def feature(k):
                return np.array([r[k+str(t)] for r in group])
            hp = feature('hp')-feature('opp')
            stock = hp+MEAL*(feature('food')-feature('left'))
            net = feature('net')
            models = dict(constant=[np.ones(len(group))], hp=[hp], net=[net], reserve=[stock],
                          context=[stock, feature('hp'), feature('food'), feature('left'),
                                   feature('pp'),feature('oppPP'),feature('dist'),feature('hold'),
                                   feature('pray')==8,feature('pray')==32,
                                   [r['cell'].endswith('30') for r in group]])
            for name,features in models.items():
                pred = estimate(np.column_stack(features), y, train)
                for cohort in ('all','ko','direct','field','turn','south'):
                    keep = np.array([cohort=='all' or r['panel']==cohort or r['result']==cohort for r in test])
                    if not keep.any():
                        continue
                    yield dict(mode=mode,tick=t,cohort=cohort,model=name,train=int(train.sum()),
                               sameNet=int((stock[~train][keep]==net[~train][keep]).sum()),
                               **evaluate(y[~train][keep],pred[keep]))


def leads(rows):
    groups = defaultdict(list)
    for r in rows:
        if r['arm']!='interceptor' or r['block']!=1:
            continue
        for t in LANDMARKS:
            if t>=r['ticks']:
                continue
            s = str(t)
            gap = r['hp'+s]-r['opp'+s]+MEAL*(r['food'+s]-r['left'+s])
            bucket = 'behind' if gap<=-MEAL else 'ahead' if gap>=MEAL else 'close'
            for panel in ('all',r['panel']):
                groups[r['cell'][:-2],t,panel,bucket].append(r)
    for (mode,t,panel,bucket),g in groups.items():
        wins = sum(r['win'] for r in g)
        yield dict(mode=mode,tick=t,panel=panel,bucket=bucket,starts=len(g),wins=wins,
                   winPct=common.rate(wins,len(g),100),deaths=sum(r['dead'] for r in g),
                   exits=sum(r['result']=='exit' and r['enemyExit'] for r in g),
                   draws=sum(r['result']=='draw' for r in g))


def holds(rows):
    groups = defaultdict(list)
    for r in rows:
        if not r['cell'].startswith('escape') or r['firstCast']<0:
            continue
        labels = [('firstCast','stuck' if r['firstStuck'] else 'miss')]
        if r['holdTick']>0:
            labels.append(('firstHold',str(r['duration'])))
        if r['complete']:
            clean = not r['incoming']
            multi = r['follow']>=2
            category = ('free' if clean else 'traded') + ('2plus' if multi else '0to1')
            labels.append(('full',category))
            if abs(r['prior'])<=MEAL:
                labels.append(('within20',category))
                if clean and multi:
                    labels.append(('within20Free2','ate' if r['ate'] else 'noMeal'))
                    labels.append(('within20Free2Lead','ahead' if r['prior']>0 else 'evenOrBehind'))
        for level in ('both',r['cell'][-2:]):
            for analysis,bucket in labels:
                groups[r['panel'],level,r['arm'],analysis,bucket].append(r)
    for (p,level,a,analysis,bucket),g in groups.items():
        def total(k):
            return sum(r[k] for r in g)
        held = [r for r in g if r['holdTick']>0]
        yield dict(panel=p,level=level,arm=a,analysis=analysis,bucket=bucket,starts=len(g),
                   wins=total('win'),winPct=common.rate(total('win'),len(g),100),
                   exits=sum(r['result']=='exit' and r['enemyExit'] for r in g),deaths=total('dead'),
                   held=len(held),ateAny=sum(r['ate']>0 for r in held),
                   **{k:common.rate(sum(r[k] for r in held),len(held))
                      for k in ('prior','outgoing','incoming','follow','swing','ate','spent')})


def report(raw=None, dest=BASE):
    audit()
    if raw:
        if json.loads((raw/'models.json').read_text()) != MODELS:
            raise ValueError('Wrong benchmark variants')
        dest.mkdir(parents=True,exist_ok=True)
        rows = [row for case in cases() for row in extract(raw,case)]
    else:
        rows = common.read(dest)
    validate(rows)
    print(f'{len(rows)} paired starts on {len(set(r["seed"] for r in rows))} seeds')
    if raw:
        (dest/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    ix.write_or_check(dest/'models.json',(json.dumps(MODELS,indent=2)+'\n').encode(),bool(raw))
    for name,data in tables(rows):
        ix.write_or_check(dest/(name+'.csv'),common.csv_bytes(data),bool(raw))
        print(name,len(data))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('run','reduce','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=5)
    args = parser.parse_args()
    if args.action != 'verify' and not args.raw:
        parser.error('Supply --raw with a scratch directory')
    if args.action == 'run':
        run(args.raw.resolve(),args.jobs)
    report(None if args.action=='verify' else args.raw)
