"""Shared local engine adapter for Red, Adaptive Blue and the held-out Referee."""
import gzip
import json
from pathlib import Path

import refinements as rf
from refinements import ix, common, standard, V10

BASE = Path(__file__).resolve().parent/'teams'
CELLS = ix.CELLS
COMBINED = rf.test_policy(disengage=True, intercept=dict(rf.C, conditional=True, localStep=True))
FIXED = dict(interceptor=V10, combined=COMBINED)


def red(guard, display, start=None, tiles=6, repeat=None, close=True):
    rival = rf.test_policy(guardTicks=guard, display=display, closeGuard=close)
    options = dict(rivalPolicy=rival)
    if start is not None:
        options['feint'] = dict(start=start,tiles=tiles)
        if repeat:
            options['feint']['repeat'] = repeat
    return options


REDS = dict(instant=red(1,0), patient=red(8,3), switch=red(3,1,close=False),
            whip=red(1000,0), early=red(1,3,6), delayed=red(5,0,17,8),
            double=red(3,2,10,6,24), counter=red(8,1,14,4,32,False))


def games_for(cell, first, count, models, rivals):
    games,nets = ix.schedule('direct',cell,first,count,models)
    result = []
    for game in games:
        study = dict(game['encounter'],recordResources=True)
        study.pop('rivalPolicy')
        for name,opts in rivals.items():
            rival = dict(game,rival=name,encounter=dict(study,**opts))
            result.append(rival)
    return result,nets


def blocks(base, count, cells=CELLS):
    return [(cell,base+k*1000,count) for k,cell in enumerate(cells)]


def batch(folder, name, design, schedule, jobs=1):
    """Batch several openings in one warm engine. Namespace the underlying networks."""
    folder.mkdir(parents=True,exist_ok=True)
    games,nets = [],{}
    for cell,seed,n in design:
        chunk, networks = schedule(cell,seed,n)
        for g in chunk:
            g['agents'] = [cell+'-'+a if a else a for a in g['agents']]
        games.extend(chunk)
        nets.update({cell+'-'+k:v for k,v in networks.items()})
    start = design[0][1]
    spec = folder/f'{start}.json.gz'
    contract = dict(games=games,networks=nets)
    encoded = json.dumps(contract,sort_keys=True,separators=(',',':')).encode()
    if spec.exists() and gzip.decompress(spec.read_bytes()) != encoded:
        raise ValueError('Stale simulation '+name)
    spec.write_bytes(gzip.compress(encoded,compresslevel=1,mtime=0))
    # Limit concurrent engine heaps and the in-memory result array.
    pieces = []
    for lower in range(0,len(games),384*jobs):
        part = games[lower:lower+384*jobs]
        dest = folder/f'{start}-{jobs}-{lower}'
        rf.v10.go.v9.prior.run_blocks(dest,jobs,None,lambda:[(name,str(lower),0,start,1)],
                                     lambda *_:(part,nets))
        pieces.append(dest/f'{start}.gz')
    path = folder/f'{start}.gz'
    path.write_bytes(b''.join(p.read_bytes() for p in pieces))
    return path,games


def train_red(folder, jobs=1):
    return batch(folder,'red',blocks(1890100000,12),
                 lambda c,s,n: games_for(c,s,n,FIXED,REDS),jobs)


def observations(path, games):
    """Compact training receipts. Positive utility is good for the measured fighter."""
    with gzip.open(path) as src:
        for g,r in zip(games,map(json.loads,src),strict=True):
            if (g['candidate'],g['rival'],g['seed'],g['side']) != (r['arm'],r['rival'],r['seed'],r['side']):
                raise ValueError('Wrong fight')
            gear = g['gear'][0]
            dm = gear['deathmatch']
            us,them = r['dead'][::1-2*r['side']]
            end = r['sample']['frames'][-1]
            if r['outcome'] not in ('ko','exit','draw','timeout') or (us or them)!=(r['outcome']=='ko'):
                raise ValueError('Incomplete training result')
            yield dict(cell=('deathmatch' if dm else 'escape')+str(gear['studyLevel']),
                       seed=r['seed'],side=r['side'],arm=r['arm'],rival=r['rival'],result=r['outcome'],
                       win=int(them and not us),dead=int(us),ticks=r['ticks'],stock=rf.reserve(end),
                       utility=5*int(them and not us)+4*int(not dm and not us))


def select_red(rows):
    # Minimize the two defenders' returns independently for each mode and role.
    chosen = {}
    for mode in ('escape','deathmatch'):
        chosen[mode] = {}
        for role in ('duel','feint'):
            def cost(name):
                g = [r for r in rows if r['cell'].startswith(mode) and r['rival']==name]
                return sum(r['utility'] for r in g),sum(r['stock'] for r in g),name
            chosen[mode][role] = min((k for k,v in REDS.items() if ('feint' in v)==(role=='feint')),key=cost)
    return chosen


def blue(weights):
    config = dict(zip(('contact','still','under','guard','behind','ahead','reversal'),weights,strict=True))
    return dict(COMBINED,pressure=dict(COMBINED['pressure'],blue=config))


INITIAL = ((5,4,4,5,-2,1,3), (2,2,5,1,1,2,1), (4,3,8,2,-1,3,2),
           (7,6,4,7,-3,-2,5), (3,5,12,3,2,-1,2), (9,7,6,4,-3,2,6))


def population(weights):
    return {f'b{k}':blue(w) for k,w in enumerate(weights)}


def training_games(cell, first, count, models, chosen):
    mode = cell[:-2]
    rivals = {name:REDS[name] for name in chosen[mode].values()}
    rivals.update(v10=dict(rivalPolicy=V10),reverse=dict(panel='south',turnAt=15))
    games,nets = games_for(cell,first,count,models,rivals)
    if mode=='escape':
        for g in list(games):
            if g['rival']!='reverse':
                continue
            for runner,prayer in [('short','reactive'),('immediate','melee')]:
                study = dict(g['encounter'])
                study.pop('turnAt')
                games.append(dict(g,encounter=study, rival=runner,
                                  breakaway=dict(strategy='frontier',runner=runner,prayer=prayer)))
    return games,nets


def rank(rows, mode, options):
    """Use mean fight return plus the weakest rival, then terminal reserve margin."""
    scores = []
    for arm in options:
        games = [r for r in rows if r['arm']==arm and r['cell'].startswith(mode)]
        rivals = sorted({r['rival'] for r in games})
        groups = [[r for r in games if r['rival']==k] for k in rivals]
        if not groups or len({len(g) for g in groups})!=1:
            raise ValueError('Unbalanced training')
        values = [sum(r['utility'] for r in g) for g in groups]
        # Four parts pooled score to one part worst profile. Break ties on
        # terminal reserve margin and stable option order.
        scores.append(dict(arm=arm,mode=mode,starts=len(games),points=sum(values),
                           worst=min(values),objective=4*sum(values)+len(groups)*min(values),
                           margin=sum(r['stock'] for r in games)))
    return sorted(scores,key=lambda r:(r['objective'],r['margin']),reverse=True)


def offspring(leader, runner):
    result = [leader,runner]
    for index in ((0,1,2,6),(3,4,5)):
        child = tuple(runner[k] if k in index else leader[k] for k in range(7))
        if child not in result:
            result.append(child)
    for delta in (-1,1,-2,2):
        contact,still,under,guard,behind,ahead,reversal = leader
        child = (max(1,contact+delta),max(1,still-delta),max(3,under+delta),
                 max(1,guard+delta),behind+delta,ahead-delta,reversal)
        if child not in result:
            result.append(child)
        if len(result)==5:
            break
    return result


def design(generation):
    return blocks(1891000000+generation*100000,5 if generation==0 else 7)


def receipt(folder,name,raw,build):
    path = folder/(name+'.csv.gz')
    if raw:
        rows = list(observations(*build()))
        path.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    else:
        rows = common.read(folder,path.name)
    return rows



def check_training(rows, phases, options, selected=None):
    """Reconstruct the ordered seed, defender, seat and rival schedule."""
    it = iter(rows)
    for cell,first,count in phases:
        mode = cell[:-2]
        field = list(REDS) if selected is None else [*selected[mode].values(),'v10','reverse']
        groups = [field]
        if selected is not None and mode=='escape':
            groups.append(['short','immediate'])
        for rivals in groups:
            for seed in range(first,first+count):
                for arm in options[mode]:
                    for side in (0,1):
                        for rival in rivals:
                            r = next(it,None)
                            if not r or (cell,seed,arm,side,rival)!=(r['cell'],r['seed'],r['arm'],r['side'],r['rival']):
                                raise ValueError('Unpaired training comparison')
                            if (r['win']+r['dead'] != int(r['result']=='ko') or r['ticks']<=0 or
                                r['utility']!=5*r['win']+4*int(mode=='escape' and not r['dead'])):
                                raise ValueError('Bad training reward')
    if next(it,None) is not None:
        raise ValueError('Extra training fight')


def fit(raw=None, dest=BASE, jobs=1):
    if raw:
        dest.mkdir(parents=True,exist_ok=True)
    red_rows = receipt(dest,'red',raw,lambda:train_red(raw,1))
    check_training(red_rows,blocks(1890100000,12),dict.fromkeys(('escape','deathmatch'),FIXED))
    selected = select_red(red_rows)
    print('Red',len(red_rows),selected,flush=True)
    modes = ('escape','deathmatch')
    weights = {m:INITIAL for m in modes}
    history,board = [],[]
    for generation in range(2):
        def schedule(c,s,n):
            return training_games(c,s,n,population(weights[c[:-2]]),selected)
        name = f'blue{generation}'
        rows = receipt(dest,name,raw,lambda:batch(raw,name,design(generation),schedule,jobs))
        check_training(rows,design(generation),{m:population(weights[m]) for m in modes},selected)
        print(name,len(rows),flush=True)
        next_gen = {}
        for m in modes:
            options = population(weights[m])
            ranking = rank(rows,m,options)
            board.extend(dict(generation=generation,**r) for r in ranking)
            best = [weights[m][int(r['arm'][1:])] for r in ranking[:2]]
            print(m,ranking[0],best[0],flush=True)
            next_gen[m] = offspring(*best) if not generation else best[:1]
        history.append(weights)
        weights = next_gen
    frozen = {m:dict(FIXED,blue=blue(weights[m][0])) for m in modes}
    for name,obj in [('training',dict(red=REDS,chosen=selected,generations=history)),('policies',frozen)]:
        ix.write_or_check(dest/(name+'.json'),(json.dumps(obj,indent=2)+'\n').encode(),bool(raw))
    ix.write_or_check(dest/'selection.csv',common.csv_bytes(board),bool(raw))
    return frozen,selected
