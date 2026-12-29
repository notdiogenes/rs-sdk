"""Frozen-policy evaluation on the local server. No test results enter training."""
import argparse
from collections import defaultdict
from itertools import combinations
import gzip
import json
from pathlib import Path

import team_study as study
from team_study import BASE, CELLS, common, ix, rf, standard

ARMS = ('interceptor','combined','blue')
# All tests are in a different range from selection. Red challenge configurations
# differ from the training set in departure, depth, repetition and spell timings.
UNSEEN = dict(pivot=study.red(2,3,13,8,20), late=study.red(6,2,23,6,18,False),
              feign=study.red(4,0,9,4,16), caster=study.red(2,2,close=False))
PANELS = dict(direct=32,turn=16,south=8,field=6,challenge=10,previous=12)


ORIGINAL = 1900000000
CURRENT = 1910000000


def cases(first=ORIGINAL):
    for j,(panel,n) in enumerate(PANELS.items()):
        for k,c in enumerate(CELLS):
            if panel=='south' and c.startswith('deathmatch'):
                continue
            for block in range(2):
                yield panel,c,block,first+100000*j+1000*k+100*block,n


def audit():
    extra = [(s,n) for f in (rf.v10.development,rf.v10.cases,rf.v10.confirmation,rf.cases,cases)
             for _,_,_,s,n in f()]
    extra.extend((s,n) for _,_,_,s,n in cases(CURRENT))
    for phase in (study.blocks(1890000000,12),study.blocks(1890100000,12),study.design(0),study.design(1)):
        extra.extend((s,n) for _,s,n in phase)
    ix.audit(extra+[(1872000000,6),(1885000000,50)])
    if any(v in study.REDS.values() for v in UNSEEN.values()):
        raise ValueError('Training policy in unseen panel')


def schedule(panel,c,first,n,policies):
    models = policies[c[:-2]]
    if panel=='challenge':
        return study.games_for(c,first,n,models,UNSEEN)
    if panel=='previous':
        return study.games_for(c,first,n,models,dict(adaptive=dict(rivalPolicy=ix.V9),pursuit={}))
    if panel=='turn':
        return study.games_for(c,first,n,models,
                               {f'turn{t}':dict(turnAt=t,panel='south') for t in rf.TURNS})
    games,nets = ix.schedule(panel,c,first,n,models)
    for g in games:
        g['encounter']['recordResources'] = True
        if panel=='direct':
            g['encounter']['rivalPolicy'] = rf.V10
    return games,nets


def trial(folder, policies, panel, jobs, first):
    sample = [(c,s,n) for p,c,b,s,n in cases(first) if panel==p]
    return study.batch(folder,panel,sample,lambda c,s,n:schedule(panel,c,s,n,policies),jobs)


def reduce_panel(panel,path,first=ORIGINAL):
    cells = {seed:(c,b) for p,c,b,s,n in cases(first) if p==panel for seed in range(s,s+n)}
    rows = standard.reduce_block(path,panel,'mixed',0,ARMS,triggers=True)
    with gzip.open(path) as src:
        for row,raw in zip(rows,map(json.loads,src),strict=True):
            row['cell'],row['block'] = cells[row['seed']]
            row.update(rf.observe(raw,panel))
            trace = raw['sample'].get('estimates',[])
            if len(trace)!=(row['ticks'] if row['arm']=='blue' else 0):
                raise ValueError('Missing Blue observations')
            for t in rf.LANDMARKS:
                row['estimate'+str(t)] = trace[t] if len(trace)>t else -999
    return rows


def run(folder,jobs,first=CURRENT):
    audit()
    policies,selected = study.fit()
    print('Frozen',selected,flush=True)
    for panel in PANELS:
        path,games = trial(folder,policies,panel,jobs,first)
        if panel=='challenge' and any(g['encounter']['rivalPolicy'] is None for g in games):
            raise ValueError('Missing held-out opponent')
        print('Finished',panel,len(games),flush=True)


def calibration(rows, estimates=('estimate',)):
    """Compare Blue's live estimate with the private resource ledger on active ticks."""
    np = rf.np
    for mode in ('escape','deathmatch'):
        for tick in rf.LANDMARKS:
            t = str(tick)
            group = [r for r in rows if r['arm']=='blue' and r['cell'].startswith(mode) and r['ticks']>tick]
            truth = np.array([r['hp'+t]-r['opp'+t]+20*(r['food'+t]-r['left'+t]) for r in group])
            values = {('visible' if k=='estimate' else k):np.array([r[k+t] for r in group]) for k in estimates}
            train = np.array([r['block']==0 for r in group])
            y = np.array([r['win'] for r in group])
            for name,x in dict(values,ledger=truth).items():
                error = (x-truth)[~train]
                probabilities = rf.estimate(x[:,None],y,train)
                yield dict(mode=mode,tick=t,source=name,train=int(train.sum()),
                           exact=int((error==0).sum()),meanAbsError=round(float(np.abs(error).mean()),5),
                           maxError=int(np.abs(error).max()),**rf.evaluate(y[~train],probabilities))


def by_mode(rows, arms=ARMS):
    # Primary aggregate gives each profile family equal weight. Preserve
    # the per-panel figures so the field can't mask a specialist regression.
    for mode in ('escape','deathmatch'):
        for arm in arms:
            groups = defaultdict(list)
            for r in rows:
                if r['cell'].startswith(mode) and r['arm']==arm:
                    groups[r['panel'],r['cell']].append(r)
            scores = [rf.metrics(g) for g in groups.values()]
            yield dict(mode=mode,arm=arm,settings=len(groups),starts=sum(s['starts'] for s in scores),
                       **{key:round(sum(s[key] for s in scores)/len(scores),5)
                          for key in ('winPct','survivalPct','score','dps','incomingDps','netDps','meanTicks',
                                      'meals','rivalMeals','netStock')})




def diagnostic(rows):
    """Error in the live estimate, in HP. No missing estimates are imputed."""
    np = rf.np
    groups = defaultdict(list)
    for r in rows:
        if r['arm']!='blue' or not r['block']:
            continue
        for tick in rf.LANDMARKS:
            if r['ticks']<=tick:
                continue
            t = str(tick)
            actual = r['hp'+t]-r['opp'+t]+20*(r['food'+t]-r['left'+t])
            predicted = r['estimate'+t]
            for p in (r['panel'],'all'):
                groups[p,r['cell'][:-2],tick].append((actual,predicted))
    for (panel,mode,tick),pairs in groups.items():
        actual,estimate = np.array(pairs).T
        error = estimate-actual
        yield dict(panel=panel,mode=mode,tick=tick,n=len(pairs),exact=int((error==0).sum()),
                   over=int((error>0).sum()),under=int((error<0).sum()),
                   missedLead=int(((actual>=20)&(estimate<20)).sum()),
                   leads=int((actual>=20).sum()),meanError=round(float(error.mean()),5),
                   meanAbsError=round(float(np.abs(error).mean()),5),maxError=int(np.abs(error).max()))


def aggregate_effects(rows, first=ORIGINAL, arms=ARMS, fixtures=None):
    """Resample each independent block, keeping opponents and seats on the same seed."""
    np = rf.np
    rng = np.random.default_rng(235)
    grouped = defaultdict(list)
    for r in rows:
        grouped[r['panel'],r['cell'],r['arm']].append(r)
    for mode in ('escape','deathmatch'):
        samples = defaultdict(list)
        for p,c,b,_,n in (cases(first) if fixtures is None else fixtures()):
            if b or not c.startswith(mode):
                continue
            draws = np.hstack([rng.multinomial(n,np.full(n,1/n),size=5000) for _ in range(2)])
            weights = np.vstack([np.ones(2*n),draws])
            for arm in arms:
                g = grouped[p,c,arm]
                def totals(key):
                    return weights @ np.array([x[key] for x in g],float).reshape(2*n,-1).sum(1)
                win = totals('win')/len(g)
                survival = 1-totals('dead')/len(g)
                seconds = totals('ticks')*.4
                out,inc = totals('dealt')/seconds,totals('taken')/seconds
                metrics = dict(winPP=100*win,survivalPP=100*survival,dps=out,incomingDps=inc,netDps=out-inc,
                               score=win+.8*survival if mode=='escape' else win,
                               netStock=(totals('stock')-totals('rivalStock'))/len(g))
                for k,v in metrics.items():
                    samples[arm,k].append(v)
        for control,arm in combinations(arms,2):
            for metric in metrics:
                delta = np.mean(samples[arm,metric],axis=0)-np.mean(samples[control,metric],axis=0)
                lo,hi = np.quantile(delta[1:],[.025,.975])
                yield dict(mode=mode,reference=control,arm=arm,metric=metric,delta=round(float(delta[0]),5),
                           low=round(float(lo),5),high=round(float(hi),5),draws=len(delta)-1)


def blue_differences(rows, reference='combined'):
    scores = list(common.group_rows(rows,metrics=rf.metrics))
    base = {(r['panel'],r['cell']):r for r in scores if r['arm']==reference}
    for row in scores:
        if row['arm']!='blue':
            continue
        ref = base[row['panel'],row['cell']]
        yield {k:v if k in ('panel','cell','arm') else
               None if v is None or ref[k] is None else round(v-ref[k],5)
               for k,v in row.items()}



def sensitivity(rows):
    """Secondary only. Remove whole matched sets where any arm timed out."""
    def key(r):
        return r['seed'],r['side'],r['rival']
    stalls = {key(r) for r in rows if r['result']=='timeout'}
    for score in common.group_rows(rows,metrics=rf.metrics):
        p,c,a = score['panel'],score['cell'],score['arm']
        g = [r for r in rows if (r['panel'],r['cell'],r['arm'])==(p,c,a) and key(r) not in stalls]
        clean = rf.metrics(g)
        yield dict(panel=p,cell=c,arm=a,starts=score['starts'],removed=score['starts']-len(g),
                   dps=score['dps'],dpsWithout=clean['dps'],netDps=score['netDps'],netWithout=clean['netDps'],
                   score=score['score'],scoreWithout=clean['score'],winPct=score['winPct'],winWithout=clean['winPct'])


def timeouts(folder,first):
    for j,panel in enumerate(PANELS):
        with gzip.open(folder/f'{first+j*100000}.gz') as src:
            for line in src:
                if b'"outcome":"timeout"' not in line:
                    continue
                r = json.loads(line)
                f = r['sample']['frames'][-1]
                yield dict(panel=panel,seed=r['seed'],side=r['side'],arm=r['arm'],rival=r['rival'],
                           ticks=r['ticks'],lastRoll=max((a['tick'] for a in r['rolls']),default=-1),
                           x=f[0],z=f[1],enemyX=f[2],enemyZ=f[3],hp=f[16],enemyHP=f[18])


def report(folder=None, dest=BASE, first=ORIGINAL):
    audit()
    policies,_ = study.fit(dest=dest)
    if first==CURRENT:
        dest = dest/'current'
        if folder:
            dest.mkdir(exist_ok=True)
    if folder:
        rows = []
        for j,panel in enumerate(PANELS):
            phase = reduce_panel(panel,folder/f'{first+j*100000}.gz',first)
            rows.extend(phase)
            print(panel,len(phase),flush=True)
    else:
        rows = common.read(dest)
    rf.validate(rows,ARMS,lambda:cases(first),lambda *args:schedule(*args,policies),dm_exempt='blue')
    for row in rows:
        for t in rf.LANDMARKS:
            if (row['estimate'+str(t)]!=-999) != (row['arm']=='blue' and row['ticks']>t):
                raise ValueError('Estimate from the wrong fighter or tick')
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',sum(r['ticks'] for r in rows),'ticks')
    if folder:
        stalled = list(timeouts(folder,first))
        if len(stalled)!=sum(r['result']=='timeout' for r in rows):
            raise ValueError('Missing timeout trace')
        if stalled:
            (dest/'timeouts.csv').write_bytes(common.csv_bytes(stalled))
        (dest/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    for name,table in rf.tables(rows,ARMS,lambda:cases(first),list(combinations(ARMS,2))):
        ix.write_or_check(dest/(name+'.csv'),common.csv_bytes(table),bool(folder))
        print(name,len(table),flush=True)
    for name,table in [('calibration',calibration(rows)),('summary',by_mode(rows)),
                       ('summary-paired',aggregate_effects(rows,first)),('estimates',diagnostic(rows)),
                       ('blue-minus-combined',blue_differences(rows)),('sensitivity',sensitivity(rows))]:
        ix.write_or_check(dest/(name+'.csv'),common.csv_bytes(list(table)),bool(folder))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('train','test','reduce','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=3)
    args = parser.parse_args()
    if args.action!='verify' and not args.raw:
        parser.error('Supply a scratch directory with --raw')
    if args.action=='train':
        audit()
        study.fit(args.raw.resolve(),jobs=args.jobs)
    else:
        if args.action=='test':
            run(args.raw.resolve(),args.jobs)
        if args.action=='verify':
            report()
        report(None if args.action=='verify' else args.raw,first=CURRENT)
