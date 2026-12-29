"""Train and score the safety-50 adaptive successor with disjoint paired starts."""
import argparse
import gzip
import json
from pathlib import Path

import counterplay as prior
from counterplay import pivot, prev

BASE = Path(__file__).resolve().parent / 'adaptive-v9'
OFF = dict(key='tick', min=0, below=True)
ON = dict(key='tick', min=0, below=False)
TRAIN = {'opening': ('deathmatch30', 64), 'flight': ('escape30', 12), 'late': ('escape22', 56),
         'loss': ('escape30', 32), 'dmLoss': ('deathmatch30', 20)}
PANELS = dict(opening='duel', flight='south', late='retreat', loss='stairs', dmLoss='stairs')
FIELD = ('frontier','rush','depth','reaper','redOpen','redDM','redEscape','wide')
# Two independent blocks, both seats. A small boundary regression cell.
COUNTS = dict(duel=(72,56,16), field=(8,8,0), retreat=(36,28,8), south=(8,6,2),
              stairs=(16,12,4), reactive=(12,12,0), recovery=(12,12,0))


def cases(training=False):
    if training:
        for i,(p,(c,n)) in enumerate(TRAIN.items()):
            yield p,c,0,1830000000+i*1000,n
        return
    for j, level in enumerate(prior.LEVELS):
        for k,(panel,counts) in enumerate(COUNTS.items()):
            for i,mode in enumerate(prior.MODES):
                if counts[j] and not (mode=='deathmatch' and panel=='retreat'):
                    for b in (0,1):
                        yield panel, mode+str(level), b, 1831000000+j*100000+k*10000+i*1000+b*100, counts[j]


def audit(extra=()):
    old = prior.prior_seeds()
    for _,_,_,s,n in prior.cases():
        old.update(range(s,s+n))
    old.update(range(1829000000,1829001000))  # disposable pilot range
    prev.breakaway.check_seeds({phase:[(s,n) for _,_,_,s,n in cases(phase=='fit')]
                                for phase in ('fit','test')} | {'confirm':list(extra)},old)


def arms(panel,cell):
    if panel in TRAIN:
        return ('off','on')
    best = 'staff' if cell.startswith('deathmatch') else 'conceal'
    if panel=='duel':
        return ('control','conceal','staff','adaptive')
    if panel=='stairs':
        return ('control','follow','wait','pursue','adaptive')
    if panel in ('south','retreat'):
        return ('control',best,'adaptive') if best=='conceal' else ('control','adaptive')
    return ('control',best,'adaptive')


def schedule(panel,cell,first,count,model=None):
    level = int(cell.removeprefix('deathmatch').removeprefix('escape'))
    deep, dm = level!=1, cell.startswith('deathmatch')
    lineup,field,_ = prev.v8.fixtures(cell.replace('22','30'))
    actor = lineup['selective']
    kind = PANELS.get(panel,panel)
    rivals = {'pursuit':actor}
    if kind == 'field':
        rivals = {name:field[name] for name in FIELD}
    elif kind == 'south':
        rivals = {f'{r}/{p}':prev.blue.release('tri',deep,dm) for r,p in prev.v8.PROFILES}
    elif kind == 'stairs':
        profiles = list(prev.breakaway.RUNNERS)
        if panel=='stairs':
            profiles += ['extended','depleted']
        rivals = dict.fromkeys(profiles,actor)
    elif kind in ('recovery','reactive'):
        rivals = {'shover' if kind=='recovery' else 'mage':actor}
    games,nets = pivot.schedule(first,count,dict.fromkeys(arms(panel,cell),actor),rivals,deep,dm)
    for g in games:
        arm=g['candidate']
        spec=dict(panel='duel' if kind=='field' else kind, technique=arm)
        if panel in TRAIN:
            on = arm=='on'
            spec.update(technique='control', successor=dict(
                step=ON if on and kind in ('south','retreat') else OFF,
                stairs=ON if on and kind=='stairs' else OFF,
                delay=on and kind=='duel'))
        elif arm in ('adaptive','wait','pursue'):
            if model is None:
                raise ValueError('A frozen policy is required')
            policy=dict(model)
            if arm!='adaptive':
                policy['stairs']=ON if arm=='pursue' else OFF
            spec.update(technique='control',successor=policy,alwaysFollow=arm=='pursue')
        if kind=='south':
            runner,prayer=g['rival'].split('/')
            g['breakaway']=dict(strategy='frontier',runner=runner,prayer=prayer)
        if kind=='retreat':
            spec['departure']=80
        if kind=='stairs':
            spec['departure']=dict(immediate=8,short=16,reactive=24,extended=56,depleted=88)[g['rival']]
        g.update(measureCombat=True,recordDamage=True,recordTimeout=True,encounter=spec,
                 gear=[dict(kit,studyLevel=level) for kit in g['gear']])
    return games,nets


def prefix(row,stop):
    # A never-set timer is recorded as 0 minus the worker's world clock.
    # Only that sentinel varies by prior fights. Keep all actual timers.
    frames=row['sample']['frames']
    normalized=[f[:4]+[None if f[k]==frames[0][k]-t else f[k] for k in (4,5)]+f[6:]
                for t,f in enumerate(frames[:stop])]
    return normalized,[[event for event in side if event[0]<stop] for side in row['landed']]


def pairs(raw):
    """Keep one decision record per matched continuation, independent of duration."""
    for panel,cell,_,first,n in cases(True):
        games,_ = schedule(panel,cell,first,n)
        off = {}
        key = 'climb' if panel in ('loss','dmLoss') else 'hold'
        with gzip.open(raw/f'{first}.gz') as src:
            for g,line in zip(games,src,strict=True):
                r=json.loads(line)
                i=r['side']
                ident=(r['seed'],i,r['rival'])
                if ident!=(g['seed'],g['side'],g['rival']) or r['arm']!=g['candidate']:
                    raise ValueError('Training schedule mismatch')
                if r['arm']=='off':
                    off[ident]=r
                    continue
                q=off.pop(ident)
                obs=r['policy'].get(key)
                if panel!='opening':
                    if q['policy'].get(key)!=obs:
                        raise ValueError('Divergent context')
                    stop=obs['tick']+1+(key=='climb') if obs else max(q['ticks'],r['ticks'])+1
                    if prefix(q,stop)!=prefix(r,stop):
                        raise ValueError('Divergent history')
                    if not obs and (q['outcome'],q['dead'],q['landed'])!=(r['outcome'],r['dead'],r['landed']):
                        raise ValueError('Changed before activation')
                def outcome(u):
                    return [int(u['dead'][1-i] and not u['dead'][i]),int(not u['dead'][i])]
                yield dict(panel=panel, seed=r['seed'], side=i, rival=r['rival'], state=obs,
                           off=outcome(q), on=outcome(r))
        if off:
            raise ValueError('Incomplete training pairs')


def fit(records):
    """Select low-capacity decisions by paired terminal return. Ties favour simpler rules."""
    def select(panels,options):
        subset=[r for r in records if r['panel'] in panels]
        def utility(r,arm):
            w,alive=r[arm]
            return 5*w + (0 if r['panel'] in ('opening','dmLoss') else 4*alive)
        def benefit(rule):
            return sum(utility(r,'on')-utility(r,'off') for r in subset
                       if r['panel']=='opening' or (r['state'] and
                       ((r['state'][rule['key']] < rule['min'])==rule['below'])))
        return max(options,key=benefit)
    delay=sum(r['on'][0]-r['off'][0] for r in records if r['panel']=='opening')>0
    steps=[OFF,ON]
    for key,values in dict(gap=[3,5,7],tick=[24,60,100],protection=[32],enemy=[30,55],reserve=[70,100]).items():
        steps.extend(dict(key=key,min=x,below=b) for x in values for b in (False,True))
    # Gate the first stair loss by remaining HP including food and enforce
    # the per-crossing survival floor separately in the client.
    stairs=[OFF]+[dict(key='reserve',min=x,below=False) for x in range(40,141,5)]
    return dict(delay=delay, step=select(('flight','late'),steps),stairs=select(('loss','dmLoss'),stairs))


def train(raw,folder):
    rows=list(pairs(raw))
    model=fit(rows)
    folder.mkdir(exist_ok=True,parents=True)
    (folder/'training.json.gz').write_bytes(gzip.compress(json.dumps(rows,separators=(',',':')).encode(),mtime=0))
    (folder/'policy.json').write_text(json.dumps(model,indent=2)+'\n')
    print(len(rows),'training pairs',model,flush=True)


def frozen(folder=BASE):
    model=json.loads((folder/'policy.json').read_text())
    rows=json.loads(gzip.decompress((folder/'training.json.gz').read_bytes()))
    if model!=fit(rows):
        raise ValueError('Training does not reproduce policy')
    return model


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage',choices=('train','score'))
    parser.add_argument('raw',type=Path)
    parser.add_argument('--model',type=Path,default=BASE)
    parser.add_argument('--jobs',type=int,choices=range(1,7),default=5)
    parser.add_argument('--panel',choices=COUNTS)
    args=parser.parse_args()
    audit()
    folder=args.raw.resolve()
    if args.stage=='train':
        prior.run_blocks(folder,args.jobs,None,lambda:cases(True),schedule)
        train(folder,args.model)
    else:
        model=frozen(args.model)
        prior.run_blocks(folder,args.jobs,args.panel,cases,lambda *a:schedule(*a,model))
