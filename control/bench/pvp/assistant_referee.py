"""Train and verify the Fleet Desk browser assistant in the local lockstep engine."""
import argparse
import csv
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import learn
from goondelf import TARGET
import reversal_study as old

HERE = Path(__file__).resolve().parent
BASE = HERE/'assistant'
POLICY = json.loads((HERE/'reversal/policies.json').read_text())
CELLS = old.ix.CELLS
TRAIN = old.bt.blocks(2090000000, 6)
VALIDATE = old.bt.blocks(2090100000, 10)
TEST = old.bt.blocks(2091000000, 48)
INTERRUPT = old.bt.blocks(2091100000, 4)
DEFAULT = dict(eat=48,overhead='distance',boost=False,swap=False)
KITS = dict(whip={}, rune=dict(weapon=1333), ranged=dict(weapon=811),
            hybrid=dict(darts=100), wave=dict(weapon=1387,robes=True,spell='wave'),
            blitz=dict(weapon=4675,robes=True,spell='ice'),
            depleted=dict(food=1,hp=64,prayer=6,darts=3),
            dry=dict(weapon=4675,food=0,prayer=0,spell='dry',robes=True),
            skilling=dict(bare=True,weapon=1351,food=1),
            unarmed=dict(bare=True,weapon=-1,food=0,hp=72))


def fixture(kit):
    return dict(dict(kit=kit,weapon=4151,food=2,hp=99,prayer=70,spell='',bare=False,robes=False,darts=0),**KITS[kit])


def games(blocks, arms, interrupt=False, opponent='reversal', kits=KITS, verify_escape=False):
    schedule, networks = [], {}
    # Both members of a comparison (including single-arm delay replays) need
    # the same collision map, even when the older policy never crosses west.
    wide = verify_escape and any(p.get('wideWest') for model in arms.get('escape', {}).values()
                                 for p in model.get('rescue', {}).values())
    for cell,first,n in blocks:
        rival = POLICY[cell[:-2]]['reversal']
        attacker = rival if opponent == 'reversal' else old.parent.opponents(cell[:-2])[opponent]
        chunk, nets = old.bt.games_for(cell,first,n,{'assistant':rival},{opponent:dict(rivalPolicy=attacker)})
        networks.update({cell+k:v for k,v in nets.items()})
        for g in chunk:
            del g['encounter']['successor']
            g['agents'] = [cell+a for a in g['agents']]
            for kit in kits:
                for arm, plan in arms[cell[:-2]].items():
                    case = dict(fixture(kit),mode={'native':'observe','defence':'defend'}.get(arm,'retaliate'),plan=plan)
                    if verify_escape and cell.startswith('escape'):
                        case['verifyEscape'] = True
                        if wide:
                            case['wideMap'] = True
                    if interrupt:
                        case['stop'] = (0,3,8,15)[g['seed']-first]
                    schedule.append(dict(g,cell=cell,candidate=arm,assistant=case))
    return schedule,networks


PLANS = dict(fixed=DEFAULT, late=dict(DEFAULT,eat=32,boost=True),
             early=dict(DEFAULT,eat=64,boost=True), read=dict(DEFAULT,overhead='weapon',boost=True),
             switch=dict(DEFAULT,overhead='weapon',boost=True,swap=True),
             pressure=dict(DEFAULT,boost=True,swap=True), antiIce=dict(DEFAULT,overhead='magic',swap=True,boost=True))
MODES = ('escape','deathmatch')


def play(path, blocks, arms, jobs, interrupt=False, opponent='reversal', kits=KITS, verify_escape=False):
    schedule, nets = games(blocks,arms,interrupt,opponent,kits,verify_escape)
    play_schedule(path, schedule, nets, jobs)


def play_schedule(path, schedule, nets, jobs):
    path.mkdir(exist_ok=False,parents=True)
    with gzip.open(path/'ledger.gz','wt',compresslevel=1) as out:
        for offset in range(0,len(schedule),240*jobs):
            part = schedule[offset:offset+240*jobs]
            with TemporaryDirectory(dir=path) as folder:
                dest = Path(folder)/str(offset)
                try:
                    learn.simulate(dest,part,jobs,nets)
                except Exception:
                    for log in dest.glob('*/engine.log'):
                        if not (log.parent/'result.json').exists():
                            print(log.read_text()[-1800:])
                    raise
                for g,r in zip(part,learn.load(dest,part,mobile=True),strict=True):
                    if g['gear']!=r['gear'] or g['safety']!=50 or not r['assistant']:
                        raise ValueError('Fixture mismatch')
                    row = {k:r[k] for k in ('assistant','hp','dead','outcome','ticks','seed','landed','poison')}
                    row.update(rolls=r['audit']['rolls'],meals=r['audit']['meals'],cell=g['cell'],
                               arm=g['candidate'],kit=g['assistant']['kit'],side=g['side'])
                    out.write(json.dumps(row,separators=(',',':'))+'\n')


def rows(path):
    with gzip.open(path/'ledger.gz') as f:
        yield from map(json.loads,f)


def compact(r):
    i = r['side']
    a = r['assistant']
    f = a['frames']
    end = f[-1]
    out,inc = r['landed'][::1-2*i]
    dead,other = r['dead'][::1-2*i]
    return dict(cell=r['cell'],arm=r['arm'],kit=r['kit'],seed=r['seed'],side=i,ticks=r['ticks'],
                win=int(other and not dead),dead=int(dead),mutual=int(dead and other),result=r['outcome'],
                damage=sum(d for _,d in out),taken=sum(d for _,d in inc),meals=f[0][4]-end[4],
                stock=end[12]+20*end[4]-end[13]-20*end[7],skull=int(any(x[3] for x in f)),
                first=int(not r['rolls'] or r['rolls'][0]['side']==i),
                post=sum(t>=a['stopped']>=0 for t,_ in a['commands']))


def rank(source,mode,arms):
    group = [dict(r,utility=5*r['win']+4*(mode=='escape' and not r['dead'])) for r in source]
    return old.parent.rank(group,mode,arms)


def validation(data):
    choices = {}
    for m in MODES:
        board = rank(data,m,PLANS)
        candidates = {r['arm']:PLANS[r['arm']] for r in board[:2]}
        candidates['fixed'] = DEFAULT
        best = PLANS[board[0]['arm']]
        if m == 'escape':
            for hp in (45,85,115):
                candidates['south'+str(hp)] = dict(best,retreat=hp)
        else:
            candidates['guard'] = dict(best,overhead='distance',eat=65)
            candidates['armour'] = dict(best,overhead='weapon',eat=62,boost=True,swap=False)
        choices[m] = candidates
    return choices

SPECIALIZE = old.bt.blocks(2090300000,12)
GROUP = dict(whip='melee', rune='melee', ranged='ranged', hybrid='switch', wave='spell',
             blitz='spell', depleted='depleted', dry='depleted', skilling='other', unarmed='depleted')


def specialize(data, candidates):
    plans = {}
    for m in MODES:
        lead = rank(data,m,candidates[m])[0]['arm']
        best = candidates[m][lead]
        close = dict(DEFAULT,overhead='close',boost=True,eat=64)
        plans[m] = dict(pooled=best,close=close,anchor=dict(close,overhead='melee'),
                        swap=dict(close,swap=True),patient=dict(close,eat=40))
    return plans


WHIP = old.bt.blocks(2091200000,16)


def audit(extra=()):
    prior=old.prior
    old.ct.audit((prior.prev.TEST, [('escape22',2050000000,5)], prior.study.TEST,
                  prior.rapid.TEST_STAIRS, prior.TEST, *prior.LEGACY.values(),
                  old.parent.FIT,old.parent.VALID,old.parent.FIELD,old.parent.TEST,*old.parent.GATE.values(),
                  old.FIT,old.VALID,old.HOLD,old.TEST,old.FIELD,old.DIRECT,old.TURNS,*old.GATE.values(),
                  TRAIN,VALIDATE,SPECIALIZE,TEST,INTERRUPT,WHIP, [('escape30',2090200000,1)],*extra))


def choose(data,plans):
    result,board = {},[]
    for mode in MODES:
        model = dict(fallback=plans[mode]['pooled'],byKit={})
        for group in sorted(set(GROUP.values())):
            relevant = [r for r in data if GROUP[r['kit']]==group]
            ranking = rank(relevant,mode,plans[mode])
            # Prefer the pooled policy whenever the observed values tie.
            best = min(ranking,key=lambda r:(r['timeouts'],-r['value'],r['arm']!='pooled'))
            model['byKit'][group] = plans[mode][best['arm']]
            board.extend(dict(group=group,selected=int(r is best),**r) for r in ranking)
        result[mode] = model
    return result,board


def train(raw,jobs):
    candidates = dict.fromkeys(MODES,PLANS)
    evidence = {}
    for stage,spec in [('fit',TRAIN),('val',VALIDATE),('adapt',SPECIALIZE)]:
        path = raw/('assist-'+stage)
        if not path.exists():
            play(path,spec,candidates,jobs)
        data = []
        for r,g in zip(rows(path),games(spec,candidates)[0],strict=True):
            check(r,g)
            data.append(compact(r))
        evidence[stage]=data
        if stage=='fit':
            candidates=validation(data)
        elif stage=='val':
            candidates=specialize(data,candidates)
    return evidence,choose(evidence['adapt'],candidates)


def check(r,g):
    s=g['assistant']
    f=r['assistant']['frames']
    i=r['side']
    if ((r['arm'],r['cell'],i,r['seed'],r['kit'])!=(g['candidate'],g['cell'],g['side'],g['seed'],s['kit'])
        or g['safety']!=50 or len(f)!=r['ticks']+1 or f[0][4:9]!=[s['food'],s['prayer'],s['weapon'],2,70]
        or f[0][12:14]!=[s['hp'],99] or f[-1][12:14]!=r['hp'][::1-2*i] or
        r['outcome'] not in ('ko','draw','exit','timeout','logout') or any(r['poison']) or
        len(r['meals'])!=s['food']-f[-1][4] or any(a['tick']>=r['ticks'] for a in r['rolls'])):
        raise ValueError(('Bad assistant receipt',r['seed'],r['kit'],r['arm'],f[0],f[-1]))
    a=r['assistant']
    stop=s.get('stop',-1)
    if (a['stopped']!=(stop if stop<r['ticks'] else -1) or
        (s['mode']=='observe' and a['commands']) or
        any(set(cmd) not in ({'pray'},{'eat','id'},{'equip','slot'},{'walk'}) or
            (s['mode']=='defend' and ('walk' in cmd or 'equip' in cmd)) or
            not any(x[0] for x in f[:t+1]) for t,cmd in a['commands'])):
        raise ValueError(('Unexpected command',r['seed'],r['arm']))


def benchmark(models):
    arms = {m:dict(native=models[m],defence=models[m],pooled=models[m]['fallback'],assistant=models[m]) for m in MODES}
    yield 'reversal',TEST,arms,False,'reversal'
    yield 'whipOnly',WHIP,arms,False,'whipOnly'
    yield 'stop',INTERRUPT,{m:dict(assistant=models[m]) for m in MODES},True,'reversal'



def measure(raw,panel):
    r = compact(raw)
    a,i = raw['assistant'],raw['side']
    f = a['frames']
    e = f[-1]
    commands = a['commands']
    out,inc = raw['landed'][::1-2*i]
    outgoing,incoming = [[a for a in raw['rolls'] if a['side']==side] for side in (i,1-i)]
    first_hit = next((t for t,x in enumerate(f) if x[0]),-1)
    first = next((t for t,x in enumerate(f) if x[2]),-1)
    ticks=r['ticks']
    r.update(panel=panel,trigger=int(first>=0),received=int(first_hit>=0),latency=first-first_hit if first>=0 else 0,
             respond=int(bool(outgoing)),delay=outgoing[0]['tick']-incoming[0]['tick'] if outgoing and incoming else 0,
             hits=len(out),hitsTaken=len(inc),attacks=len(outgoing),faced=len(incoming),
             hp=e[12],rivalHP=e[13],food=e[4],rivalFood=e[7],rivalMeals=2-e[7],
             initialHP=f[0][12],potential=f[0][12]+20*f[0][4],endReserve=e[12]+20*e[4],
             rivalReserve=e[13]+20*e[7],healed=sum(heal for _,heal in raw['meals']),
             points=e[5],rivalPrayer=e[8],spent=f[0][5]-e[5],rivalSpent=70-e[8],
             orders=len(commands),proposals=a['proposed'],prayers=sum('pray' in c for _,c in commands),
             changes=sum('equip' in c for _,c in commands),steps=sum('walk' in c for _,c in commands),
             stops=int(a['stopped']>=0),interrupted=int(a['stopped']>=0 and bool(commands)),
             at=a['stopped'],exit=int(e[14]<3520),rivalExit=int(e[15]<3520),
             late=max(0,ticks-30),lateOut=sum(d for t,d in out if t>30),
             lateIn=sum(d for t,d in inc if t>30),lateAttacks=sum(a['tick']>=30 for a in outgoing))
    for direction,attacks in (('out',outgoing),('in',incoming)):
        for style in ('Magic','Melee','Ranged'):
            rolls = [a for a in attacks if ('Magic' if a['style'] in ('blitz','barrage','wave') else a['style'].title())==style]
            r[direction+style]=len(rolls)
            r[direction+style+'Protected']=sum(a['protected'] for a in rolls)
            r[direction+style+'Accurate']=sum(a['accurate'] for a in rolls)
        for spell in ('blitz','barrage','wave'):
            r[direction+spell.title()]=sum(a['style']==spell for a in attacks)
    for name,col in [('own',10),('rival',11)]:
        on=[x[col]>=0 for x in f]
        holds=[j for j in range(1,len(f)) if on[j] and not on[j-1]]
        thaws=[j for j in range(1,len(f)) if not on[j] and on[j-1]]
        r[name+'Frozen']=int(bool(holds))
        r[name+'Holds']=len(holds)
        r[name+'Ticks']=sum(on[:-1])
        r[name+'Thaws']=len(thaws)
        r[name+'Again']=sum(any(t<k<=t+10 for k in holds) for t in thaws)
    r.update(heldOut=sum(d for t,d in out if f[t-1][11]>=0),
             heldIn=sum(d for t,d in inc if f[t-1][11]>=0),
             under=sum(x[9]==0 and x[11]>=0 for x in f[:-1]),
             rangedHold=sum(x[9]>1 and x[11]>=0 for x in f[:-1]),
             net=r['damage']-r['taken'],seen=int(any(x[1] for x in f)),
             firstSwing=int(bool(outgoing) and outgoing[0]['tick']<=incoming[0]['tick']) if incoming else 1,
             winFrozen=r['win']*r['rivalFrozen'])
    return r


def ratio(a,b):
    return a/b if b else None


def pct(a,b):
    return ratio(100*a,b)


def scores(batch):
    n=len(batch)
    def t(k):
        return sum(x[k] for x in batch)
    seconds=.4*t('ticks')
    late=.4*t('late')
    wins=t('win')
    survive=n-t('dead')
    utility = sum(r['win']+.8*(not r['dead'] and r['cell'].startswith('escape')) for r in batch)
    d=dict(starts=n,seeds=len(set(x['seed'] for x in batch)),wins=wins,deaths=t('dead'),mutual=t('mutual'),
           winPct=pct(wins,n),survivalPct=pct(survive,n),score=utility/n,meanTicks=t('ticks')/n,
           dps=t('damage')/seconds,vsTarget=t('damage')/seconds-TARGET,incomingDps=t('taken')/seconds,netDps=t('net')/seconds,
           damagePerAttack=ratio(t('damage'),t('attacks')),hitRateOut=pct(t('hits'),t('attacks')),
           hitRateIn=pct(t('hitsTaken'),t('faced')),attacksPerMinute=t('attacks')*60/seconds,
           outPerMeal=ratio(t('damage'),t('meals')),healEfficiencyPct=pct(t('healed'),20*t('meals')),
           damageTakenPct=pct(t('taken'),t('potential')),remainingPct=pct(t('endReserve'),t('potential')),
           damagePerPrayer=ratio(t('damage'),t('spent')),triggerPct=pct(t('trigger'),n),ticksToDetection=ratio(t('latency'),t('trigger')),
           respondedPct=pct(t('respond'),n),ticksToReply=ratio(t('delay'),t('respond')),
           lateDps=ratio(t('lateOut'),late),lateIncomingDps=ratio(t('lateIn'),late),
           lateNetDps=ratio(t('lateOut')-t('lateIn'),late),lateAttacksPerMinute=ratio(t('lateAttacks')*60,late),
           openingDps=ratio(t('damage')-t('lateOut'),seconds-late),lateStarts=sum(x['late']>0 for x in batch),
           freezeConversionPct=pct(t('winFrozen'),t('rivalFrozen')),heldDpsOut=ratio(t('heldOut'),.4*t('rivalTicks')),
           heldDpsIn=ratio(t('heldIn'),.4*t('rivalTicks')),heldNet=t('heldOut')-t('heldIn'),
           outRefreeze10Pct=pct(t('rivalAgain'),t('rivalThaws')),inRefreeze10Pct=pct(t('ownAgain'),t('ownThaws')))
    for key in ('first','firstSwing','skull','post','stops','interrupted','exit','rivalExit','orders','steps','prayers',
                'changes','proposals','ownFrozen','rivalFrozen','ownThaws','rivalThaws','ownHolds','rivalHolds'):
        d[key]=t(key)
    for result in ('ko','draw','logout','timeout'):
        d[result]=sum(x['result']==result for x in batch)
    for key in ('damage','taken','net','attacks','faced','hits','hitsTaken','meals','rivalMeals','healed','hp',
                'rivalHP','food','rivalFood','initialHP','potential','endReserve','rivalReserve','stock','points',
                'rivalPrayer','spent','rivalSpent','ownTicks','rivalTicks','under','rangedHold','heldOut','heldIn'):
        d[key]=t(key)/n
    for direction in ('out','in'):
        for style in ('Magic','Melee','Ranged'):
            name=direction+style
            d[name]=t(name)
            for metric in ('Protected','Accurate'):
                d[name+metric]=t(name+metric)
                d[name+metric+'Pct']=pct(t(name+metric),t(name))
        for spell in ('Blitz','Barrage','Wave'):
            d[direction+spell]=t(direction+spell)
    for i in (0,1):
        d['seat'+str(i)+'wins']=sum(x['win'] for x in batch if x['side']==i)
    return {k:round(v,6) if isinstance(v,float) else v for k,v in d.items()}


def evidence(name,spec,models,rival,interrupt,raw,*,kits=KITS,measure_fn=measure,verify_escape=False):
    path=raw/('assist-'+name)
    if not path.exists():
        raise FileNotFoundError(path)
    data=[]
    paired={}
    for r,g in zip(rows(path),games(spec,models,interrupt,rival,kits,verify_escape)[0],strict=True):
        check(r,g)
        # Up to first contact these seats must see the same start and attacker.
        f=r['assistant']['frames']
        contact=next((t for t,x in enumerate(f) if x[0]),len(f)-1)
        prefix=([x[:2]+x[3:10]+[max(-6,j) for j in x[10:12]]+x[12:] for x in f[:contact+1]],
                [a for a in r['rolls'] if a['tick']<contact])
        key=(r['seed'],r['side'],r['kit'])
        if paired.setdefault(key,prefix)!=prefix:
            raise ValueError(('Different before response',name,key))
        data.append(measure_fn(r,name))
    return data


def verify_schedule(data,blocks,arms,panel,kits=KITS):
    wanted=((cell,seed,side,kit,arm) for cell,start,n in blocks
            for seed in range(start,start+n) for side in (0,1) for kit in kits for arm in arms[cell[:-2]])
    for r,key in zip(data,wanted,strict=True):
        s=fixture(r['kit'])
        if ((r['cell'],r['seed'],r['side'],r['kit'],r['arm'])!=key or
            r['ticks']<=0 or r['win']+r['dead']!=int(r['result']=='ko') or
            r['meals'] not in range(s['food']+1) or r['first'] or r['skull'] or r['post']):
            raise ValueError(('Qualification violation',panel,key,r))
        if panel in ('fit','val','adapt'):
            continue
        if (r['panel']!=panel or r['firstSwing'] or r['initialHP']!=s['hp'] or
            r['food']+r['meals']!=s['food'] or r['rivalFood']+r['rivalMeals']!=2 or
            r['stock']!=r['hp']+20*r['food']-r['rivalHP']-20*r['rivalFood'] or
            r['net']!=r['damage']-r['taken'] or r['orders']!=r['prayers']+r['steps']+r['changes']+r['meals'] or
            r['outBarrage'] or (r['arm']=='native' and r['orders']) or
            (panel=='stop' and r['stops']!=int(r['ticks']>(0,3,8,15)[r['seed']%1000]))):
            raise ValueError(('Bad resource or safety ledger',panel,key,r))


def compare(data,score_fn=scores,extra_means=()):
    import numpy as np
    from collections import defaultdict
    table,delta,ci=[],[],[]
    groups=defaultdict(lambda:defaultdict(list))
    for r in data:
        if r['panel']=='stop':
            continue
        for cell in (r['cell'],r['cell'][:-2],'both'):
            for kit in (r['kit'],'all'):
                groups[r['panel'],cell,kit][r['arm']].append(r)
    rng=np.random.default_rng(209)
    for (rival,cell,kit),batches in groups.items():
        key=dict(rival=rival,cell=cell,kit=kit)
        score={arm:score_fn(batch) for arm,batch in batches.items()}
        for arm,s in score.items():
            table.append(dict(key,arm=arm,**s))
            if arm=='assistant':
                continue
            delta.append(dict(key,baseline=arm,**{k:round(score['assistant'][k]-v,6) if
                v is not None and score['assistant'][k] is not None else None for k,v in s.items()}))
        if kit!='all':
            continue
        # Keep every loadout and both seats for each seed together, stratified by cell.
        bycell=defaultdict(set)
        for row in batches['assistant']:
            bycell[row['cell']].add(row['seed'])
        seeds=[seed for block in bycell.values() for seed in sorted(block)]
        index={seed:i for i,seed in enumerate(seeds)}
        weights=np.concatenate([rng.multinomial(len(b),[1/len(b)]*len(b),size=5000) for b in bycell.values()],axis=1)
        estimates={}
        for arm,batch in batches.items():
            totals=np.zeros((len(index),7+len(extra_means)))
            for r in batch:
                totals[index[r['seed']]]+=[1,r['win'],1-r['dead'],r['damage'],r['taken'],.4*r['ticks'],r['stock'],
                                            *(r[field] for _,field in extra_means)]
            n,w,s,d,t,time,stock,*extra=(weights@totals).T
            estimates[arm]=dict(winPct=w*100/n,survivalPct=s*100/n,dps=d/time,incomingDps=t/time,
                                netDps=(d-t)/time,stock=stock/n)
            for (metric,_),values in zip(extra_means,extra,strict=True):
                estimates[arm][metric]=values*(100 if metric.endswith('Pct') else 1)/n
        for arm,values in estimates.items():
            if arm=='assistant':
                continue
            for metric,v in values.items():
                low,high=np.quantile(estimates['assistant'][metric]-v,[.025,.975])
                ci.append(dict(key,baseline=arm,metric=metric,
                    delta=round(score['assistant'][metric]-score[arm][metric],6),low=round(float(low),6),high=round(float(high),6)))
    return table,delta,ci


def write(file,content,create):
    path=BASE/file
    if create:
        path.write_bytes(content)
    elif path.read_bytes()!=content:
        raise ValueError('Scorecard changed '+str(file))


def csv_bytes(data):
    import io
    out=io.StringIO()
    writer=csv.DictWriter(out,fieldnames=list(data[0]),lineterminator='\n')
    writer.writeheader()
    writer.writerows(data)
    return out.getvalue().encode()


def receipts(file,data=None):
    if data is not None:
        (BASE/file).write_bytes(gzip.compress(csv_bytes(data),mtime=0))
        return data
    with gzip.open(BASE/file,'rt') as stream:
        return [{k:(v if k in ('arm','cell','panel','result','kit','stage') else int(v)) for k,v in record.items()}
                for record in csv.DictReader(stream)]


def verify(raw=None,jobs=5):
    create=raw is not None
    if create:
        BASE.mkdir(exist_ok=True)
        stages,_=train(raw,jobs)
        receipts('development.csv.gz',[dict(stage=stage,**r) for stage,rows in stages.items() for r in rows])
    development=receipts('development.csv.gz')
    design=dict.fromkeys(MODES,PLANS)
    board=[]
    for stage,spec in [('fit',TRAIN),('val',VALIDATE),('adapt',SPECIALIZE)]:
        group=[r for r in development if r['stage']==stage]
        verify_schedule(group,spec,design,stage)
        if stage=='adapt':
            models,specialists=choose(group,design)
            board.extend(dict(stage=stage,**r) for r in specialists)
        else:
            for mode in MODES:
                board.extend(dict(stage=stage,group='all',selected=int(i==0),**r)
                             for i,r in enumerate(rank(group,mode,design[mode])))
            design=validation(group) if stage=='fit' else specialize(group,design)
    write('policies.json',(json.dumps(models,indent=2)+'\n').encode(),create)
    write('selection.csv',csv_bytes(board),create)
    if create:
        ledger=[]
        for panel,spec,arms,interrupt,rival in benchmark(models):
            if not (raw/('assist-'+panel)).exists():
                play(raw/('assist-'+panel),spec,arms,jobs,interrupt,rival)
            batch=evidence(panel,spec,arms,rival,interrupt,raw)
            verify_schedule(batch,spec,arms,panel)
            ledger.extend(batch)
            print('verified',panel,len(batch),flush=True)
        receipts('starts.csv.gz',ledger)
    data=receipts('starts.csv.gz')
    panels=[]
    for panel,spec,arms,interrupt,rival in benchmark(models):
        batch=[r for r in data if r['panel']==panel]
        verify_schedule(batch,spec,arms,panel)
        panels.append(dict(panel=panel,**scores(batch)))
    if (len(data)!=sum(p['starts'] for p in panels) or
        len(development)!=sum(x['starts'] for x in board) or
        any(r['result']=='timeout' for r in data) or not panels[-1]['interrupted']):
        raise ValueError('Missing coverage or timeout')
    table,delta,ci=compare(data)
    for file,report in [('scores.csv',table),('changes.csv',delta),('paired.csv',ci)]:
        write(file,csv_bytes(report),create)
    final=dict(safety=50,development=len(development),developmentSeeds=len({r['seed'] for r in development}),
               starts=len(data),seeds=len({r['seed'] for r in data}),
               ticks=sum(r['ticks'] for r in data),firstAttacks=sum(r['first'] for r in data),
               defenderSkulls=sum(r['skull'] for r in data),afterStop=sum(r['post'] for r in data),
               timeouts=sum(r['result']=='timeout' for r in data),panels=[{k:p[k] for k in ('panel','starts','seeds','first','firstSwing',
                    'skull','post','timeout','stops','interrupted','orders','changes','steps','outBarrage')} for p in panels])
    write('qualification.json',(json.dumps(final,indent=2)+'\n').encode(),create)
    print(final)
    return final


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['run','verify'])
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,choices=range(1,9),default=5)
    args=parser.parse_args()
    if (args.action=='run') != bool(args.raw):
        parser.error('Use --raw only for run, pointing to scratch outside the scorecard.')
    if args.raw and args.raw.resolve().is_relative_to(HERE):
        parser.error('Use a scratch directory outside the scorecard.')
    audit()
    verify(args.raw.resolve() if args.raw else None,args.jobs)
