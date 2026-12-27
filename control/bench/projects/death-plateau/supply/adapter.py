"""Closest legal Death Plateau supplies checkpoint, independent source probes."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
import dt_campaign as dt
import dt_terminal
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
JOURNAL = 8438
TROUT, RAW, BREAD, IRON, ORE, ROD, FEATHER, COINS = 333, 335, 2309, 2351, 440, 309, 314, 995


def seed_config(case):
    p = case['fixture']['profile']
    trout = 9 if p in ('raw-cook', 'catch', 'rod-shop', 'feathers') else 10
    bread = 9 if p == 'bread-shop' else 10
    bag = dt.items(*([TROUT]*trout), *([BREAD]*bread), (COINS, 3600))
    bank = []
    if p == 'smelt':
        bank = dt.items(*([ORE]*5))
    else:
        bag += dt.items(IRON)
    if p == 'raw-cook':
        bank = dt.items(RAW)
    if p in ('catch', 'feathers'):
        bag += dt.items(ROD)
    if p in ('catch', 'rod-shop'):
        bag += dt.items((FEATHER,3))
    return dt.fixture(2809,3441,bag,bank, dict(Cooking=99,Fishing=99,Smithing=99,Mining=15), {314:10,315:1,316:100 << 9})


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def exercise(game, case, initial):
    cfg = seed_config(case)
    dt.check_entry(game, cfg, initial, JOURNAL, 'in-progress', 0)
    task=game.start_script(SCRIPT,env={'RS_DT_STOP':'supplies'},preload=[HERE/'boundary.mjs'])
    require(task.wait()==86, 'Controller did not reach the planned supplies boundary')
    rows=dt.events(game)
    mark,=[e for e in rows if e['name']=='plateau-handoff' and e['step']=='supplies']
    bag=dt.counts(mark['inventory'])
    require(mark['hp']>0 and mark['journal']=='in-progress' and mark['points']==0,
            'Unexpected life or quest advance')
    require(bag[TROUT]==bag[BREAD]==10 and bag[IRON]==1 and len(mark['inventory'])<=26,
            'Missing kit or Tenzing space')
    require(dt.tile(game.state())==mark['player'] and dt.counts(game.state()['inventory'])==bag,
            'State changed after planned handoff')
    checks=dict(handoff=mark,clock=dt_terminal.clock(game))
    faults={}
    p=case['fixture']['profile']
    target=case.get('supplyTarget')
    if target:
        initial_items=dt.counts(initial['inventory'])
        require(initial_items[target['id']]<target['count'],'No declared shortage')
        require(dt.counts(cfg['bank'])[target['id']]==0,'Higher-priority bank source available')
        snapshots=[e for e in rows if e['name']=='game-snapshot']
        if p=='raw-cook':
            require(dt.counts(cfg['bank'])[RAW]==1 and initial_items[RAW]==0,'Wrong raw trout setup')
            received=[e for e in snapshots if dt.counts(e['inventory'])[RAW]>=1]
            require(received,'No observed raw trout withdrawal')
            require(not any(e['name']=='death-plateau-fish-trout' for e in rows),'Unnecessary fishing')
            source=dict(tick=received[0]['tick'],raw=1)
        elif p=='catch':
            received=[e for e in snapshots if dt.counts(e['inventory'])[RAW]>=1]
            require(received,'No observed trout catch')
            require(any(e['name']=='death-plateau-fish-trout' for e in rows),'Fishing did not occur')
            source=dict(tick=received[0]['tick'],raw=1)
        elif p=='smelt':
            bar,=[e for e in rows if e['name']=='smithing-iron-smelt' and e.get('outcome')=='bar']
            observed=[e for e in snapshots if dt.counts(e['inventory'])[IRON]==1]
            require(observed,'Iron bar not observed')
            source=dict(tick=observed[0]['tick'],smelt=bar)
        elif p=='bread-shop':
            acquired=[e for e in rows if e['name']=='requirement-satisfied' and e.get('itemId')==BREAD
                      and e.get('source')=='baker' and e.get('carried')==10]
            require(len(acquired)==1,'Expected one Baker source proof')
            source=dict(tick=acquired[0]['state']['tick'],event=acquired[0])
        elif p=='rod-shop':
            purchases=[e for e in rows if e['name']=='tool-shop-purchase' and e['itemId']==ROD
                       and e.get('requested')==e.get('acquired')==1]
            require(len(purchases)==1,'Wrong rod purchase')
            observed=[e for e in snapshots if dt.counts(e['inventory'])[ROD]==1]
            require(observed,'Rod never observed')
            source=dict(tick=observed[0]['tick'],event=purchases[0])
        elif p=='feathers':
            # Death Plateau gathers feathers through ensureFeathers inside the
            # trout resolver, not through a separate item requirement event.
            defeats=[e for e in rows if e['name']=='combat-defeat-observed' and e.get('targetId')==41]
            pickups=[e for e in rows if e['name']=='pickupItem' and e.get('outcome')=='dispatched'
                     and e['parameters'].get('itemId')==FEATHER]
            lures=[e for e in rows if e['name']=='interactNpc' and e.get('option')=='Lure'
                   and e.get('outcome')=='dispatched']
            require(defeats and pickups and lures, 'No observed chicken defeat, feather pickup or fishing')
            observed=[e for e in snapshots if pickups[0]['before']['tick'] < e['tick'] <= lures[0]['before']['tick']
                      and dt.counts(e['inventory'])[FEATHER]>=target['count']]
            require(observed, 'No observed sufficient feathers after pickup and before fishing')
            received=dt.counts(observed[0]['inventory'])[FEATHER]
            require(defeats[0]['tick'] < pickups[0]['before']['tick'] and bag[FEATHER]<received,
                    'Missing defeat-to-pickup ordering or tackle consumption')
            source=dict(tick=observed[0]['tick'],received=received,remaining=bag[FEATHER],
                        defeat=defeats[0],pickup=pickups[0],lureTick=lures[0]['before']['tick'])
        else:
            raise ValueError('Unknown source')
        observed_count=max([bag[target['id']],*(dt.counts(e['inventory'])[target['id']] for e in snapshots)])
        require(observed_count>=target['count'],'Required item not observed')
        checks['source-'+target['source']]=source
        checks['required-items']=dict(id=target['id'],count=observed_count)
        faults['I02']=source
    return dict(outcome='pass',checks=checks,faults=faults,handoffs=[dict(step='supplies',tick=mark['tick'],evidence=mark)],
                plannedStops={'1':dict(step='supplies',exit=86,tick=mark['tick'])})


def verify_reload(game, case, live, reloaded):
    require(reloaded['inGame'] and not reloaded['player']['isDead'] and reloaded['player']['hp']>0,
            'Dead at reload')
    require(live['questJournal'][str(JOURNAL)]==reloaded['questJournal'][str(JOURNAL)]=='in-progress' and
            live['questPoints']==reloaded['questPoints']==0,'Unexpected journal advance')
    require(dt.tile(live)==dt.tile(reloaded) and not reloaded['modalOpen'] and not reloaded['dialog']['isOpen'],
            'Changed checkpoint tile or UI')
    for key in ('inventory','equipment'):
        require(dt.counts(live[key])==dt.counts(reloaded[key]),f'Changed {key} on reload')
    bag=dt.counts(reloaded['inventory'])
    require(bag[TROUT]==bag[BREAD]==10 and bag[IRON]==1,'Lost supplies on reload')
    return {'saved-checkpoint':dict(tile=dt.tile(reloaded),counts=bag,points=0)}
