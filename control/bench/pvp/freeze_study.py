"""Select a freeze-only adjustment before opening the Referee seeds."""
import gzip
import json
from pathlib import Path

import blue_referee as br
from blue_referee import bt, rf, ix, ref, common, CELLS

BASE = br.BASE.parent/'blue-freeze'
PREVIOUS = json.loads((br.BASE/'policies.json').read_text())
PRIOR = PREVIOUS['escape']['blue']
FIRST = 1980000000


def variant(guard,distance,goal,tail=4):
    p = PRIOR['pressure']
    plan = dict(guard=guard,range=distance,goal=goal,tail=tail)
    return dict(PRIOR,pressure=dict(p,intercept=dict(p['intercept'],freeze=plan)))


OPTIONS = dict(prior=PRIOR, instant=variant(1,10,20), steady=variant(3,10,20),
               double=variant(2,10,40), ranged=variant(1,2,20),
               distant=variant(3,3,20,7), patient=variant(5,10,20,7))


def design(phase):
    return bt.blocks(1970000000+phase*100000,(4,12)[phase],('escape30','escape22'))


def schedule(cell,seed,n,models):
    games,nets = br.schedule('south',cell,seed,n,bt.models_by_mode(models))
    rivals = dict(delayed=bt.REDS['delayed'],doubleFeint=bt.REDS['double'])
    for t in (9,15,21):
        rivals[f'back{t}'] = dict(turnAt=t,panel='south')
    more,net = bt.games_for(cell,seed,n,models,rivals)
    if any(nets[k]!=net[k] for k in nets.keys() & net.keys()):
        raise ValueError('Network mismatch')
    return games+more,{**nets,**net}


def run(folder,phase,models,jobs):
    return bt.batch(folder,'freeze'+str(phase),design(phase),
                    lambda *args:schedule(*args,models),jobs)


def receipt(folder,dest,phase,models,jobs):
    path = dest/('validate.csv.gz' if phase else 'fit.csv.gz')
    if folder:
        file,games = run(folder,phase,models,jobs)
        rows = []
        with gzip.open(file) as src:
            for g,a in zip(games,map(json.loads,src),strict=True):
                i = a['side']
                us,them = a['dead'][::1-2*i]
                log = a['sample']
                f = log['frames']
                hit = rf.opening(a,f,i,*a['landed'][::1-2*i])
                rows.append(dict(cell='escape'+str(g['gear'][0]['studyLevel']),seed=a['seed'],
                                 side=i,arm=a['arm'],rival=a['rival'],result=a['outcome'],
                                 win=int(them and not us),dead=int(us),stock=rf.reserve(f[-1]),
                                 orders=len(log.get('freezeOrders',[])),swing=hit['swing'],
                                 held=int(hit['holdTick']>0),duration=hit['duration']))
    else:
        rows = common.read(dest,path.name)
    expected = (g for spec in design(phase) for g in schedule(*spec,models)[0])
    for r,g in zip(rows,expected,strict=True):
        kit = dict(ix.GOONDELF,deep=True,deathmatch=False,studyLevel=int(r['cell'][-2:]))
        key = g['seed'],g['side'],g['candidate'],g['rival']
        if (key!=(r['seed'],r['side'],r['arm'],r['rival']) or g['gear']!=[kit,kit] or g['safety']!=50 or
            r['win']+r['dead']!=int(r['result']=='ko') or (not r['held'] and r['swing'])):
            raise ValueError(('Unmatched training start',key))
    if folder:
        path.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    return rows


def totals(rows,phase,name):
    g = [r for r in rows if r['arm']==name]
    runners = [r for r in g if '/' in r['rival']]
    wins = sum(r['win'] for r in g)
    deaths = sum(r['dead'] for r in g)
    return dict(phase=phase,arm=name,starts=len(g),swing=sum(r['swing'] for r in g),
                held=sum(r['held'] for r in g),orders=sum(r['orders'] for r in g),
                wins=wins,deaths=deaths,points=5*wins+4*(len(g)-deaths),
                runners=len(runners),runnerWins=sum(r['win'] for r in runners),
                exits=sum(r['result']=='exit' for r in runners),timeouts=sum(r['result']=='timeout' for r in g))


def qualifies(r,base):
    return (r['swing']>base['swing'] and r['points']>=base['points'] and r['runnerWins']>=base['runnerWins']
            and all(r[k]<=base[k] for k in ('exits','deaths','timeouts')))


def fit(folder=None,dest=BASE,jobs=5):
    if folder:
        dest.mkdir(parents=True,exist_ok=True)
    table = []
    models = OPTIONS
    for phase in (0,1):
        rows = receipt(folder,dest,phase,models,jobs)
        baseline = totals(rows,phase,'prior')
        scores = [totals(rows,phase,k) for k in models]
        for s in scores:
            s['qualifies'] = int(qualifies(s,baseline))
        ranked = sorted((s for s in scores if s['arm']!='prior'),
                        key=lambda r:(r['qualifies'],r['swing'],r['points'],-r['exits']),reverse=True)
        names = [s['arm'] for s in ranked[:2-phase]]
        print('Phase',phase,len(rows),names,ranked[0],flush=True)
        for s in scores:
            table.append(dict(s,selected=int(s['arm'] in names)))
        models = {k:OPTIONS[k] for k in ['prior',*names]}
    policies = {m:dict(bt.FIXED,prior=old['blue'],blue=models[names[0]] if m=='escape' else old['blue'])
                for m,old in PREVIOUS.items()}
    for name,data in [('selection.csv',common.csv_bytes(table)),
                      ('policies.json',(json.dumps(policies,indent=2)+'\n').encode()),
                      ('options.json',(json.dumps(OPTIONS,indent=2)+'\n').encode())]:
        ix.write_or_check(dest/name,data,bool(folder))
    return policies
