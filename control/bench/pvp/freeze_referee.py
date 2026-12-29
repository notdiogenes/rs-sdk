"""Fresh paired tests of the frozen hold policy, with all seven comparison panels."""
import argparse
import gzip
import json
from pathlib import Path

import freeze_study as study
from freeze_study import BASE, FIRST, br, bt, ix, ref, rf, common


def cases():
    return br.cases(FIRST)


def audit():
    br.audit()
    prior = [(s,n) for _,_,_,s,n in br.cases()]
    prior.extend((s,n) for phase in (0,1) for _,s,n in bt.design(phase))
    new = [(s,n) for _,_,_,s,n in cases()]
    train = [(s,n) for phase in (0,1) for _,s,n in study.design(phase)]
    if any(s<1970000000 or s+n>FIRST for s,n in train) or any(s<FIRST for s,n in new):
        raise ValueError('Unexpected seed range')
    ix.audit(prior+train+new)


def run(folder,jobs):
    audit()
    frozen = study.fit()
    for panel in br.PANELS:
        spec = [(c,s,n) for p,c,b,s,n in cases() if p==panel]
        path,games = bt.batch(folder,panel,spec,lambda *a:br.schedule(panel,*a,frozen),jobs)
        print('Finished',panel,len(games),path.name,flush=True)


TRACKED = ('prior','blue')


def annotate(raw):
    log = raw['sample']
    frames = log['frames']
    calls = log.get('freezeOrders',[])
    # Compare a live observation to the private timer only after action selection.
    attacks = {a['tick']:a['style'] for a in raw['rolls'] if a['side']==raw['side']}
    legal = [t for t in range(6,raw['ticks']) if frames[t-6][4]==1 and frames[t][4]==-5]
    missed = [t for t in legal if attacks.get(t)!='bind']
    cooling = [t for t in missed if frames[t][5]>0]
    def recent(t,style,n):
        return any(attacks.get(t-i)==style for i in range(1,n+1))
    own = [a for a in raw['rolls'] if a['side']==raw['side'] and a['style']=='strike']
    return dict(windows=len(legal),cooling=len(cooling),
                lateMelee=sum(recent(t,'melee',3) for t in cooling),
                lateStrike=sum(recent(t,'strike',4) for t in cooling),
                freezeOrders=len(calls),firstOrder=min(calls,default=-1),
                activeOrders=sum(frames[t][4]>0 for t in calls),
                orderedStarts=int(bool(calls)),holdMagic=sum(frames[a['tick']][4]>0 for a in own))


def reduce_panel(panel,file):
    return br.reduce_panel(panel,file,FIRST,annotate,TRACKED)


def summary(group):
    def total(k):
        return sum(r[k] for r in group)
    n = len(group)
    count = sum(r['holdTick']>0 for r in group)
    return dict(starts=n,firstHolds=count,swing=total('swing'),perStart=common.rate(total('swing'),n),
                perHold=common.rate(total('swing'),count),fullHolds=total('complete'),
                noReturnTwo=sum(r['complete'] and r['follow']>=2 and not r['incoming'] for r in group),
                orders=total('freezeOrders'),liveOrders=total('activeOrders'),used=total('orderedStarts'),
                magicRollsWhileHeld=total('holdMagic'),followHits=total('follow'),
                followDamage=total('outgoing'),incoming=total('incoming'),ate=total('ate'),spent=total('spent'),
                wins=total('win'),deaths=total('dead'),mutual=total('mutual'),timeouts=sum(r['result']=='timeout' for r in group),
                exits=sum(r['result']=='exit' and r['enemyExit'] for r in group))


def summaries(rows):
    for p in br.PANELS:
        for cell in (*study.CELLS,'escape','deathmatch'):
            for arm in br.ARMS:
                g = [r for r in rows if r['panel']==p and r['arm']==arm and r['cell'].startswith(cell)]
                if g:
                    yield dict(panel=p,cell=cell,arm=arm,**summary(g))


def validate(rows,models):
    br.validate(rows,models,FIRST,TRACKED)
    def key(r):
        return r['seed'],r['side'],r['rival']
    paired = {key(r):r for r in rows if r['arm']=='prior'}
    for row in rows:
        if row['windows']!=row['legal'] or row['cooling']>row['legal']-row['attempted']:
            raise ValueError('Inconsistent immunity window')
        if (not 0<=row['activeOrders']<=row['freezeOrders'] or
                row['orderedStarts']!=int(row['firstOrder']>=0) or
                row['orderedStarts']!=int(row['freezeOrders']>0)):
            raise ValueError('Inconsistent freeze orders')
        if row['arm']!='blue':
            if row['orderedStarts']:
                raise ValueError('Intervention leaked into control')
            continue
        base = paired[key(row)]
        if row['orderedStarts']:
            if not row['cell'].startswith('escape') or row['firstOrder']>=row['ticks']:
                raise ValueError('Intervention outside Escape')
        elif dict(row,arm='prior')!=base:
            raise ValueError(('Unexplained divergence',key(row)))
        for k in ('firstCast','firstStuck','holdTick','duration','prior'):
            if row[k]!=base[k]:
                raise ValueError(('Unmatched first hold',key(row),k))


def runners(rows):
    south = [r for r in rows if r['panel']=='south']
    for level in ('22','30','both'):
        for prayer in ('melee','magic','reactive','all'):
            for arm in br.ARMS:
                g = [r for r in south if r['arm']==arm and (level=='both' or r['cell'].endswith(level))
                     and (prayer=='all' or r['rival'].endswith('/'+prayer))]
                m = rf.metrics(g)
                yield dict(level=level,prayer=prayer,arm=arm,**summary(g),
                           **{k:sum(r[k] for r in g) for k in ('cooling','lateMelee','lateStrike')},
                           missedWindow=m['legal']-m['timely'],failedRoll=m['timely']-m['firstLegal'],
                           attemptPct=common.rate(m['timely'],m['legal'],100),
                           accuratePct=common.rate(m['firstLegal'],m['timely'],100),
                           **{k:m[k] for k in ('lost','southPct','thawGap','legal','timely','firstLegal',
                                                'refreezePct','next10Pct','netDps','netStock','underTicks')})


def without_timeouts(rows):
    def key(r):
        return r['seed'],r['side'],r['rival']
    stalls = {key(r) for r in rows if r['result']=='timeout'}
    primary = [r for r in rows if r['panel'] in ref.PANELS and key(r) not in stalls]
    return ref.by_mode(primary,br.ARMS)


def additional(rows):
    yield 'summary-no-timeouts',without_timeouts(rows)
    yield 'freeze',summaries(rows)
    yield 'runners',runners(rows)
    yield 'swing-paired',swing_effects(rows)


def swing_effects(rows):
    """Pair whole seeds within each level and block. Include zero-hold starts."""
    np = rf.np
    rng = np.random.default_rng(235)
    keys = ('swing','outgoing','incoming','ate','follow','win','dead','clean')
    data = {}
    for r in rows:
        if r['cell'].startswith('escape'):
            clean = int(r['result']=='exit' and r['enemyExit'])
            data.setdefault((r['panel'],r['cell'],r['arm']),[]).append(
                [r[k] for k in keys[:-1]]+[clean])
    samples = {}
    for p,c,b,_,n in cases():
        if b or not c.startswith('escape'):
            continue
        w = np.hstack([rng.multinomial(n,np.full(n,1/n),size=5000) for _ in range(2)])
        weights = np.vstack((np.ones(2*n),w))
        for arm in br.ARMS:
            x = np.array(data[p,c,arm],float)
            samples[p,c,arm] = weights @ x.reshape(2*n,-1,len(keys)).sum(axis=1)/len(x)
    for panel in (*br.PANELS,'original'):
        for level in ('22','30','both'):
            def group(arm):
                return np.mean([m for (p,c,a),m in samples.items() if a==arm and
                                (p==panel or (panel=='original' and p in ref.PANELS)) and
                                (level=='both' or c.endswith(level))],axis=0)
            for control in ('combined','prior','interceptor'):
                delta = group('blue')-group(control)
                lo,hi = np.quantile(delta[1:],[.025,.975],axis=0)
                for j,k in enumerate(keys):
                    yield dict(panel=panel,level=level,reference=control,metric=k,
                               delta=round(float(delta[0,j]),6),low=round(float(lo[j]),6),
                               high=round(float(hi[j]),6),draws=5000)


def report(folder=None,dest=BASE):
    audit()
    policies = study.fit(dest=dest)
    if folder:
        rows = []
        for j,p in enumerate(br.PANELS):
            part = reduce_panel(p,folder/f'{FIRST+100000*j}.gz')
            rows.extend(part)
            print(p,len(part),flush=True)
    else:
        rows = common.read(dest)
    validate(rows,policies)
    br.score(rows,dest,bool(folder),FIRST,additional)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('train','test','reduce','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=5)
    args = parser.parse_args()
    if args.action!='verify' and not args.raw:
        parser.error('Supply a scratch directory with --raw')
    if args.jobs<1:
        parser.error('Expected at least one worker')
    if args.action=='train':
        audit()
        study.fit(args.raw.resolve(),jobs=args.jobs)
    else:
        if args.action=='test':
            run(args.raw.resolve(),args.jobs)
        report(None if args.action=='verify' else args.raw)
