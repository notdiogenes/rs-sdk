"""Learn a close-range response for Timed before rerunning the original release gates."""
import argparse
import gzip
import json
from pathlib import Path

import timed_v12 as old
from timed_v12 import STAFF, bt, common, ix, trial

BASE = old.BASE.parent/'timed-close'
FIT = bt.blocks(2147410000,12,trial.DM)
VALID = bt.blocks(2147420000,32,trial.DM)
PANELS = {
    'arena': bt.blocks(2147430000,256),
    'field': bt.blocks(2147440000,32),
    'direct': bt.blocks(2147450000,128),
    'south': bt.blocks(2147460000,16,ix.CELLS[::2]),
}
FIELD = ('frontier','reaper','redDM','redEscape')


def candidates():
    def option(guard=4,display=3,window=0,cycle=7):
        return trial.contact(guard,displayTicks=display,bait=5,staffTicks=3,under=True,
                             counter=dict(guard=cycle),**(dict(switchTicks=window) if window else {}))
    return dict(original=old.TIMED['deathmatch'], quick=option(2,cycle=2),
                three=option(3,cycle=3), snap=option(window=1), pair=option(window=2),
                brief=option(display=1,window=2), show=option(display=2,window=2),
                fast=option(3,window=2),cycle=option(cycle=2))


def fixtures(c,s,n,pool):
    # Sample distinct field behaviours, avoiding six copies of the same melee opening.
    field,nets = ix.schedule('field',c,s,n,pool)
    games = [g for g in field if g['rival'] in FIELD]
    arena,other = trial.schedule(c,s,n,pool)
    games.extend(arena)
    nets.update(other)
    for g in games:
        g['encounter']['recordResources'] = True
        g['gear'] = [dict(k,spare=STAFF) if side==g['side'] or g['rival']=='frozen' else k
                     for side,k in enumerate(g['gear'])]
    return games,nets


def development(folder,name,design,pool,jobs):
    filename = name+'.csv.gz'
    if folder:
        path,games = bt.batch(folder/name,name,design,lambda *a:fixtures(*a,pool),jobs)
        rows = [{k:v for k,v in r.items() if not k.startswith('opp')}
                for r in trial.ice.measure(path,games)]
        BASE.mkdir(exist_ok=True)
        (BASE/filename).write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    else:
        rows = common.read(BASE,filename)
    games = (g for spec in design for g in fixtures(*spec,pool)[0])
    for r,g in zip(rows,games,strict=True):
        if (r['arm'],r['seed'],r['side'],r['rival'])!=(g['candidate'],g['seed'],g['side'],g['rival']):
            raise ValueError('Development mismatch')
    return rows


def scores(rows,pool):
    groups = {'field':FIELD,'arena':tuple(trial.RIVALS['deathmatch'])}
    board = {}
    for section,foes in groups.items():
        data = [r for r in rows if r['rival'] in foes]
        board[section] = {s['arm']:s for s in trial.rank(data,pool)}
    result = []
    for arm in pool:
        field,arena = (board[k][arm] for k in groups)
        result.append(dict(arm=arm,fieldWins=field['wins'],fieldStarts=field['starts'],
                           fieldSpells=field['magicAttempts'],fieldDps=field['dps'],
                           fieldNet=field['netReserve'],arenaWins=arena['wins'],arenaStarts=arena['starts'],
                           arenaDps=arena['dps'],arenaNet=arena['netReserve'],
                           timeouts=arena['timeouts']+field['timeouts'],
                           reward=round((field['value']+arena['value'])/2,6)))
    return sorted(result,key=lambda r:(r['timeouts'],-r['reward']))


def finalists(board):
    pool = candidates()
    # Require an actual change in casting against the historical field.
    base = next(s for s in board if s['arm']=='original')
    keep = [s['arm'] for s in board if s['fieldSpells']>base['fieldSpells'] and not s['timeouts']]
    return {k:pool[k] for k in ['original',*keep[:3]]}


def train(folder=None,jobs=1):
    pool = candidates()
    fit = scores(development(folder,'fit',FIT,pool,jobs),pool)
    final = finalists(fit)
    valid = scores(development(folder,'valid',VALID,final,jobs),final)
    base = next(r for r in valid if r['arm']=='original')
    selected = next(r for r in valid if not r['timeouts'] and r['fieldWins']>=base['fieldWins']
                    and r['fieldSpells']>base['fieldSpells'])
    print('Frozen candidate',selected,flush=True)
    policy = dict(old.TIMED,deathmatch=final[selected['arm']])
    if policy['escape']!=old.MODELS['escape']:
        raise ValueError('Escape must remain unchanged')
    table = [dict(stage=stage,**r) for stage,board in [('fit',fit),('valid',valid)] for r in board]
    ix.write_or_check(BASE/'selection.csv',common.csv_bytes(table),bool(folder))
    ix.write_or_check(BASE/'policies.json',(json.dumps(policy,indent=2)+'\n').encode(),bool(folder))
    return policy


def casting(frames,casts):
    # Tick t holds decision-time coordinates and visible overhead. Protection
    # comes from the actual roll and may differ from the observed overhead.
    def adjacent(f):
        return max(abs(f[0]-f[2]),abs(f[1]-f[3]))==1
    contact = [h for h in casts if adjacent(frames[h['tick']])]
    window = [h for h in contact if (t:=h['tick'])>0 and adjacent(frames[t-1])
              and frames[t-1][7]==32 and frames[t][7]==8]
    counts = {}
    for name,rolls in [('contact',contact),('window',window)]:
        counts[name+'Rolls'] = len(rolls)
        counts[name+'Protected'] = sum(h['protected'] for h in rolls)
        counts[name+'Accurate'] = sum(h['accurate'] for h in rolls)
    return counts


def audit():
    old.audit([FIT,VALID,*PANELS.values()])


def qualify(scores,rows):
    # Keep the v12 qualification sample fixed. Prior Timed is a paired diagnostic.
    result = old.qualify([s for s in scores if s['arm']!='prior'],[r for r in rows if r['arm']!='prior'])
    controls = [r for r in rows if r['arm']=='prior']
    result['prior'] = dict(starts=len(controls),ticks=sum(r['ticks'] for r in controls),
                           timeouts=sum(r['result']=='timeout' for r in controls))
    return result


def analyze(panel,policy,folder=None):
    options = dict(panels=PANELS,candidate=policy,compare=True)
    filename = panel+'.csv.gz'
    part = old.extract(folder,panel,record=casting,**options) if folder else common.read(BASE,filename)
    old.check(part,panel,**options)
    for r in part:
        if not (0<=r['windowRolls']<=r['contactRolls']<=r['ancientRolls'] and
                all(0<=r['window'+k]<=r['contact'+k]<=r['contactRolls'] and
                    r['window'+k]<=r['windowRolls'] for k in ('Protected','Accurate'))):
            raise ValueError('Invalid contact count')
    if folder:
        (BASE/filename).write_bytes(gzip.compress(common.csv_bytes(part),mtime=0))
    print('Verified',panel,len(part),'starts',sum(r['ancientRolls'] for r in part),'Barrage rolls',flush=True)
    casts = []
    for _,cell,foe,group,arms in old.groups(part,None):
        for arm in arms:
            subset = [r for r in group if r['arm']==arm]
            totals = {k:sum(r[k] for r in subset) for k in ['win','ancientRolls',*casting([],[])]}
            casts.append(dict(panel=panel,cell=cell,rival=foe,arm=arm,starts=len(subset),**totals))
            if foe=='all' and cell in ix.CELLS:
                print(cell,arm,totals,flush=True)
    return part,dict(casting=casts,**trial.tables(part,{'timed':policy},groups_for=old.groups))


def report(policy,folder=None,wait=None):
    rows = []
    results = dict(scores=[],differences=[],paired=[],casting=[])
    for panel in PANELS:
        if wait:
            wait(panel)
        part,tables = analyze(panel,policy,folder)
        rows.extend(part)
        for name,table in tables.items():
            results[name].extend(table)
    result = qualify(results['scores'],rows)
    for name,table in results.items():
        ix.write_or_check(BASE/f'{name}.csv',common.csv_bytes(table),bool(folder))
    ix.write_or_check(BASE/'qualification.json',(json.dumps(result,indent=2)+'\n').encode(),bool(folder))
    print(result,flush=True)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--run',type=Path,help='Run new fights into a scratch directory')
    source.add_argument('--score',type=Path,help='Rescore a completed local run')
    parser.add_argument('--jobs',type=int,default=1)
    args = parser.parse_args()
    audit()
    policy = train(args.run or args.score,args.jobs)
    if args.run:
        old.run(args.run,args.jobs,panels=PANELS,candidate=policy,compare=True)
    report(policy,args.run or args.score)
