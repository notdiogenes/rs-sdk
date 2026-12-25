"""Doric's journal, resolver, interruption and save assertions."""
from collections import Counter
import json
from pathlib import Path

from main import load_adapter
from suite import ROOT, require

stock = load_adapter(ROOT / "control/bench/projects/falador-steel-cannonballs/support.py")
SCRIPT = "control/tasks/quests/dorics-quest.ts"
KIT = Counter({434: 6, 436: 4, 440: 2})
NAMES = {434: 'Clay', 436: 'Copper ore', 440: 'Iron ore'}
MELEE = dict.fromkeys(("Attack", "Strength", "Defence", "Hitpoints"), 99)
GEMS = (1617, 1619, 1621, 1623)


def seed_config(case):
    first = case['steps'][0]
    profile = case['fixture'].get('load', 'stock')
    stage = 0 if first in ('accept', 'completion') else 10
    loc = (2953,3451,0)
    pack, bank, worn = KIT.copy(), Counter(), []
    level = 41
    if profile == 'done':
        stage, pack = 100, Counter({995:180})
    elif profile == 'stairs':
        loc = (2972,3385,1)
    elif profile == 'isolated':
        loc = (2948,3370,1)
    elif profile == 'reserve':
        bank = KIT.copy()
    elif profile in ('clay','copper','iron','lost'):
        loc = (2946,3369,0) if profile != 'lost' else (2972,3240,0)
        pack[{'clay':434, 'copper':436, 'iron':440, 'lost':440}[profile]] -= 1
        if profile == 'lost':
            worn = [dict(id=1275, count=1, slot=3)]
        else:
            pack[1275] = 1
    elif profile == 'empty':
        pack = Counter({1275:1})
    elif profile == 'level-one':
        pack, level = Counter(), 1
        if first == 'gather':
            loc = (3011,3355,0)
    elif profile in ('banked','partial-iron'):
        pack[440] -= 1
        level = 1
        if profile == 'banked':
            bank[440] = 1
        else:
            loc = (2946,3369,0)
    elif profile == 'clutter':
        loc = (2946,3369,0)
        pack.subtract({434: 2, 436: 1, 440: 1})
        bank = KIT - pack
        if case['id'] == 'bank-tool':
            bank[1275] = 1
            del bank[440]
        pack[995] = 17
        pack[1511] = 28 - case['fixture']['free'] - sum((pack - Counter({995:17})).values()) - 1
    return dict(position=dict(zip(('x','z','level'),loc)), varps={31:stage}, skills=dict(MELEE,Mining=level),
                inventory=[dict(id=i,count=1) for i in pack.elements() if i!=995] +
                    ([dict(id=995,count=pack[995])] if pack[995] else []),
                bank=[dict(id=i,count=n) for i,n in bank.items()],equipment=worn)


def prepare_game(game, case):
    fault = case['fixture'].get('fault')
    if fault:
        return Path(__file__).with_name('faults.ts'), dict(RS_BENCH_ACTOR=game.account, RS_BENCH_FAULT=fault)


def xp(state):
    return next(s['experience'] for s in state['skills'] if s['name']=='Mining')


def kit(bag):
    return all(bag[i]>=n for i,n in KIT.items())


def observe(game, case, initial):
    config = seed_config(case)
    stage = config['varps'][31]
    journal = {0:'not-started',10:'in-progress',100:'complete'}[stage]
    bag, worn, bank = stock.saved(game.directory / 'initial.sav')
    require(initial['questJournal']['7336']==journal and initial['questPoints']==int(stage==100),'Wrong entry journal or points')
    require(stock.tile(initial)==list(config['position'].values()),'Wrong start tile')
    for k in ('inventory','equipment','bank'):
        check = stock.counts(config[k])
        require(check == dict(inventory=bag,equipment=worn,bank=bank)[k], 'Wrong initial '+k)
        if k!='bank':
            require(stock.counts(initial[k])==check, 'Wrong login '+k)
    require({s['name']:s['baseLevel'] for s in initial['skills'] if s['name'] in config['skills']}==config['skills'],'Wrong login skills')
    task = game.start_script(SCRIPT,env={'RS_DORIC_STOP':case['steps'][-1]})
    fault = case['fixture'].get('fault')
    attached = game.supervise_once(task) if fault in ('drop','receipt') else None
    code = task.wait()
    rows = stock.events(game)
    require(code == (1 if case['outcome']=='block' else 0), 'Unexpected controller exit, see task.log')
    final = game.state()
    require(final and final.get('inGame') and final['player']['hp']>0 and not final['player']['isDead'],'Expected a living player')
    require(not final['dialog']['isOpen'] and not final['modalOpen'], 'Outstanding interface')
    return final, rows, attached


def training_evidence(rows, gathered, initial_iron):
    def positions(name, **fields):
        return [i for i,r in enumerate(rows) if r['name']==name and all(r.get(k)==v for k,v in fields.items())]
    confirmed=positions('production-prerequisite-confirmed',task='mine-copper-bank')
    iron=[i for i in positions('interactLoc',outcome='dispatched')
          if rows[i]['parameters'].get('locId') in (2092,2093)]
    trained=positions('doric-checkpoint',step='trained')
    sources=positions('requirement-source-outcome',source='doric-mine',itemId=440,remaining=0)
    require(len(confirmed)==len(trained)==1 and iron and sources and
            confirmed[0]<trained[0]<iron[0]<sources[-1]<rows.index(gathered),'Missing training or iron handoff')
    step=rows[trained[0]]
    level=next(s['level'] for s in step['state']['skills'] if s['name']=='Mining')
    require(step['journal']=='in-progress' and level>=15 and rows[sources[-1]]['acquired']==2-initial_iron,
            'Missing level or lost prior iron')
    return [rows[confirmed[0]], step, rows[sources[-1]]]


def exercise(game,case,initial):
    final, rows, attached = observe(game,case,initial)
    current = stock.counts(final['inventory'])
    steps = case['steps']
    fault = case['fixture'].get('fault')
    triggers = [json.loads(line[12:]) for line in (game.directory/'engine.log').read_text().splitlines()
                if line.startswith('DORIC_FAULT ')]
    require([t['fault'] for t in triggers]==([fault]*(2 if fault=='accept-twice' else 1) if fault else []),'Fault missed or repeated')
    checks = {'observed':{'tile':stock.tile(final),'inventory':current,'journal':final['questJournal']['7336'],
                          'points':final['questPoints'],'xp':xp(final),'closed':True}}
    entry=stock.counts(initial['inventory'])
    checkpoints=[r for r in rows if r['name']=='doric-checkpoint']
    faults={}
    if 'I01' in case['scenarios']:
        free=28-len(initial['inventory'])
        require(free==case['fixture'].get('free',17),'Wrong capacity')
        faults['I01']=dict(free=free,entry=entry)
    if 'I02' in case['scenarios']:
        require(not kit(entry),'No shortage')
        faults['I02']=dict(entry=entry,shortage=KIT-entry)
    if case['fixture'].get('load')=='isolated':
        require(any(r['name']=='doric-controller' and 'No travel route' in r['reason'] for r in rows)
                and final['questJournal']['7336']=='not-started' and final['questPoints']==0 and current==entry
                and stock.tile(initial)==stock.tile(final),'Unverified or destructive route block')
        faults['N01']=dict(start=stock.tile(initial),end=stock.tile(final))
        return dict(outcome='block',reason=case['reason'],checks=checks,faults=faults)
    if case['fixture'].get('load')=='banked':
        require(not any(r['name']=='production-prerequisite' for r in rows) and xp(initial)==0,
                'Unexpected training for supplied iron')
    if fault:
        checks['injection']=triggers
        if fault in ('drop','receipt'):
            require(attached and any(r['name']=='quest-resumed' and r['reason']=='reattach' for r in rows)
                    and sum(r['step']=='resume' for r in checkpoints)>=2,'No reattachment and journal reconciliation')
            faults['R02']=dict(tick=attached['tick'],journal=attached['questJournal']['7336'])
            faults['D01' if fault=='drop' else 'R01']=triggers
        elif fault=='iron':
            hits = [r for r in rows if r['name']=='interactLoc' and r.get('outcome')=='dispatched'
                    and r['parameters'].get('locId') in (2092,2093)]
            click=hits[0]['parameters']
            require(len(hits)>=2 and [click['locId'],click['x'],click['z']]==triggers[0]['rock']
                    and any(r['name']=='doric-rock-retry' for r in rows),'No confirmed retry after depletion')
            faults['T01']=triggers
            faults['A01']={'ticks':[r['before']['tick'] for r in hits]}
        else:
            losses=[r for r in rows if r['name']=='quest-interrupted' and r['reason']=='death']
            recoveries=[r['state'] for r in rows if r['name']=='quest-resumed' and r['reason']=='death']
            require(len(losses)==len(recoveries)==len(triggers),'Missing life transition')
            for loss,life in zip(losses,recoveries):
                require(life['life']!=loss['before']['life'] and life['hp']>0 and life['tick']>loss['before']['tick'],
                        'Stale or dead recovery')
                actions=rows[rows.index(loss)+1:next(i for i,r in enumerate(rows) if r.get('state')==life)]
                require(not any(r['kind']=='action' and r['name']!='closeModal' for r in actions),'Stale dispatch during death')
                if fault in ('mine-death','pre-credit'):
                    require(not life['inventory'] and not life['equipment'],'Original kit survived catastrophic loss')
            faults['C01']=dict(losses=losses,recoveries=recoveries)
    if 'N01' in case['scenarios']:
        require(stock.tile(initial)[2]==1 and stock.tile(final)[2]==0,'Floor did not change')
        faults['N01']=dict(start=stock.tile(initial),end=stock.tile(final))
    if 'Q01' in case['scenarios']:
        faults['Q01']=dict(journal=initial['questJournal']['7336'],bag=entry,points=initial['questPoints'])
    handoffs=[]
    for step in steps:
        key='deliver' if step=='completion' else step
        r=next(r for r in reversed(checkpoints) if r['step']==key)
        require(r['journal']==('complete' if key=='deliver' else 'in-progress'),'Wrong handoff journal')
        if key=='gather':
            require(kit(stock.counts(r['state']['inventory'])),'Missing delivery kit')
        handoffs.append(dict(step=step,tick=r['tick'],evidence=r))
    if 'supplyTarget' in case:
        target=case['supplyTarget']
        i,source=target['id'],target['source']
        gathered=next(r for r in reversed(checkpoints) if r['step']=='gather')
        supplied=stock.counts(gathered['state']['inventory'])[i]
        require(entry[i]<target['count'] and supplied>=target['count'],'No supply delta')
        if source=='bank':
            withdrawals=[r for r in rows if r['name']=='bankWithdraw' and r['outcome']=='dispatched']
            source_bag=stock.saved(game.directory/'initial.sav')[2]
            evidence=[r for r in rows if (r['name']=='doric-tool' and r['source']=='bank' and r['id']==i) or
                      (r['name']=='quest-bank-loadout' and any(s['id']==i and s['carried']>s['before'] for s in r.get('supplies',[])))]
            require(withdrawals and source_bag[i]>=current[i]-entry[i],'Missing bank stock or dispatch')
        elif source=='train-then-mine':
            evidence=training_evidence(rows, gathered, entry[i])
        elif source=='doric-mine':
            evidence=[r for r in rows if r['name']=='requirement-source-outcome' and r.get('goal')==NAMES[i]
                    and r.get('source')==source and r.get('remaining')==0 and r['acquired']>0]
        else:
            evidence=[r for r in rows if r['name']=='doric-tool' and r.get('id')==i and r.get('source')==source]
            require(any(r['name']=='quest-travel' and r.get('outcome')=='complete'
                        and r['before']['player']['plane']==2 and r['after']['player']['plane']==0
                        for r in rows),'No descent from the replacement pickaxe landing')
        require(evidence,'Missing source evidence for '+str(i))
        checks['source-'+source]=dict(tick=gathered['tick'],evidence=evidence)
        checks['required-items']=dict(id=i,count=supplied)
    if steps[-1] in ('deliver','completion'):
        done=initial['questJournal']['7336']=='complete'
        require(final['questPoints']==1 and final['questJournal']['7336']=='complete','Missing credit')
        if fault=='post-credit':
            # Native unskulled death keeps three individual units, even from a stack.
            require(triggers[0]['stage']==100 and triggers[0]['coins']==180 and
                    stock.counts(losses[0]['observed']['inventory'])=={995:180} and
                    stock.counts(recoveries[0]['inventory'])=={995:3} and current=={995:3},
                    'Expected one coin payment followed by the three protected units')
        else:
            require(not any(current[i] for i in KIT) and current[995]==180,'Delivery inventory mismatch')
        if done:
            require(xp(initial)==xp(final) and current==entry and not any(r['kind']=='action' for r in rows),'Repeat reward')
        else:
            full = next(r for r in reversed(checkpoints) if r['step']=='gather')
            before = next(s['xp'] for s in full['state']['skills'] if s['name']=='Mining')
            require(kit(stock.counts(full['state']['inventory'])) and xp(final)-before==32500,'Mining reward mismatch')
    else:
        require(final['questPoints']==0 and final['questJournal']['7336']=='in-progress','Early credit')
        if steps[-1]=='gather':
            require(kit(current),'Kit absent')
    return dict(outcome='pass',checks=checks,handoffs=handoffs,faults=faults)


def verify_reload(game,case,live,reloaded):
    saved=stock.check_reload(game,case,live,reloaded)
    require(live['questJournal']['7336']==reloaded['questJournal']['7336'] and live['questPoints']==reloaded['questPoints']
            and xp(live)==xp(reloaded) and not reloaded['dialog']['isOpen'] and not reloaded['modalOpen'],'Reload mismatch')
    if case['fixture'].get('load')=='clutter':
        initial=stock.saved(game.directory/'initial.sav')[0]
        require(saved['bank']==Counter({1511:initial[1511],995:17}),'Unreconciled clutter')
    return {'saved-checkpoint':dict(**saved,quest=reloaded['questJournal']['7336'],points=reloaded['questPoints'],xp=xp(reloaded))}
