"""Train and evaluate the reactive loadout policy against frozen Reversal in local lockstep."""
import gzip
import json
from pathlib import Path

import session_referee as prior
from session_referee import bt, f, common, summary, MODES

BASE = f.BASE.parent/'efficiency'
PILOT = bt.blocks(2144000000, 1)
FIT = bt.blocks(2144100000, 10)
FAMILIES = sorted({family for family,_ in f.KITS.values()})
FLAGS = ['rapid','step','restore','finish','guard','press']
CANDIDATES = {
    'baseline':FAMILIES,
    'rapid':['hybrid','ranged'],
    'step':['melee','bare','standard','ancient'],
    'restore':['ancient'],
    'finish':[k for k in FAMILIES if k!='bare'],
    'guard':[k for k in FAMILIES if k!='bare'],
    'press':['standard','ancient','hybrid']
}


def plan(*flags):
    return {mode:{k:{name:True for name in flags if k in CANDIDATES[name]} for k in FAMILIES}
            for mode in MODES}


def schedule(c,s,n,arms,panel):
    games,nets = prior.schedule(c,s,n,dict.fromkeys(arms,'repeat'),
                                'finalGoondelf' if panel=='goondelf' else 'champion')
    if panel == 'fit':
        games = [g for g in games if f.KITS[g['rival']][0] in CANDIDATES[g['candidate']]]
    for g in games:
        session = g['mixed']['session']
        selected = arms[g['candidate']]
        if selected is None:
            session.pop('efficiency',None)  # Exercise the actual exported default.
        else:
            session['efficiency'] = selected[c[:-2]]
    return games,nets


def run(folder,panel,spec,arms,jobs):
    starts = []
    width = 1 if panel in ('combine','fit','test') else 2
    for block in [spec[i:i+width] for i in range(0,len(spec),width)]:
        data = bt.batch(folder/panel,panel,block,lambda *args:schedule(*args,arms,panel),jobs)
        starts.extend(f.records(*data,panel))
    print(panel,len(starts),sum(r['ticks'] for r in starts),flush=True)
    BASE.mkdir(exist_ok=True)
    (BASE/(panel+'.csv.gz')).write_bytes(gzip.compress(common.csv_bytes(starts),mtime=0))
    return starts


CONTROL = plan()
PILOT_ARMS = dict(baseline=CONTROL,combined=plan(*FLAGS))
FIT_ARMS = {name:plan(name) if name!='baseline' else CONTROL for name in CANDIDATES}

COMBINE = bt.blocks(2144200000, 8)
VALID = bt.blocks(2144300000, 10)
TEST = bt.blocks(2144400000, 32)
GENERATED = f.TABLE.with_name('efficiency-options.ts')


def score(rows):
    # Outgoing rate and total pressure both matter. Count remaining healing on
    # each side, with a bonus for securing a KO or surviving an Escape start.
    n = len(rows)
    margin = sum(r['stock'] - r['rivalStock'] for r in rows) / n
    result = sum(r['utility'] for r in rows) / n
    return summary(rows)['dps'] + margin/60 + result/8


def family_rows(rows,k,mode=None):
    return [r for r in rows if f.KITS[r['rival']][0]==k and
            (mode is None or r['cell'][:-2]==mode)]


def shortlist(rows):
    # Pool the two modes during screening so each option faces both levels
    # and both opponents' attack timings. Specialize only on later data.
    selected = plan()
    for k in FAMILIES:
        subset = family_rows(rows,k)
        base = [r for r in subset if r['arm']=='baseline']
        for a in FLAGS:
            sample = [r for r in subset if r['arm']==a]
            if sample and score(sample)>score(base)+.015:
                for mode in MODES:
                    selected[mode][k][a]=True
    return selected


def combinations():
    fitted = shortlist(common.read(BASE,'fit.csv.gz'))
    simple = plan('rapid','guard','step','restore')
    moving = plan('rapid','guard','step','restore')
    outside = plan('rapid','step','restore')
    for m in MODES:
        for k in ('ranged','hybrid','ancient','standard'):
            moving[m][k]['kite']=True
            outside[m][k]['kite']=True
    return dict(baseline=CONTROL,screen=fitted,simple=simple,moving=moving,outside=outside,
                direct=plan('rapid','guard','restore'))

def rank(rows,arms,validate=False):
    # Keep the opening decision fixed for an encounter. An emitted family
    # must clear both the stock objective and the damage check on new seeds.
    policy = plan()
    for mode in MODES:
        for k in FAMILIES:
            subset = family_rows(rows,k,mode if validate else None)
            data = {a:[r for r in subset if r['arm']==a] for a in arms}
            base = data['baseline']
            b = summary(base)
            best = score(base)+.015
            for a,records in data.items():
                if a=='baseline':
                    continue
                s = summary(records)
                if s['dps']<b['dps'] or s['dealt']<b['dealt']:
                    continue
                if validate and (s['deaths']>b['deaths'] or s['wins']<b['wins']):
                    continue
                value = score(records)
                if value>best:
                    policy[mode][k] = arms[a][mode][k]
                    best = value
    return policy


def validation():
    fitted = rank(common.read(BASE,'combine.csv.gz'),combinations())
    return dict(baseline=CONTROL,selected=fitted)


def validated():
    return rank(common.read(BASE,'validation.csv.gz'),validation(),True)


def export(policy):
    return ('// Generated by control/bench/pvp/efficiency_referee.py.\nexport default '+
            json.dumps(policy,indent=4,sort_keys=True)+' as const;\n')


def freeze():
    policy = validated()
    (BASE/'policy.json').write_text(json.dumps(policy,indent=2,sort_keys=True)+'\n')
    GENERATED.write_text(export(policy))
    print('Validated',policy,flush=True)


GATE = bt.blocks(2144500000, 16)
PARITY = dict(baseline=CONTROL,updated=None)


def controls():
    frozen = validated()
    def subset(guard):
        return {m:{k:{a:v for a,v in flags.items() if (a=='guard')==guard}
                   for k,flags in families.items()} for m,families in frozen.items()}
    return dict(baseline=CONTROL,offense=subset(False),guard=subset(True),updated=None)


def designs():
    yield 'pilot',PILOT,PILOT_ARMS
    yield 'fit',FIT,FIT_ARMS
    yield 'combine',COMBINE,combinations()
    yield 'validation',VALID,validation()
    yield 'goondelf',GATE,PARITY
    yield 'test',TEST,controls()


def matching_goondelf(rows):
    def outcomes(arm):
        return [{k:v for k,v in r.items() if k!='arm'} for r in rows if r['arm']==arm]
    if outcomes('baseline')!=outcomes('updated'):
        raise ValueError('Goondelf loadout regression')


def verify():
    import full_report
    full_report.verify([prior.TRACE,prior.DUELS,prior.REPLAY,*(s for _,s,_ in prior.designs()),
                        PILOT,FIT,COMBINE,VALID,GATE,TEST])
    frozen=validated()
    if frozen!=json.loads((BASE/'policy.json').read_text()) or GENERATED.read_text()!=export(frozen):
        raise ValueError('Changed held-out policy')
    matching_goondelf(common.read(BASE,'goondelf.csv.gz'))
    for panel,spec,arms in designs():
        rows = iter(common.read(BASE,panel+'.csv.gz'))
        for c,s,n in spec:
            games,_ = schedule(c,s,n,arms,panel)
            for g in games:
                r = next(rows)
                actual = tuple(r[k] for k in ('panel','cell','seed','side','arm','rival'))
                if (g['safety']!=50 or 'attacker' in g['mixed'] or
                        actual!=(panel,c,g['seed'],g['side'],g['candidate'],g['rival'])):
                    raise ValueError(('Unexpected fight',actual))
                if (r['skull'] or r['targetErrors'] or r['stopped'] or
                        0<=r['firstRoll']<=r['firstIncoming'] or
                        0<=r['firstOffense']<r['contact'] or
                        r['contact']<0 and r['firstOffense']>=0 or
                        r['rescue'] and (c.startswith('deathmatch') or r['firstOffense']>=0) or
                        r['result'] not in ('ko','draw','exit') or
                        r['attacks']!=sum(r[k] for k in ('melee','ranged','magic')) or
                        r['orders']!=sum(r[k] for k in ('attack','cast','pray','equip','walk','rapid','eat','charge','special')) or
                        r['utility']!=5*r['win']+4*int(c.startswith('escape') and not r['dead'])):
                    raise ValueError(('Invalid ledger',r))
                if r['rapid'] and (r['rival'] not in ('bow','switch') or r['arm']=='baseline'):
                    raise ValueError(('Unexpected Rapid command',actual))
        if next(rows,None) is not None:
            raise ValueError('Extra records')

def estimates(rows,left,right):
    # Draw whole seeds separately for each level, moving both seats and all
    # loadouts together. Use pooled combat seconds for rates on every draw.
    from collections import defaultdict
    import numpy as np
    fields = ['win','dead','dealt','taken','ticks','stock','rivalStock','meals','prayer',
              'uptime','accurate','attacks','protected','incoming','intoPrayer']
    cluster = defaultdict(dict)
    for r in rows:
        if r['arm'] in (left,right):
            pair = cluster[r['cell']].setdefault(r['seed'], np.zeros((2,len(fields)+1)))
            pair[int(r['arm']==right)] += [r[k] for k in fields]+[1]
    values = np.array([list(seeds.values()) for seeds in cluster.values()])
    if not (values[:,:,0,-1]==values[:,:,1,-1]).all():
        raise ValueError('Unpaired comparison')
    def metrics(x):
        win,dead,dealt,taken,ticks,stock,rival,meals,prayer,up,accurate,attacks,protected,incoming,guarded,n = x.T
        return dict(winPP=100*win/n,survivalPP=100*(1-dead/n),dps=dealt/(.4*ticks),
                    incomingDps=taken/(.4*ticks),netDps=(dealt-taken)/(.4*ticks),
                    dealt=dealt/n,taken=taken/n,stockMargin=(stock-rival)/n,meals=meals/n,
                    prayer=prayer/n,uptimePP=100*up/ticks,attacks=attacks/n,rollsPerSecond=attacks/(.4*ticks),
                    protectedPP=100*protected/np.maximum(1,incoming),
                    intoPrayerPP=100*guarded/np.maximum(1,attacks),
                    accuracyPP=100*accurate/np.maximum(1,attacks))
    rng = np.random.default_rng(235)
    n = values.shape[1]
    draws = sum(rng.multinomial(n,[1/n]*n,5000) @ block.reshape(n,-1) for block in values)
    data = np.vstack([values.sum(axis=(0,1)).reshape(1,-1),draws]).reshape(-1,2,len(fields)+1)
    a,b = (metrics(data[:,j,:]) for j in (0,1))
    for key in a:
        delta = a[key]-b[key]
        lo,hi = np.quantile(delta[1:],[.025,.975])
        yield dict(actor=left,versus=right,pairs=int(data[0,0,-1]),metric=key,
                   delta=round(float(delta[0]),5),low95=round(float(lo),5),high95=round(float(hi),5))


def report(write=False):
    scores,paired = [],[]
    policy = validated()
    for panel,_,arms in designs():
        starts = common.read(BASE,panel+'.csv.gz')
        holdout = panel in ('goondelf','test')
        for mode in MODES:
            group = [r for r in starts if r['cell'][:-2]==mode]
            for level in (['all','22','30'] if holdout else ['all']):
                sample = [r for r in group if level=='all' or r['cell'][-2:]==level]
                kits = sorted({r['rival'] for r in sample})
                if panel=='test':
                    kits.insert(0,'changed')
                if panel!='fit':
                    kits.insert(0,'all')
                for kit in kits:
                    if kit=='changed':
                        rows = [r for r in sample if policy[mode][f.KITS[r['rival']][0]]]
                    else:
                        rows = [r for r in sample if kit=='all' or r['rival']==kit]
                    key = dict(panel=panel,mode=mode,level=level,kit=kit)
                    for a in arms:
                        data = [r for r in rows if r['arm']==a]
                        if not data:
                            continue
                        tick = sum(r['ticks'] for r in data)
                        scores.append(dict(**key,arm=a,**summary(data),
                            **{k:sum(r[k] for r in data) for k in
                               ('rapid','rapidTicks','rescue','delayed','stopped','charge')},
                            rollsPerSecond=round(sum(r['attacks'] for r in data)/(.4*tick),5),
                            stockMargin=round(sum(r['stock']-r['rivalStock'] for r in data)/len(data),4)))
                    if not holdout or (panel=='goondelf' and kit!='all'):
                        continue
                    contrasts=[('updated','baseline')]
                    if panel=='test' and kit=='all':
                        contrasts.extend([('offense','baseline'),('guard','baseline'),
                                          ('updated','guard'),('updated','offense')])
                    for left,right in contrasts:
                        paired.extend(dict(**key,**d) for d in estimates(rows,left,right))
    for name,rows in [('metrics',scores),('paired',paired)]:
        path = BASE/(name+'.csv')
        data = common.csv_bytes(rows)
        if write:
            path.write_bytes(data)
        elif path.read_bytes()!=data:
            raise ValueError('Stale '+name)
    print('Verified',len(scores),'scorecards and',len(paired),'paired comparisons')


def replay(folder,jobs):
    folder.mkdir(parents=True,exist_ok=False)
    run(folder,'pilot',PILOT,PILOT_ARMS,1)
    run(folder,'fit',FIT,FIT_ARMS,jobs)
    run(folder,'combine',COMBINE,combinations(),jobs)
    run(folder,'validation',VALID,validation(),jobs)
    freeze()
    matching_goondelf(run(folder,'goondelf',GATE,PARITY,jobs))
    run(folder,'test',TEST,controls(),jobs)


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--replay',type=Path,help='New raw run folder for a local engine replay')
    parser.add_argument('--jobs',type=int,choices=[1,2,3],default=3)
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    if args.replay:
        replay(args.replay,args.jobs)
    verify()
    report(args.write)
