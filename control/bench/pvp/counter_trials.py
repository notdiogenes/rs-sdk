"""Three independent variants of the frozen Adaptive Counterplay policy."""
import gzip
import json
from itertools import product

import adaptive_counter as parent
from adaptive_counter import MODES, bt, common, duel, ix

BASE = parent.BASE.parent/'counter-trials'
RIVALS = json.loads((parent.BASE/'policies.json').read_text())
ARMS = ('adaptive','confirm','reserve','split')
TEST = bt.blocks(2031000000,48)
TRAIN = bt.blocks(2030000000,5)
VALID = bt.blocks(2030100000,10)
OFFENSE = (1,3,5,7,9)
DEFENSE = (2,3,4,5,8)


def variant(m,name,**timing):
    p=RIVALS[m]['adaptive']
    ice=p['pressure']['ice']
    counter=dict(ice['counter'],variant=name,**timing)
    return dict(p,pressure=dict(p['pressure'],ice=dict(ice,counter=counter)))


def grid(m,pairs):
    return {f'g{g}b{b}':variant(m,'split',guard=g,bait=b) for g,b in pairs}


def initial(m):
    # Vary one timing at a time, sharing the common (7,5) reference.
    pairs=[(g,5) for g in OFFENSE]+[(7,b) for b in DEFENSE if b!=5]
    return grid(m,pairs)


def play(folder,jobs,name,spec,models):
    return bt.batch(folder,name,spec,lambda *a:duel.games(*a,models,RIVALS),jobs)


def audit(extra=()):
    specs=[s for _,s in parent.ref.fixture_groups()]
    specs.extend([parent.design(0),parent.design(1),parent.TEST,TRAIN,VALID,TEST,*extra])
    duel.seed_audit([(s,n) for spec in specs for _,s,n in spec])


def fit(folder=None,jobs=5,dest=BASE):
    audit()
    if folder:
        dest.mkdir(exist_ok=True)
    models={m:initial(m) for m in MODES}
    board,final=[],{}
    for stage,spec in [('train',TRAIN),('validation',VALID)]:
        file=dest/(stage+'.csv.gz')
        if folder:
            rows=parent.receipt(*play(folder,jobs,stage,spec,models))
            file.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
        else:
            rows=common.read(dest,file.name)
        duel.check(rows,spec,models,RIVALS)
        for m in MODES:
            pool=models[m]
            def rank(channel,names,keep):
                scores=duel.selection(rows,m,names)
                board.extend(dict(channel=channel,selected=int(i<keep),**s) for i,s in enumerate(scores))
                winners=[s['arm'] for s in scores[:keep]]
                print(m,channel,winners,scores[0],flush=True)
                return winners
            if stage=='train':
                off=rank('offense',[f'g{x}b5' for x in OFFENSE],2)
                defence=rank('defense',[f'g7b{x}' for x in DEFENSE],2)
                models[m]=grid(m,product([int(x[1:].split('b')[0]) for x in off],[int(x.split('b')[1]) for x in defence]))
            else:
                win=rank(stage,pool,1)[0]
                final[m]=dict(adaptive=RIVALS[m]['adaptive'],confirm=variant(m,'confirm'),
                              reserve=variant(m,'reserve'),split=pool[win])
    ix.write_or_check(dest/'selection.csv',common.csv_bytes(board),bool(folder))
    ix.write_or_check(dest/'policies.json',(json.dumps(final,indent=2)+'\n').encode(),bool(folder))
    return final
