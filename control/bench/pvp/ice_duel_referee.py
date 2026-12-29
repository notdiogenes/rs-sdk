"""Frozen policy cross-play, component checks and independent pursuit probes."""
import argparse
import gzip
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

import ice_duel as duel
from ice_duel import BASE, bt, common, ix, MODES


def ledger(r,side,policy):
    f = r['sample']['frames']
    ours = side==r['side']
    # Rival columns are last even when the measured side uses standard magic.
    timer,slot = (4,23) if ours else (-4,len(f[0])-3)
    spell = policy['pressure']['ice']['spell']
    cost = (4,2,6) if spell=='barrage' else (2,2,3)
    attacks = [h for h in r['rolls'] if h['side']==side]
    magic = [a for a in attacks if a['style']!='melee']
    accurate = {a['tick'] for a in magic if a['accurate']}
    holds = [t for t in range(1,len(f)) if f[t][timer]>0 and f[t-1][timer]<=0]
    start = [800,400,1200]
    if (any(a['style']!=spell or a['max']!=(30 if spell=='barrage' else 26) for a in magic)
        or f[0][slot:slot+3]!=start
        or f[-1][slot:slot+3]!=[v-len(magic)*k for v,k in zip(start,cost)]
        or any(t-1-side not in accurate or f[t][timer]!=(31 if spell=='barrage' else 23) for t in holds)):
        raise ValueError(('Unexpected ice roll, rune cost or hold',side,r['seed']))
    return dict(casts=len(magic),accurate=len(accurate),holds=len(holds),
                held=sum(a[timer]>0 for a in f),protected=sum(a['protected'] for a in magic),
                melee=len(attacks)-len(magic),landed=sum(a.get('damage',0)>0 for a in attacks),
                sheltered=sum(a['protected'] for a in attacks if a['style']=='melee'),
                damage=sum(v for _,v in r['landed'][side]))


def measure(path,fixtures):
    rows=list(duel.observations(path,fixtures))
    with gzip.open(path) as src:
        for row,r,g in zip(rows,map(json.loads,src),fixtures,strict=True):
            i = r['side']
            f = r['sample']['frames']
            study=g['encounter']
            row.update(ledger(r,i,study['successor']))
            other=study.get('rivalPolicy',{})
            if other.get('pressure',{}).get('ice'):
                rival=ledger(r,1-i,other)
                row.update({'opp'+k.title():v for k,v in rival.items()})
            row.update(enemyExit=int(r['outcome']=='exit' and f[-1][3]<3520),taken=sum(v for _,v in r['landed'][1-i]),meals=2-f[-1][17],
                       enemyMeals=2-f[-1][19],overlap=sum(a[:2]==a[2:4] for a in f))
    return rows


def fixture_groups():
    yield 'duel',bt.blocks(2011000000,48)
    yield 'combined',bt.blocks(2011100000,32)
    yield 'south',bt.blocks(2011200000,12,('escape30','escape22'))


def lineup(m,history):
    p = dict(history[m],combined=bt.COMBINED)
    p.update({k:duel.options(m)[k] for k in ('flood','trade','read')})
    p.update(early=duel.timing(m,0,1),bait=duel.timing(m,3),fast=duel.timing(m,3,1))
    return p


def pairs(panel):
    if panel=='combined':
        return [(k,'combined') for k in ('original','red4','blue4')]
    if panel=='south':
        return [(k,runner+'/'+prayer) for k in ('original','red4','blue4')
                for runner in ('immediate','short','reactive') for prayer in ('magic','melee','reactive')]
    return ([(k,'original') for k in ('original','blitz','flood','trade','read','early','bait','fast',
                                           'red3','blue3','red4','blue4')]
            + [('blue3','red3'),('red4','blue3'),('blue4','red4'),('blue4','blitz')])


def canonical(panel,m,history):
    # Several rounds can select the same code. Simulate each ordered
    # policy pair once and name its identical aliases in the report.
    pool=lineup(m,history)
    seen={}
    for a,b in pairs(panel):
        key=json.dumps([pool[a],pool[b] if panel!='south' else b],sort_keys=True)
        yield (a,b),seen.setdefault(key,(a,b))


def schedule(panel,c,s,n,history):
    m=c[:-2]
    pool=lineup(m,history)
    matches,nets=[],{}
    if panel=='south':
        models={a:pool[a] for (a,b),source in canonical(panel,m,history) if (a,b)==source}
        matches,nets=ix.schedule(panel,c,s,n,models)
        for g in matches:
            g['encounter']['recordResources']=True
    else:
        for (a,b),source in canonical(panel,m,history):
            if (a,b)!=source:
                continue
            group,net=duel.games(c,s,n,{m:{a:pool[a]}},{m:{b:pool[b]}})
            matches.extend(group)
            nets.update(net)
    return matches,nets


def verify(panel,rows,history,design):
    expected=(g for spec in design for g in schedule(panel,*spec,history)[0])
    for r,g in zip(rows,expected,strict=True):
        i=g['side']
        gear=g['gear'][0]
        cell=('deathmatch' if gear['deathmatch'] else 'escape')+str(gear['studyLevel'])
        if (r['cell']!=cell or (r['seed'],r['side'],r['arm'],r['rival'])!=(g['seed'],i,g['candidate'],g['rival'])
            or g['safety']!=50 or r['ticks']<=0 or r['win']+r['dead']!=int(r['result']=='ko')
            or r['holds']>r['accurate'] or r['accurate']>r['casts']
            or (panel=='duel' and (r['oppDamage']!=r['taken'] or r['oppHolds']>r['oppAccurate']))):
            raise ValueError('Bad Referee schedule or ledger')


def run(folder,jobs):
    history=duel.fit(extra=[(s,n) for _,spec in fixture_groups() for _,s,n in spec])
    for panel,design in fixture_groups():
        dest=BASE/(panel+'.csv.gz')
        path,fixtures=bt.batch(folder,panel,design,lambda *a:schedule(panel,*a,history),jobs)
        rows=measure(path,fixtures)
        verify(panel,rows,history,design)
        print(panel,len(rows),sum(r['ticks'] for r in rows),flush=True)
        dest.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))


def interval(rows,value):
    # One seed carries both starting sides and all runner profiles.
    cells=defaultdict(lambda:defaultdict(list))
    for r in rows:
        cells[r['cell']][r['seed']].append(value(r))
    rng=np.random.default_rng(235)
    draws=[]
    for c,groups in sorted(cells.items()):
        values=np.array([np.mean(g) for s,g in sorted(groups.items())])
        draws.append(rng.choice(values,(5000,len(values))).mean(axis=1))
    return [round(float(x),4) for x in np.quantile(np.mean(draws,axis=0),[.025,.975])]


def score(rows):
    n=len(rows)
    def total(k):
        return sum(r[k] for r in rows)
    def avg(k):
        return round(total(k)/n,4)
    def pct(a,b):
        return round(100*total(a)/total(b),4) if total(b) else None
    seconds=total('ticks')*.4
    low,high=interval(rows,lambda r:100*r['win'])
    return dict(starts=n,seeds=len({r['seed'] for r in rows}),wins=total('win'),deaths=total('dead'),
                exits=total('enemyExit'),draws=sum(r['result']=='draw' for r in rows),
                timeouts=sum(r['result']=='timeout' for r in rows),winPct=round(100*total('win')/n,4),
                low=low,high=high,survivalPct=round(100*(n-total('dead'))/n,4),
                score=round(total('utility')/(5*n),4),dps=round(total('damage')/seconds,4),
                incomingDps=round(total('taken')/seconds,4),netDps=round((total('damage')-total('taken'))/seconds,4),
                netReserve=avg('stock'),ticks=avg('ticks'),meals=avg('meals'),enemyMeals=avg('enemyMeals'),
                magicAttempts=total('casts'),accurate=total('accurate'),holds=total('holds'),
                heldTicks=avg('held'),overlap=avg('overlap'),hits=avg('landed'),melee=total('melee'),
                magicProtectedPct=pct('protected','casts'),meleeProtectedPct=pct('sheltered','melee'),
                rivalMagicProtectedPct=pct('oppProtected','oppCasts') if 'oppCasts' in rows[0] else None,
                rivalMeleeProtectedPct=pct('oppSheltered','oppMelee') if 'oppCasts' in rows[0] else None,
                seat0wins=sum(r['win'] for r in rows if not r['side']),
                seat1wins=sum(r['win'] for r in rows if r['side']))


def groups(panel,rows,history):
    for m in MODES:
        if panel=='south' and m=='deathmatch':
            continue
        lookup=dict(canonical(panel,m,history))
        for a,b in pairs(panel):
            if panel=='south' and b!='immediate/magic':
                continue
            src,opp=lookup[a,b]
            g=[r for r in rows if r['cell'].startswith(m) and r['arm']==src
               and (panel=='south' or r['rival']==opp)]
            yield m,a,'runners' if panel=='south' else b,src,'runners' if panel=='south' else opp,g


def compare(g,control):
    def key(r):
        return r['cell'],r['seed'],r['side'],r['rival']
    original={key(r):r for r in control}
    def delta(r):
        return 100*(r['win']-original[key(r)]['win'])
    if len(g)!=len(original) or set(map(key,g))!=set(original):
        raise ValueError('Unmatched control')
    lo,hi=interval(g,delta)
    return dict(winPP=round(sum(map(delta,g))/len(g),4),low=lo,high=hi,
                gained=sum(delta(r)>0 for r in g),lost=sum(delta(r)<0 for r in g))


def report(write=False,history=None):
    if history is None:
        history=duel.fit(extra=[(s,n) for _,spec in fixture_groups() for _,s,n in spec])
    scores,comparisons=[],[]
    for panel,spec in fixture_groups():
        rows=common.read(BASE,panel+'.csv.gz')
        verify(panel,rows,history,spec)
        print(panel,len(rows),len({r['seed'] for r in rows}),'seeds',sum(r['ticks'] for r in rows),'ticks',
              sum(r['result']=='timeout' for r in rows),'timeouts')
        for m,a,b,src,opp,g in groups(panel,rows,history):
            for c in (m,m+'22',m+'30'):
                group=[r for r in g if r['cell'].startswith(c)]
                label=dict(panel=panel,cell=c,arm=a,rival=b,source=src,opponent=opp)
                scores.append(dict(**label,**score(group)))
                if a!='original' and b in ('original','combined','runners'):
                    control=[r for r in rows if r['cell'].startswith(c) and r['arm']=='original']
                    comparisons.append(dict(**label,**compare(group,control)))
    for name,table in [('scores',scores),('paired',comparisons)]:
        ix.write_or_check(BASE/(name+'.csv'),common.csv_bytes(table),write)
    return scores


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('train','test','report','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=5)
    args=parser.parse_args()
    if args.action in ('train','test'):
        if not args.raw or args.jobs<1:
            parser.error('Supply a scratch directory and a positive worker count')
        if args.action=='train':
            duel.fit(args.raw.resolve(),args.jobs)
        else:
            run(args.raw.resolve(),args.jobs)
            report(True)
    else:
        report(args.action=='report')
