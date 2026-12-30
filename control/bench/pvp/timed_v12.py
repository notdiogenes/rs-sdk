"""Qualify the frozen Timed controller with actual Ancient staves on both ice fighters."""
import argparse
import gzip
import json
from pathlib import Path

import dm_pressure as trial
from dm_pressure import MODELS, bt, common, ix, released, standard

BASE = trial.BASE.parent/'timed-v12'
TIMED = json.loads((trial.BASE/'confirm/policies.json').read_text())['timed']
STAFF = 4675
PILOT = bt.blocks(2147000000,4)
PANELS = {
    'arena': bt.blocks(2147100000,256),
    'field': bt.blocks(2147200000,32),
    'direct': bt.blocks(2147300000,128),
    'south': bt.blocks(2147400000,16,ix.CELLS[::2]),
}


def audit(extra=()):
    import wilderness_referee as previous
    previous.audit([bt.blocks(2145800000,128), *released.PANELS.values(),
                    *(s for _,s,_ in trial.SCREENS),trial.VALID,trial.TEST,trial.TUNE,trial.RETEST,
                    PILOT,*PANELS.values(),*extra])
    if TIMED['escape']!=MODELS['escape'] or TIMED['deathmatch']!=trial.contact(4,bait=5,staffTicks=3,under=True):
        raise ValueError('Timed differs from the frozen finalist')


def schedule(panel,cell,seed,n,*,candidate=TIMED,compare=False):
    # Frozen Timed is a diagnostic control on matching Deathmatch starts only.
    extra = dict(prior=TIMED) if compare and cell.startswith('deathmatch') else {}
    if panel=='arena':
        games,nets = trial.match(dict(**extra,timed=candidate),cell,seed,n)
    else:
        arms = dict(v9=ix.V9,**{k:p[cell[:-2]] for k,p in extra.items()},timed=candidate[cell[:-2]])
        games,nets = ix.schedule(panel,cell,seed,n,arms)
    for g in games:
        enc = g['encounter']
        enc['recordResources'] = True
        # A kit dictionary can be shared across seats and many matches.
        kits = list(g['gear'])
        for side,key in ((g['side'],'successor'),(1-g['side'],'rivalPolicy')):
            policy = enc.get(key)
            if policy and policy['pressure'].get('ice'):
                kits[side] = dict(kits[side],spare=STAFF)
        g['gear'] = kits
    return games,nets


def run(folder,jobs,*,panels=PANELS,**options):
    for panel,design in panels.items():
        path,games = bt.batch(folder/panel,panel,design,lambda *a:schedule(panel,*a,**options),jobs)
        print('Completed',panel,len(games),path,flush=True)


def expected_gear(game,kit):
    ice = dict(kit,spare=STAFF)
    kits = [kit,kit]
    if game['candidate']!='v9':
        kits[game['side']] = ice
    if game['rival']=='frozen':
        kits[1-game['side']] = ice
    return kits


def extract(folder,panel,*,panels=PANELS,candidate=TIMED,compare=False,record=None):
    design = panels[panel]
    cells = {s+j:c for c,s,n in design for j in range(n)}
    rivals = {g['rival'] for g in schedule(panel,design[0][0],1,1)[0]}
    roster = {m:dict(dict.fromkeys(rivals,ix.V9),**trial.RIVALS[m],
                     v9=ix.V9,control=MODELS[m],prior=TIMED[m],timed=candidate[m]) for m in MODELS}

    def annotate(raw):
        mode = cells[raw['seed']][:-2]
        plan = roster[mode][raw['arm']]['pressure'] if raw['arm']!='v9' else dict(reversal=None)
        frames = raw['sample']['frames']
        casts = [h for h in raw['rolls'] if h['side']==raw['side'] and h['style']=='barrage']
        armed = sum(frames[h['tick']+1][6]==STAFF for h in casts)
        if armed!=len(casts) or (raw['arm']=='v9' and armed):
            raise ValueError(('Unexpected casting staff',raw['seed'],armed,len(casts)))
        return dict(released.referee.annotate(raw,plan),covered=trial.coverage(raw),ancientRolls=armed,
                    **(record(frames,casts) if record else {}))

    path = folder/panel/f'{design[0][1]}.gz'
    rows = released.historical.ref.extract(path,roster,design=design,arms=('control','v9','prior','timed'),
                                         control=None,challengers=(),annotate=annotate)
    for r in rows:
        r['panel'] = panel
    return rows


def check(rows,panel,*,panels=PANELS,**options):
    design = panels[panel]
    standard.check(rows,panel,design,None,schedule=lambda _,*a:schedule(*a,**options),
                   tracked=('control','prior','timed'),expected_gear=expected_gear)
    cells = {s+j:c for c,s,n in design for j in range(n)}
    pending = {}
    for r in rows:
        key = r['seed'],r['side'],r['rival']
        if (r['cell']!=cells[r['seed']] or not 0<=r['covered']<=r['ticks'] or
            not 0<=r['stepOut']<=r['moves']<=r['ticks'] or r['outsideDamage']>r['dealt'] or
            r['outsideTaken']>r['taken'] or r['mutual'] and (not r['dead'] or r['win']) or
            r['ancientRolls']!=(0 if r['arm']=='v9' else r['outMagic']) or
            r['utility']!=5*r['win']+4*int(r['cell'].startswith('escape') and not r['dead'])):
            raise ValueError(('Invalid outcome',key))
        if panel=='arena' and r['cell'].startswith('escape'):
            if r['arm']=='control':
                pending[key] = dict(r,arm='timed')
            elif pending.pop(key)!=r:
                raise ValueError(('Changed Escape policy',key))
    if pending:
        raise ValueError('Missing Escape pair')


def groups(rows,_):
    panel = rows[0]['panel']
    baseline = 'control' if panel=='arena' else 'v9'
    for cell in (*MODELS,*ix.CELLS):
        section = [r for r in rows if r['cell'].startswith(cell)]
        if not section:
            continue
        rivals = sorted({r['rival'] for r in section})
        for foe in ('all',*(rivals if len(rivals)>1 else [])):
            subset = [r for r in section if foe=='all' or r['rival']==foe]
            arms = (baseline,'prior','timed') if any(r['arm']=='prior' for r in subset) else (baseline,'timed')
            yield panel,cell,foe,subset,arms


def qualify(scores,rows):
    def legacy(data):
        return [dict(r,arm='fixed' if r['arm']=='timed' else r['arm'])
                for r in data if r['panel']!='arena']
    historical = released.historical.qualify(legacy(scores),legacy(rows))
    decisions = []
    for foe in trial.RIVALS['deathmatch']:
        for mode in ('all','deathmatch','escape'):
            part = [r for r in rows if r['panel']=='arena' and r['rival']==foe and
                    r['arm']=='timed' and (mode=='all' or r['cell'].startswith(mode))]
            wins = sum(r['win'] for r in part)
            decisions.append(dict(rival=foe,mode=mode,starts=len(part),wins=wins,
                                  majority=2*wins>len(part)))
    timeouts = sum(r['result']=='timeout' for r in rows)
    passed = historical['passed'] and not timeouts and all(
        r['majority'] for r in decisions if r['mode']!='escape')
    return dict(passed=passed,historical=historical,arena=decisions,timeouts=timeouts,
                starts=len(rows),ticks=sum(r['ticks'] for r in rows),
                seeds=len({r['seed'] for r in rows}),
                ancientRolls=sum(r['ancientRolls'] for r in rows),
                escapePairs=sum(r['panel']=='arena' and r['cell'].startswith('escape') and
                                r['arm']=='timed' for r in rows))


def report(folder=None):
    rows = []
    results = dict(scores=[],differences=[],paired=[])
    for panel in PANELS:
        filename = panel+'.csv.gz'
        part = extract(folder,panel) if folder else common.read(BASE,filename)
        check(part,panel)
        if folder:
            BASE.mkdir(exist_ok=True)
            (BASE/filename).write_bytes(gzip.compress(common.csv_bytes(part),mtime=0))
        print('Verified',panel,len(part),'fights',sum(r['ancientRolls'] for r in part),'Barrage rolls',flush=True)
        rows.extend(part)
        for name,table in trial.tables(part,{'timed':TIMED},groups_for=groups).items():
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
    if args.run:
        run(args.run,args.jobs)
    report(args.run or args.score)
