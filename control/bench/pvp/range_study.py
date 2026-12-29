"""Learn a cooldown positioning option from paired terminal fight returns."""
import gzip
import json

import reversal_study as prior
from reversal_study import MODES, bt, ix, common

BASE = prior.BASE.parent/'frozen-range'
OLD = {m:p['reversal'] for m,p in json.loads((prior.BASE/'policies.json').read_text()).items()}
OPTIONS = ('base','wait','step','patient')
CONTEXTS = ('melee','staff')
MARGINS = ('even','behind')
FIT = bt.blocks(2130100000,20)
VALID = bt.blocks(2130200000,12)


def constant(option):
    return {ctx:{margin:option for margin in MARGINS} for ctx in CONTEXTS}


def policy(mode,table):
    old = OLD[mode]
    return dict(old,pressure=dict(old['pressure'],frozenRange=table))


def opponents(mode, stage):
    ages = (6,32) if stage=='fit' else (8,39)
    rivals = {f'turn{t}':dict(panel='south',turnAt=t) for t in ages}
    field = prior.parent.opponents(mode)
    names = ('combined','barrage') if stage=='fit' else ('sara','red4')
    rivals.update({r:dict(rivalPolicy=field[r]) for r in names})
    rivals['mirror'] = dict(rivalPolicy=OLD[mode])
    return rivals


def play(folder, jobs, stage, spec, pool):
    return bt.batch(folder/stage,stage,spec,lambda c,s,n:bt.games_for(
        c,s,n,pool[c[:-2]],opponents(c[:-2],stage)),jobs)


def options():
    return {m:{a:policy(m,constant(a)) for a in OPTIONS} for m in MODES}


def read_training(path, games):
    rows = prior.ct.parent.ref.measure(path, games)
    with gzip.open(path) as stream:
        for r,raw in zip(rows,map(json.loads,stream),strict=True):
            log = raw['sample']
            t,staff,behind,option = log.get('rangeChoice', [-1,-1,-1,'base'])
            moves = log.get('rangeMoves',[])
            if moves and not t <= moves[0] < raw['ticks']:
                raise ValueError('Unattributed option')
            r.update(choiceTick=t,staff=staff,behind=behind,option=OPTIONS.index(option),steps=len(moves))
    return [{k:v for k,v in r.items() if not k.startswith('opp')} for r in rows]


def check(rows, stage, spec, pool):
    paired = {}
    for c,s,n in spec:
        mode = c[:-2]
        games,nets = bt.games_for(c,s,n,pool[mode],opponents(mode,stage))
        kit = dict(ix.GOONDELF,deep=True,studyLevel=int(c[-2:]),deathmatch=mode=='deathmatch')
        if not n:
            raise ValueError('Empty cell')
        for g in games:
            r = next(rows)
            if (g['safety']!=50 or g['gear']!=[kit,kit] or g['mobile'][0]!=g['mobile'][1] or
                nets[g['candidate']]!=nets['released'] or
                (r['cell'],r['seed'],r['side'],r['rival'],r['arm']) !=
                (c,g['seed'],g['side'],g['rival'],g['candidate']) or
                r['utility']!=5*r['win']+4*int(mode=='escape' and not r['dead'])):
                raise ValueError('Unexpected fixture or reward')
            key = (r['seed'],r['side'],r['rival'])
            state = r['choiceTick'], r['staff'], r['behind']
            if paired.setdefault(key,state)!=state:
                raise ValueError('Context changed before choice')
            t,staff,behind = state
            table = pool[mode][r['arm']]['pressure']['frozenRange']
            if t == -1:
                if (staff,behind,r['steps'],r['option']) != (-1,-1,0,0):
                    raise ValueError('Decision without context')
            elif (not 0 <= t < r['ticks'] or staff not in (0,1) or behind not in (0,1)
                  or r['option'] != OPTIONS.index(table[CONTEXTS[staff]][MARGINS[behind]])):
                raise ValueError('Incorrect option')
    if next(rows,None) is not None:
        raise ValueError('Extra fixtures')


def rank(rows,m,pool):
    scores = prior.parent.rank(rows,m,pool)
    return sorted(scores,key=lambda r:(r['timeouts'],-r['value'],r['arm']!='base',r['arm']))


def learn(rows, mode, board):
    # All four options share the identical prefix and first-decision state.
    # Back off to Reversal on sparse states and small estimated differences.
    table = constant('base')
    for staff,ctx in enumerate(CONTEXTS):
        for behind,margin in enumerate(MARGINS):
            part = [r for r in rows if r['cell'].startswith(mode)
                    and (r['staff'],r['behind'])==(staff,behind)]
            if not part:
                continue
            scores = rank(part,mode,OPTIONS)
            best = scores[0]
            control = next(r for r in scores if r['arm']=='base')
            if (len({r['seed'] for r in part})>=16 and not best['timeouts'] and
                best['value'] > control['value']+0.02):
                table[ctx][margin] = best['arm']
            for r in scores:
                board.append(dict(stage='fit',context=ctx,margin=margin,
                                  selected=int(table[ctx][margin]==r['arm']),**r))
    return table


def train_batch(stage, spec, pool, folder, jobs):
    file = BASE/(stage+'.csv.gz')
    if folder:
        BASE.mkdir(exist_ok=True)
        path,games = play(folder,jobs,stage,spec,pool)
        rows = read_training(path,games)
        check(iter(rows),stage,spec,pool)
        file.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    rows = common.read(BASE,file.name)
    check(iter(rows),stage,spec,pool)
    return rows


def fit(folder=None, jobs=5):
    rows = train_batch('fit', FIT, options(), folder, jobs)
    pool,board = {},[]
    for m in MODES:
        table = learn(rows,m,board)
        scores = rank(rows,m,OPTIONS)
        fixed = next(r['arm'] for r in scores if r['arm']!='base')
        board.extend(dict(stage='fit',context='all',margin='all',selected=int(r['arm']==fixed),**r)
                     for r in scores)
        pool[m] = {k:policy(m,v) for k,v in dict(base=constant('base'),learned=table,
                                                  fixed=constant(fixed)).items()}
        print(m,table,fixed,scores[0],flush=True)
    valid = train_batch('validation',VALID,pool,folder,jobs)
    models = {}
    for m in MODES:
        scores = rank(valid,m,pool[m])
        best = scores[0]
        control = next(r for r in scores if r['arm']=='base')
        pick = 'base' if best['timeouts'] or best['value'] < control['value']+0.02 else best['arm']
        board.extend(dict(stage='validation',context='all',margin='all',selected=int(r['arm']==pick),**r)
                     for r in scores)
        models[m] = dict(reversal=OLD[m],range=pool[m][pick])
        print(m,pick,scores,flush=True)
    ix.write_or_check(BASE/'selection.csv',common.csv_bytes(board),bool(folder))
    ix.write_or_check(BASE/'policies.json',(json.dumps(models,indent=2)+'\n').encode(),bool(folder))
    return models


# All panels are paired across seats and policies. Runners share seeds within
# their panel. A stair worker must run just one geography and entrance timing.
TURN = bt.blocks(2131000000,48)
DIRECT = bt.blocks(2131100000,64)
FIELD = bt.blocks(2131200000,16)
RUN = bt.blocks(2131300000,16)
RACES = dict(combat=('turn','double'),south=('immediate','late'),stairs22=('stairs',),
             stairs30=('stairs',),delayed22=('stairsLate',),delayed30=('stairsLate',))


def groups():
    yield 'turns', TURN
    yield 'direct', DIRECT
    yield 'field', FIELD
    for name in RACES:
        yield name, [r for r in RUN if name in ('combat','south') or r[0].endswith(name[-2:])]


def schedule(models,name,c,s,n):
    mode = c[:-2]
    if name=='turns':
        return bt.games_for(c,s,n,models[mode],prior.rivals(mode,True))
    if name in ('direct','field'):
        rivals = dict(champion=OLD[mode]) if name=='direct' else prior.parent.opponents(mode)
        return prior.duel.games(c,s,n,models,{mode:rivals})
    return prior.prior.prev.schedule(name,c,s,n,policies=models[mode],names=RACES[name])


def audit():
    import breakout_referee as last
    last.previous.audit([*last.PILOTS, *(spec for _,spec,*_ in last.panels()),
                         bt.blocks(2130000000,2), FIT,VALID,TURN,DIRECT,FIELD,RUN])


def run(folder, jobs):
    models = fit()
    for name,spec in groups():
        path,games = bt.batch(folder/name,name,spec,lambda *a:schedule(models,name,*a),jobs)
        print('Completed',name,len(games),path,flush=True)
