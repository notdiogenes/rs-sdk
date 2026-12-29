"""Train selective overrides of Combined. No referee seeds enter selection."""
import csv
import gzip
import json

import team_referee as ref
from team_study import BASE as PREVIOUS, FIXED, COMBINED, CELLS, common, rf, ix
from team_study import batch, blocks, REDS, games_for

BASE = PREVIOUS.parent/'blue-retrained'
OLD = json.loads((PREVIOUS/'policies.json').read_text())


def failures():
    with (PREVIOUS/'current/timeouts.csv').open() as src:
        return list(csv.DictReader(src))


def replay(folder,name,transform):
    def schedule(cell,unused,n):
        games = []
        for f in failures():
            seed = int(f['seed'])
            if seed//1000%10 != CELLS.index(cell):
                continue
            models = {f['arm']:transform(OLD['escape'][f['arm']])}
            chunk,nets = ref.schedule(f['panel'],cell,seed,1,models_by_mode(models))
            g = next(g for g in chunk if g['rival']==f['rival'] and g['side']==int(f['side']))
            g['encounter']['recoveryProbe'] = True
            games.append(g)
        # These rows mix legacy controllers. Their network is the same v8 base.
        return games,{k:nets['released'] for k in (*ref.ARMS,'released')}
    return batch(folder/name,name,blocks(1910100002,1,('escape30','escape22')),schedule,2)[0]


def models_by_mode(models):
    return {'escape':models,'deathmatch':models}


def repaired(policy):
    return dict(policy,pressure=dict(policy['pressure'],recover=True))


def policy(contact=5, still=4, under=4, guard=5, reversal=0, deficit=12, respond=5):
    weights = dict(contact=contact,still=still,under=under,guard=guard,reversal=reversal,
                   deficit=deficit,respond=respond,selective=True,behind=0,ahead=0)
    return dict(COMBINED,pressure=dict(COMBINED['pressure'],blue=weights,recover=True))


# 'anchor' has Combined's timing, corrected tracking and blocked-cast recovery.
OPTIONS = dict(anchor=policy(), early=policy(3,2,5,4,2,10,6), patient=policy(6,4,4,7,4,15,8),
               pivot=policy(4,3,5,5,3,12,5), fast=policy(2,2,4,3,1,18,7),
               trade=policy(7,5,7,6,5,8,6))
MODES = ('escape','deathmatch')
POOL = ('frontier','redDM','rush','reaper')


def design(phase):
    return blocks(1950000000 + phase*100000, (4,8)[phase])


def training_games(cell,first,n,options):
    # All six arms see the same seeds, both seats, level, kit and profiles.
    rivals = {name:REDS[name] for name in ('whip','delayed','double')}
    rivals.update(control=dict(rivalPolicy=COMBINED), v10=dict(rivalPolicy=rf.V10),
                  back=dict(panel='south',turnAt=15))
    games,nets = games_for(cell,first,n,options,rivals)
    if cell.startswith('escape'):
        for g in list(games):
            if g['rival']!='back':
                continue
            for runner,prayer in [('short','reactive'),('immediate','melee')]:
                study = dict(g['encounter'])
                study.pop('turnAt')
                games.append(dict(g,encounter=study, rival=runner,
                                  breakaway=dict(strategy='frontier',runner=runner,prayer=prayer)))
    field,net = ix.go.schedule('field',cell,first,n,options,POOL)
    if any(nets[k]!=net[k] for k in net.keys() & nets.keys()):
        raise ValueError('Inconsistent base policies')
    for g in field:
        g['encounter']['recordResources'] = True
    return games+field,dict(nets,**net)


def train_batch(folder,phase,options,jobs):
    return batch(folder,'train'+str(phase),design(phase),
                 lambda c,s,n:training_games(c,s,n,options[c[:-2]]),jobs)


def check(rows,phase,options):
    from itertools import product
    field = ['whip','delayed','double','control','v10','back']
    it = iter(rows)
    for c,s,n in design(phase):
        mode = c[:-2]
        groups = [field]+([['short','immediate']] if mode=='escape' else [])+[POOL]
        for rivals in groups:
            for seed,arm in product(range(s,s+n),options[mode]):
                order = product(rivals,(0,1)) if rivals==POOL else ((r,i) for i,r in product((0,1),rivals))
                for rival,side in order:
                    r = next(it,None)
                    if not r or (c,seed,arm,side,rival)!=(r['cell'],r['seed'],r['arm'],r['side'],r['rival']):
                        raise ValueError(('Unpaired training',c,seed,arm,side,rival,r))
                    if (r['win']+r['dead']!=int(r['result']=='ko') or
                        r['utility']!=5*r['win']+4*int(mode=='escape' and not r['dead'])):
                        raise ValueError('Invalid training score')
    if next(it,None) is not None:
        raise ValueError('Extra rows')


def qualifies(candidate,base):
    return (candidate['objective']>base['objective'] and candidate['points']>=base['points'] and
            candidate['deaths']<=base['deaths'] and candidate['timeouts']<=base['timeouts'])


def fit(raw=None, dest=BASE, jobs=5):
    options = dict.fromkeys(MODES,OPTIONS)
    board,chosen = [],{}
    if raw:
        dest.mkdir(parents=True,exist_ok=True)
    for phase in (0,1):
        rows = ref.study.receipt(dest,'validate' if phase else 'fit',raw,
                                 lambda:train_batch(raw,phase,options,jobs))
        check(rows,phase,options)
        next_round = {}
        for m in MODES:
            ranked = ref.study.rank(rows,m,options[m])
            for d in ranked:
                g = [r for r in rows if r['arm']==d['arm'] and r['cell'].startswith(m)]
                d.update(phase=phase,deaths=sum(r['dead'] for r in g),
                         timeouts=sum(r['result']=='timeout' for r in g))
            base = next(r for r in ranked if r['arm']=='anchor')
            if phase==0:
                finalists = ['anchor']+[r['arm'] for r in ranked if r['arm']!='anchor'][:2]
                next_round[m]={k:OPTIONS[k] for k in finalists}
            else:
                key = next((d['arm'] for d in ranked if qualifies(d,base)),'anchor')
                chosen[m]=key
                finalists = [key]
            for d in ranked:
                board.append(dict(d,selected=int(d['arm'] in finalists)))
            print(phase,m,len(rows),finalists,flush=True)
        options = next_round
    models = {m:dict(FIXED,prior=OLD[m]['blue'],blue=OPTIONS[chosen[m]]) for m in MODES}
    ix.write_or_check(dest/'selection.csv',common.csv_bytes(board),bool(raw))
    for fn,obj in [('policies',models),('options',OPTIONS)]:
        ix.write_or_check(dest/(fn+'.json'),(json.dumps(obj,indent=2)+'\n').encode(),bool(raw))
    return models


def diagnose(folder, dest=BASE):
    frozen = json.loads((dest/'policies.json').read_text())['escape']['blue']
    sets = []
    for name,transform in [('before',lambda p:p),('repair',repaired),('frozen',lambda p:frozen)]:
        with gzip.open(replay(folder,name,transform)) as src:
            sets.append(list(map(json.loads,src)))
    rows = []
    for source,a,b,c in zip(failures(),*sets,strict=True):
        for r in (a,b,c):
            if any(str(r[k])!=source[k] for k in ('arm','seed','side','rival')):
                raise ValueError('Stall replay mismatch')
        tail = a['sample']['frames'][-21:-1]
        last = max(h['tick'] for h in a['rolls'])
        repairs = b['sample']['repairs']
        t = repairs[0]
        # Inactive freeze timers count backwards from the process clock.
        def prefix(game):
            return [f[:4]+[max(0,v) for v in f[4:6]]+f[6:] for f in game['sample']['frames'][:t]]
        if (a['outcome']!='timeout' or last!=int(source['lastRoll']) or
            prefix(b)!=prefix(a)):
            raise ValueError('Changed before intervention')
        rows.append(dict(source,blocked=sum(f[22]==0 and f[24]>0 for f in tail),
                         spell=tail[-1][24],moves=len(repairs),moveTick=t,
                         nextRoll=min(h['tick'] for h in b['rolls'] if h['tick']>=t),
                         outcome=b['outcome'],afterTicks=b['ticks'],win=int(b['dead'][1-b['side']]),
                         blueMoves=len(c['sample'].get('repairs',[])),blueOutcome=c['outcome'],
                         blueTicks=c['ticks'],blueWin=int(c['dead'][1-c['side']])))
    (dest/'rescue.csv').write_bytes(common.csv_bytes(rows))


def followup(folder,dest=BASE):
    """Isolate recovery on the additional timeout after locking all Referee results."""
    with (dest/'timeouts.csv').open() as src:
        case, = csv.DictReader(src)
    mode = case['cell'][:-2]
    baseline = json.loads((dest/'policies.json').read_text())[mode][case['arm']]
    def paired(cell,seed,n):
        models = dict(original=baseline, recovery=repaired(baseline))
        games,nets = ref.schedule(case['panel'],cell,seed,n,models_by_mode(models))
        keep = [g for g in games if g['side']==int(case['side']) and g['rival']==case['rival']]
        for g in keep:
            g['encounter']['recoveryProbe'] = True
        return keep,nets
    spec = [(case['cell'],int(case['seed']),1)]
    path,_ = batch(folder/'followup','followup',spec,paired,1)
    with gzip.open(path) as src:
        a,b = map(json.loads,src)
    if a['outcome']!='timeout' or max(h['tick'] for h in a['rolls'])!=int(case['lastRoll']):
        raise ValueError('Timeout not reproduced')
    tail = a['sample']['frames'][-21:-1]
    moves = b['sample'].get('repairs',[])
    row = dict(case,blocked=sum(f[22]==0 and f[24]>0 for f in tail),
               spell=tail[-1][24],moves=len(moves),moveTick=moves[0] if moves else -1,
               outcome=b['outcome'],afterTicks=b['ticks'],win=int(b['dead'][1-b['side']]))
    (dest/'followup.csv').write_bytes(common.csv_bytes([row]))
