"""Reproduce the held-out tables from compact per-start Referee records."""
from collections import defaultdict
import csv
import json
import numpy as np

import combat_model
import full_referee as f
from full_referee import BASE, common


def percentage(n,d):
    return round(n*100/d,3) if d else ''


def summary(rows):
    n = len(rows)
    total = lambda key:sum(r[key] for r in rows)
    mean = lambda key:round(total(key)/n,3)
    pct = lambda key:percentage(total(key),n)
    ticks = total('ticks')
    first = [r['firstOffense']-r['contact'] for r in rows if r['firstOffense']>=0]
    hits = total('attacks')
    return dict(starts=n,wins=total('win'),deaths=total('dead'),mutual=total('mutual'),
                **{s:sum(r['result']==s for r in rows) for s in ('draw','exit','timeout')},
                winPct=pct('win'),survivalPct=percentage(n-total('dead'),n),score=round(total('utility')/(5*n),4),
                meanTicks=mean('ticks'),dps=round(total('dealt')/(.4*ticks),4),
                incomingDps=round(total('taken')/(.4*ticks),4),
                netDps=round((total('dealt')-total('taken'))/(.4*ticks),4),
                **{k:mean(k) for k in ('dealt','taken','endHP','rivalHP','stock','rivalStock','meals','rivalMeals',
                                        'prayer','endPrayer','energy','attacks','incoming','hits','incomingHits')},
                strandedPct=pct('stranded'),uptimePct=percentage(total('uptime'),ticks),
                protectedPct=percentage(total('protected'),total('incoming')),
                accuratePct=percentage(total('accurate'),hits),intoPrayerPct=percentage(total('intoPrayer'),hits),
                damagePerRoll=round(total('dealt')/hits,3) if hits else '',
                **{k:total(k) for k in ('melee','ranged','magic','specialRolls','freeze','weapons','armour',
                                         'orders','attack','cast','pray','eat','equip','walk','special',
                                         'skull','targetErrors','beforeHit')},
                noContact=sum(r['contact']<0 for r in rows),idle=sum(r['orders']==0 for r in rows),
                offensiveStarts=len(first),firstOffenseDelay=round(sum(first)/len(first),3) if first else '',
                earlyOrder=sum(0<=r['firstOffense']<r['contact'] for r in rows),
                opened=sum(0<=r['firstRoll']<=r['firstIncoming'] for r in rows))


def differences(rows,actor='learned',baseline='reversal',reference='support'):
    # Paired seed bootstrap, stratified by starting level. Both seats and all
    # kits for a seed move together on every bootstrap draw.
    groups = defaultdict(dict)
    for r in rows:
        groups[r['cell'],r['seed'],r['side'],r['rival']][r['arm']] = r
    rng = np.random.default_rng(235)
    for other in (reference,baseline):
        diff = defaultdict(lambda:defaultdict(list))
        for (cell,seed,*_),pair in groups.items():
            ours,base = pair[actor],pair[other]
            diff[cell][seed].append([100*(ours['win']-base['win']),100*(base['dead']-ours['dead']),
                                     (ours['utility']-base['utility'])/5,
                                     ours['dealt'],ours['taken'],ours['ticks'],base['dealt'],base['taken'],base['ticks']])
        a = np.array([list(v.values()) for v in diff.values()]).mean(axis=2)
        n = a.shape[1]
        sampled = np.stack([v[rng.integers(0,n,(5000,n))].mean(axis=1) for v in a]).mean(axis=0)
        def deltas(x):
            win,survive,score,d,t,u,e,f,v = x.T
            return np.array([win,survive,score,(d/u-e/v)/.4,(t/u-f/v)/.4]).T
        point = deltas(a.mean(axis=(0,1)))
        low,high = np.quantile(deltas(sampled),[.025,.975],axis=0)
        for k,label in enumerate(('winPP','survivalPP','score','dps','incomingDps')):
            yield dict(versus=other,pairs=len(groups),metric=label,delta=round(point[k],5),
                       low95=round(low[k],5),high95=round(high[k],5))


def verify(extra=()):
    import breakout_referee as last
    study = f.prior
    last.previous.audit([*last.PILOTS, *(spec for _,spec,*_ in last.panels()),
                         f.bt.blocks(2130000000,2), study.FIT,study.VALID,study.TURN,
                         study.DIRECT,study.FIELD,study.RUN,f.PARITY,f.PILOT,f.FIT,f.VALID,*f.PANELS.values(),f.REACTIVE,f.BLITZ,f.DELAY,*extra])
    if (combat_model.TARGET.read_text()!=combat_model.build() or
            combat_model.TARGET.with_name('combat-items.ts').read_text()!=combat_model.catalog()):
        raise ValueError('Stale Arena or combat definition export')
    check_parity()
    fitted = f.learn(common.read(BASE,'fit.csv.gz'))
    policy = f.learn(common.read(BASE,'validation.csv.gz'),fitted)
    if policy!=json.loads((BASE/'policy.json').read_text()) or f.TABLE.read_text()!=f.export(policy):
        raise ValueError('Selection changed')
    stages = {'fit':(f.FIT,{n:f.constant(n) for n in f.OPTIONS}),
              'validation':(f.VALID,dict(reversal=f.constant('reversal'),fitted=fitted))}
    for name,spec in f.PANELS.items():
        stages[name] = (spec,f.test_arms())
    stages['delay'] = (f.DELAY,f.delay_arms())
    stages['blitz'] = (f.BLITZ,f.blitz_arms())
    stages['reactive'] = (f.REACTIVE,f.react_arms())
    for name,(spec,arms) in stages.items():
        starts = iter(common.read(BASE,name+'.csv.gz'))
        for cell,seed,n in spec:
            games,_ = f.schedule(cell,seed,n,arms,{'cross':'cross','champion':True,'reactive':'reactive','blitz':'blitz','delay':'delay'}.get(name,False))
            for g in games:
                r=next(starts)
                if (g['safety']!=50 or (r['panel'],r['cell'],r['arm'],r['rival'],r['seed'],r['side'])!=
                        (name,cell,g['candidate'],g['rival'],g['seed'],g['side']) or
                        r['utility']!=5*r['win']+4*int(cell.startswith('escape') and not r['dead']) or
                        r['melee']+r['magic']+r['ranged']!=r['attacks'] or r['uptime']>r['ticks'] or
                        r['skull'] or r['targetErrors'] or 0<=r['firstOffense']<r['contact'] or
                        0<=r['firstRoll']<=r['firstIncoming']):
                    raise ValueError(('Invalid fight',name,r))
        if next(starts,None) is not None:
            raise ValueError('Extra starts in '+name)


def check_parity():
    with (BASE/'parity.csv').open() as src:
        rows = csv.DictReader(src)
        for cell,seed,n in f.PARITY:
            games,_ = f.parity_games(cell,seed,n)
            for g in games:
                r = next(rows)
                if (g['safety']!=50 or g['gear'][0]!=g['gear'][1] or not g['gear'][0]['goondelf'] or
                        (r['cell'],int(r['seed']),int(r['side']),r['rival'])!=(cell,g['seed'],g['side'],g['rival']) or
                        int(r['ticks'])!=int(r['primary'])+int(r['idle']) or
                        int(r['primary'])+int(r['extras'])!=sum(int(r[k]) for k in
                            ['attack','cast','equip','pray','walk','eat','special','charge'])):
                    raise ValueError('Incomplete parity check')
        if next(rows,None) is not None:
            raise ValueError('Unexpected parity starts')


def report(write=False):
    scores,changes = [],[]
    for name in [*f.PANELS,'reactive','blitz','delay']:
        diagnostic = name not in f.PANELS
        arms = dict(blitz=f.blitz_arms,reactive=f.react_arms,delay=f.delay_arms).get(name,f.test_arms)()
        data = common.read(BASE,name+'.csv.gz')
        for mode in f.prior.MODES:
            subset = [r for r in data if r['cell'][:-2]==mode]
            for level in ['all','22','30']:
                group = [r for r in subset if level=='all' or r['cell'][-2:]==level]
                key = dict(panel=name,mode=mode,level=level)
                comparison = dict(delay=('paired','learned','support'),reactive=('arena','single','support'),blitz=('blitz','single','arena'))
                actor,baseline,reference = comparison.get(name,('learned','reversal','support'))
                for result in differences(group,actor,baseline,reference):
                    changes.append(dict(**key,actor=actor,**result))
                for kit in (['all'] if diagnostic else ['all',*f.KITS]):
                    for arm in arms:
                        rows = [r for r in group if (kit=='all' or kit==r['rival']) and r['arm']==arm]
                        scores.append(dict(**key,kit=kit,arm=arm,**summary(rows)))
    for name,rows in [('metrics',scores),('paired',changes)]:
        path = BASE/(name+'.csv')
        content = common.csv_bytes(rows)
        if write:
            path.write_bytes(content)
        elif path.read_bytes()!=content:
            raise ValueError('Stale '+name)
    print('Verified',len(scores),'scorecards and',len(changes),'contrasts')


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true')
    verify()
    report(parser.parse_args().write)
