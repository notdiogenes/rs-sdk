"""Local full combat model qualification. Reversal equivalence precedes training."""
import gzip
import json
from pathlib import Path
import combat_model

import range_study as prior
from range_study import bt, ix, common, OLD

BASE = prior.BASE.parent/'full-combat'
PARITY = bt.blocks(2140000000,12)


def parity_games(c,s,n):
    policy = OLD[c[:-2]]
    games,nets = bt.games_for(c,s,n,dict(exported=policy),{
        'reversal':dict(rivalPolicy=policy),
        'turn':dict(panel='south',turnAt=15),
        'adaptive':dict(rivalPolicy=prior.prior.parent.opponents(c[:-2])['adaptive'])})
    for g in games:
        g['compareReversal'] = True
    return games,nets


def compare(raw, jobs):
    path,games = bt.batch(raw/'compare','compare',PARITY,parity_games,jobs)
    rows = []
    with gzip.open(path) as f:
        for g,r in zip(games,map(json.loads,f),strict=True):
            c = 'deathmatch' if g['gear'][0]['deathmatch'] else 'escape'
            rows.append(dict(cell=c+str(g['gear'][0]['studyLevel']),seed=r['seed'],side=r['side'],
                             rival=r['rival'],ticks=r['ticks'],result=r['outcome'],
                             **{k:v for k,v in r['sample']['parity'].items() if k!='ticks'}))
            if r['ticks']!=r['sample']['parity']['ticks']:
                raise ValueError('Incomplete parity replay')
    BASE.mkdir(exist_ok=True)
    (BASE/'parity.csv').write_bytes(common.csv_bytes(rows))
    print('Compared',len(rows),sum(r['ticks'] for r in rows),flush=True)

OPTIONS = ['reversal','contact','distance','control','burst']
SUPPORT = json.loads((BASE.parent/'breakout/policies.json').read_text())
PILOT = bt.blocks(2140100000,1)
FIT = bt.blocks(2140200000,6)
VALID = bt.blocks(2140300000,4)
TEST = bt.blocks(2141000000,12)
CROSS = bt.blocks(2141100000,12)
FIELD = bt.blocks(2141200000,8)
REACTIVE = bt.blocks(2141300000,20)
BLITZ = bt.blocks(2141400000,24)
DELAY = bt.blocks(2141500000,16)
PAIRS = dict(blade='bolt',bow='blitz',bolt='bow',blitz='switch',
             switch='blade',bare='low',low='bare')
PANELS = {'matched':TEST,'cross':CROSS,'champion':FIELD}


def kit(weapon,*stock,body=None,ammo=None,ancient=False,prayer=70,food=2):
    worn = {'3':weapon} if weapon else {}
    if body:
        worn.update({'4':body[0],'7':body[1]})
    if ammo:
        worn['13'] = ammo
    pack = list(map(list,stock)) + ([[385,food]] if food else [])
    return dict(worn=worn, pack=pack, ancient=ancient, prayer=prayer)


KITS = {
    'blade': ('melee',kit(1333,(1215,1))),
    'bow': ('ranged',kit(841,ammo=882)),
    'bolt': ('standard',kit(1205,(1381,1),(562,60))),
    'blitz': ('ancient',kit(4151,(4675,1),(560,120),(565,120),(555,180),(3387,1),(4093,1),body=(2503,2497),ancient=True)),
    'switch': ('hybrid',kit(811,(1333,1),(1381,1),(565,60),(554,420),(3387,1),(4093,1),body=(2503,2497))),
    'bare': ('bare',kit(None,prayer=0,food=0)),
    'low': ('standard',kit(1205,(1381,1),(562,2),food=1,prayer=4)),
}


def schedule(c,s,n,arms,field=False):
    mode = c[:-2]
    policy = OLD[mode]
    comparable = field in ('reactive','blitz')
    names = ['goondelf'] if comparable else ['bow'] if field=='delay' else KITS
    opponents = {name:dict(rivalPolicy=policy) for name in names}
    games,nets = bt.games_for(c,s,n,dict.fromkeys(arms,policy),opponents)
    for g in games:
        name = g['rival']
        if comparable:
            gear = dict(worn=ix.GOONDELF['worn'],prayer=70,ancient=True,
                        pack=[[385,2],[2415,1],[3387,1],[4093,1],[565,400],[560,800],[555,1200]])
        else:
            gear = KITS[name][1]
        opts = dict(defender=gear,rival='reversal',policy=arms[g['candidate']][mode])
        if g['candidate']=='support':
            opts['support'] = SUPPORT[mode]
        if comparable:
            opts['allowArea'] = g['candidate']=='arena'
            if g['candidate']=='single':
                opts['forceTranslation'] = True
        elif field=='delay':
            opts['attacker'] = KITS['blitz'][1]
            opts['pairedHit'] = g['candidate']=='paired'
        elif field=='cross':
            opts['attacker'] = KITS[PAIRS[name]][1]
        elif not field:
            opts['attacker'] = gear
        g['mixed'] = opts
    return games,nets


def batch(folder,stage,spec,arms,jobs,field=False):
    return bt.batch(folder/stage,stage,spec,lambda *a:schedule(*a,arms,field),jobs)


def constant(name):
    return {mode:name for mode in prior.MODES}


def pilot(folder):
    return batch(folder,'pilot',PILOT,dict(support=constant('reversal'),burst=constant('burst')),1)



def records(path,games,stage):
    with gzip.open(path) as src:
        for g,r in zip(games,map(json.loads,src),strict=True):
            seat = g['side']
            kit = g['gear'][0]
            mode = 'deathmatch' if kit['deathmatch'] else 'escape'
            cell = mode+str(kit['studyLevel'])
            sample = r['sample']
            actions = sample['full']
            frames = sample['frames']
            n = r['ticks']
            a,b = frames[0],frames[-1]
            if (g['safety'] != g.get('mixed', {}).get('safety', 50) or not 0 <= g['safety'] <= 100 or (r['seed'],r['side'],r['arm'],r['rival'])!=
                    (g['seed'],seat,g['candidate'],g['rival']) or len(frames)!=n+1 or
                    b[16:20:2]!=r['hp'][::1-2*seat] or a[16]!=99 or a[18]!=99 or
                    (r['outcome'] not in ('ko','draw','exit','timeout') and
                     not (r['outcome']=='logout' and g['mixed'].get('verifyEscape'))) or
                    any(r['dead'])!=(r['outcome']=='ko')):
                raise ValueError('Mismatched start or incomplete ledger')
            own,foe = r['dead'][::1-2*seat]
            landed,incoming = r['landed'][::1-2*seat]
            given,taken = (sum(d for _,d in hits) for hits in (landed,incoming))
            us = [x for x in r['rolls'] if x['side']==seat]
            them = [x for x in r['rolls'] if x['side']!=seat]
            times = {x['tick'] for x in us}
            contact = actions['contact']
            # Fraction of all ticks covered by the first five ticks after a server attack.
            coverage = len({t for u in times for t in range(u,min(n,u+5))})
            win = int(foe and not own)
            stock = b[16]+20*b[17]
            rival = b[18]+20*b[19]
            yield dict(panel=stage,cell=cell,seed=r['seed'],side=seat,arm=r['arm'],rival=r['rival'],
                       result=r['outcome'],ticks=n,win=win,dead=int(own),mutual=int(own and foe),
                       utility=5*win+4*int(mode=='escape' and not own),dealt=given,taken=taken,
                       stock=stock,rivalStock=rival,endHP=b[16],rivalHP=b[18],meals=a[17]-b[17],
                       rivalMeals=a[19]-b[19],stranded=int(own and b[17]>0),prayer=a[20]-b[20],
                       endPrayer=b[20],energy=a[14]-b[14],incoming=len(them),attacks=len(us),
                       accurate=sum(x['accurate'] for x in us),protected=sum(x['protected'] for x in them),
                       intoPrayer=sum(x['protected'] for x in us),uptime=coverage,hits=len(landed),
                       incomingHits=len(incoming),freeze=sum(f[22]>0 for f in frames),
                       specialRolls=sum(x['style']=='dagger' for x in us),
                       melee=sum(x['style'] in ('melee','dagger') for x in us),
                       ranged=sum(x['style']=='ranged' for x in us),
                       magic=sum(x['style'] not in ('melee','dagger','ranged') for x in us),
                       firstRoll=min(times,default=-1),firstIncoming=min((x['tick'] for x in them),default=-1),
                       beforeHit=int(any(t<contact for t in times)),
                       **actions)


def receipts(folder,stage,spec,arms,jobs,field=False):
    # Bound the size of each engine's retained replay arrays.
    parts = [[cell] for cell in spec] if stage in PANELS or stage=='fit' else [spec]
    rows = []
    for block in parts:
        raw = batch(folder,stage,block,arms,jobs,field)
        rows.extend(records(*raw,stage))
    (BASE/(stage+'.csv.gz')).write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    print(stage,len(rows),sum(r['ticks'] for r in rows),flush=True)
    return rows


def learn(rows,trained=None):
    frozen = {}
    for mode in prior.MODES:
        table = frozen[mode] = {}
        for family in sorted({family for family,_ in KITS.values()}):
            subset = [r for r in rows if r['cell'][:-2]==mode and KITS[r['rival']][0]==family]
            def score(arm):
                starts = [r for r in subset if r['arm']==arm]
                if not starts:
                    raise ValueError('Missing arm')
                return -sum(r['result']=='timeout' for r in starts),sum(r['utility'] for r in starts)
            if trained is None:
                table[family] = max(OPTIONS,key=score)
            else:
                table[family] = trained[mode][family] if score('fitted')>score('reversal') else 'reversal'
    return frozen


TABLE = combat_model.TARGET.with_name('combat-options.ts')


def export(policy):
    return ('// Generated by control/bench/pvp/full_referee.py.\nexport default '+
            json.dumps(policy,indent=4)+' as const;\n')


def validation(folder,jobs):
    fitted = learn(common.read(BASE,'fit.csv.gz'))
    valid = receipts(folder,'validation',VALID,dict(reversal=constant('reversal'),fitted=fitted),jobs)
    policy = learn(valid,fitted)
    (BASE/'policy.json').write_text(json.dumps(policy,indent=2)+'\n')
    TABLE.write_text(export(policy))
    print('fit',fitted,'validated',policy,flush=True)


def test_arms():
    return dict(support=constant('reversal'),reversal=constant('reversal'),
                learned=json.loads((BASE/'policy.json').read_text()))


def holdout(folder,jobs):
    arms = test_arms()
    for name,spec in PANELS.items():
        receipts(folder,name,spec,arms,jobs,dict(matched=False,cross='cross',champion=True)[name])


def react_arms():
    return dict(support=constant('reversal'),single=test_arms()['learned'],arena=test_arms()['learned'])


def delay_arms():
    plan = test_arms()['learned']
    return dict(support=constant('reversal'),learned=plan,paired=plan)


def delay(folder,jobs):
    receipts(folder,'delay',DELAY,delay_arms(),jobs,'delay')


def blitz_arms():
    plan = test_arms()['learned']
    return dict(single=plan,arena=plan,blitz=plan)


def blitz(folder,jobs):
    receipts(folder,'blitz',BLITZ,blitz_arms(),jobs,'blitz')


def reactive(folder,jobs):
    receipts(folder,'reactive',REACTIVE,react_arms(),jobs,'reactive')


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path,help='New scratch directory for the raw lockstep output')
    parser.add_argument('--jobs',type=int,choices=[1,2,3],default=3)
    args = parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    compare(args.output,args.jobs)
    receipts(args.output,'fit',FIT,{n:constant(n) for n in OPTIONS},args.jobs)
    validation(args.output,args.jobs)
    holdout(args.output,args.jobs)
    reactive(args.output,args.jobs)
    blitz(args.output,args.jobs)
    delay(args.output,args.jobs)
