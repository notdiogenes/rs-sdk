"""Select a response to a visible return from a southbound retreat."""
import gzip
import json

import sustained as parent
from sustained import bt, ct, ix, MODES, common, duel, prior

BASE = parent.BASE.parent/'reversal'
SOURCE = json.loads((parent.BASE/'policies.json').read_text())
FIT = bt.blocks(2080000000,8)
VALID = bt.blocks(2080100000,16)
HOLD = bt.blocks(2080200000,16)
TEST = bt.blocks(2081000000,48)
FIELD = bt.blocks(2081100000,32)
DIRECT = bt.blocks(2081200000,128)
TURNS = bt.blocks(2081300000,64)
GATE = {'field':bt.blocks(2081400000,32), 'direct':bt.blocks(2081500000,128),
        'south':bt.blocks(2081600000,16,ix.CELLS[::2])}
ARMS = ('sustained','reversal')


def audit():
    ct.audit((prior.prev.TEST, [('escape22',2050000000,5)], prior.study.TEST,
              prior.rapid.TEST_STAIRS, prior.TEST, *prior.LEGACY.values(),
              parent.FIT,parent.VALID,parent.FIELD,parent.TEST,*parent.GATE.values(),
              FIT,VALID,HOLD,TEST,FIELD,DIRECT,TURNS,*GATE.values()))


def options(mode):
    p = SOURCE[mode]['sustained']
    pool = dict(sustained=p)
    for response in ('cast','under','space'):
        for duration,guard in ((20,2),(64,4)):
            turn = dict(response=response,duration=duration,guard=guard)
            pool[response+str(duration)] = dict(p,pressure=dict(p['pressure'],reversal=turn))
    return pool


def rivals(mode,testing):
    ages = (5,26,46) if testing else (9,35)
    foes = {'turn'+str(t):dict(panel='south',turnAt=t) for t in ages}
    foes['feint'] = dict(rivalPolicy=SOURCE[mode]['sustained'],
                         feint=dict(start=22 if testing else 14,tiles=4,repeat=20,inward=True))
    return foes


def train_games(pool,cell,s,n):
    mode = cell[:-2]
    return bt.games_for(cell,s,n,pool[mode],rivals(mode,False))


def play(folder,jobs,stage,spec,pool):
    return bt.batch(folder/stage,stage,spec,lambda *a:train_games(pool,*a),jobs)


def hold_candidates(m, winner):
    base = SOURCE[m]['sustained']
    kept = {**winner,'sustained':base}
    for guard in (4,9):
        turn = dict(response='hold',duration=64,guard=guard)
        kept['hold'+str(guard)] = dict(base,pressure=dict(base['pressure'],reversal=turn))
    return kept


def fit(folder=None,jobs=5):
    pool = {m:options(m) for m in MODES}
    if folder:
        BASE.mkdir(exist_ok=True)
    board = []
    for stage,spec in (('fit',FIT),('validation',VALID),('hold',HOLD)):
        if stage=='hold':
            pool = {m:hold_candidates(m,pool[m]) for m in MODES}
        archive = BASE/(stage+'.csv.gz')
        if folder:
            rows = ct.parent.ref.measure(*play(folder,jobs,stage,spec,pool))
            rows = [{k:v for k,v in r.items() if not k.startswith('opp')} for r in rows]
            archive.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
        else:
            rows = common.read(BASE,archive.name)
        games = (g for block in spec for g in train_games(pool,*block)[0])
        for r,g in zip(rows,games,strict=True):
            if (g['safety']!=50 or g['gear'][0]!=g['gear'][1] or
                (r['arm'],r['seed'],r['side'],r['rival'])!=(g['candidate'],g['seed'],g['side'],g['rival'])):
                raise ValueError('Unpaired training start')
        for m in MODES:
            rank = parent.rank(rows,m,pool[m])
            rank.sort(key=lambda r:(r['timeouts'],-r['value'],r['arm']!='sustained',r['arm']))
            keep = [r['arm'] for r in rank if r['arm']!='sustained'][:2]+['sustained'] if stage=='fit' else [rank[0]['arm']]
            pool[m] = {a:pool[m][a] for a in keep}
            board.extend(dict(stage=stage,selected=int(r['arm'] in keep),**r) for r in rank)
            print(stage,m,keep,rank[0],flush=True)
    models = {m:dict(sustained=SOURCE[m]['sustained'],reversal=next(iter(pool[m].values()))) for m in MODES}
    ix.write_or_check(BASE/'selection.csv',common.csv_bytes(board),bool(folder))
    ix.write_or_check(BASE/'policies.json',(json.dumps(models,indent=2)+'\n').encode(),bool(folder))
    return models


def groups():
    yield 'combat',TEST
    yield 'turns',TURNS
    yield 'duel',DIRECT
    yield 'revised',FIELD
    for name,spec in GATE.items():
        yield 'gate-'+name,spec
    for name in prior.study.GROUPS:
        if name!='combat':
            yield name,[x for x in TEST if name=='south' or x[0].endswith(name[-2:])]


def schedule(models,name,cell,seed,count):
    m = cell[:-2]
    if name=='duel':
        return duel.games(cell,seed,count,models,{m:dict(champion=SOURCE[m]['sustained'])})
    if name=='turns':
        return bt.games_for(cell,seed,count,models[m],rivals(m,True))
    return parent.schedule(models,name,cell,seed,count)


def run(folder,jobs=5):
    audit()
    models = fit()
    for name,spec in groups():
        path,games = bt.batch(folder/name,name,spec,lambda *a:schedule(models,name,*a),jobs)
        print('Completed',name,len(games),path,flush=True)
