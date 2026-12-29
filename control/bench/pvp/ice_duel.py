"""Alternating best responses between Ancient duelists in local lockstep."""
import gzip
import json

import ancient_referee as ar
from ancient_referee import bt, common, ix
from team_study import observations, rank

BASE = ar.BASE.parent/'ice-duel'
OLD = json.loads((ar.BASE/'policies.json').read_text())
MODES = bt.MODES
STAGES = ('red1','blue1','red2','blue2','red3','blue3','red4','blue4')


def option(mode,spell='barrage',guard=3,prayer='distance',close=False,hide=False,
           tank=False,opener=False,under=False):
    base = OLD[mode][spell]
    duel = dict(prayer=prayer,close=close,hide=hide,tank=tank)
    ice = dict(base['pressure']['ice'],duel=duel,guard=guard,opener=opener,under=under)
    return dict(base,pressure=dict(base['pressure'],ice=ice))


def options(m):
    return dict(original=OLD[m]['barrage'], blitz=OLD[m]['blitz'],
                split=option(m,opener=m=='escape',under=True,guard=3 if m=='escape' else 5),
                flood=option(m,guard=0,prayer='magic'), read=option(m,prayer='weapon',guard=1),
                hidden=option(m,guard=0,prayer='magic',hide=True),
                armour=option(m,prayer='magic',tank=True,guard=0),
                rush=option(m,close=True,guard=99,prayer='magic'),
                trade=option(m,close=True,guard=1,prayer='weapon'),
                step=option(m,prayer='magic',opener=True,under=True),
                blitzRush=option(m,'blitz',close=True,guard=1,prayer='magic'),
                punish=option(m,close=True,guard=1,prayer='magic',tank=True,hide=True))


def design(stage):
    return bt.blocks(2010100000+stage*100000, (8,10,10,12,12,12,12,12)[stage])


def games(cell,s,n,models,rivals):
    mode = cell[:-2]
    matches,nets = bt.games_for(cell,s,n,models[mode],
                                {k:dict(rivalPolicy=v) for k,v in rivals[mode].items()})
    for g in matches:
        gear = dict(ix.GOONDELF,deep=True,deathmatch=mode=='deathmatch',studyLevel=int(cell[-2:]))
        if (g['safety']!=50 or g['gear']!=[gear,gear] or g['mobile'][0]!=g['mobile'][1]
            or nets[g['candidate']]!=nets['released']):
            raise ValueError('Unequal starting conditions')
    return matches,nets


def seed_audit(extra=()):
    ar.audit()
    old = [(s,n) for _,_,_,s,n in ar.cases()]
    old.extend((s,n) for j in (0,1) for _,s,n in ar.ice.design(j))
    old.extend((s,n) for _,s,n in bt.blocks(2010000000,1))
    ix.audit(old+list(extra)+[(s,n) for j in range(len(STAGES)) for _,s,n in design(j)])


def baseline():
    return {m:dict(original=OLD[m]['barrage'],blitz=OLD[m]['blitz']) for m in MODES}


def check(rows,design,models,rivals):
    expected=(g for spec in design for g in games(*spec,models,rivals)[0])
    for r,g in zip(rows,expected,strict=True):
        dm = g['gear'][0]['deathmatch']
        c = ('deathmatch' if dm else 'escape')+str(g['gear'][0]['studyLevel'])
        if ((c,g['seed'],g['side'],g['candidate'],g['rival']) !=
            (r['cell'],r['seed'],r['side'],r['arm'],r['rival']) or
            r['win']+r['dead']!=int(r['result']=='ko') or r['ticks']<=0 or
            r['utility']!=5*r['win']+4*int(not dm and not r['dead'])):
            raise ValueError('Bad pairing or reward')


def selection(rows,mode,pool):
    scores = rank(rows,mode,pool)
    for a in scores:
        starts=[r for r in rows if r['cell'].startswith(mode) and r['arm']==a['arm']]
        a.update(wins=sum(r['win'] for r in starts),deaths=sum(r['dead'] for r in starts),
                 timeouts=sum(r['result']=='timeout' for r in starts))
    return sorted(scores,key=lambda a:a['timeouts'])


def targets(j,history):
    if j==0:
        return baseline()
    if j>=4:
        k=STAGES[j-1]
        return {m:{k:history[m][k]} for m in MODES}
    names = (('red1',),('blue1','red1'),('red2','red1'))[j-1]
    return {m:{k:history[m][k] for k in names} for m in MODES}


def fit(folder=None,jobs=5,dest=BASE,extra=()):
    seed_audit(extra)
    if folder:
        dest.mkdir(exist_ok=True)
    history = baseline()
    board = []
    for j,stage in enumerate(STAGES):
        pool = {m:options(m) for m in MODES}
        if j>=4:
            pool = {m:counters(m,history[m][STAGES[j-1]]) for m in MODES}
        rivals = targets(j,history)
        archive = dest/(stage+'.csv.gz')
        if folder:
            phase = design(j)
            schedule = lambda *a: games(*a,pool,rivals)
            path,fixtures = bt.batch(folder,stage,phase,schedule,jobs)
            rows = list(observations(path,fixtures))
            archive.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
        else:
            rows=common.read(dest,archive.name)
        check(rows,design(j),pool,rivals)
        for m in MODES:
            scores=selection(rows,m,pool[m])
            winner=scores[0]['arm']
            history[m][stage]=pool[m][winner]
            print(stage,m,scores[0],flush=True)
            board.extend(dict(stage=stage,selected=int(a['arm']==winner),**a) for a in scores)
    ix.write_or_check(dest/'training.csv',common.csv_bytes(board),bool(folder))
    ix.write_or_check(dest/'policies.json',(json.dumps(history,indent=2)+'\n').encode(),bool(folder))
    return history


def timing(m,delay,guard=None,hide=False):
    p = OLD[m]['barrage']
    ice = p['pressure']['ice']
    plan = dict(ice,guard=ice['guard'] if guard is None else guard,
                duel=dict(prayer='distance',bait=delay,hide=hide))
    return dict(p,pressure=dict(p['pressure'],ice=plan))


def counters(m,champion):
    return dict(incumbent=champion,original=OLD[m]['barrage'],
                bait2=timing(m,2),bait3=timing(m,3),bait4=timing(m,4),bait5=timing(m,5),
                early=timing(m,0,1),fast2=timing(m,2,1),fast3=timing(m,3,1),
                late=timing(m,3,6),conceal=timing(m,3,1,True))
