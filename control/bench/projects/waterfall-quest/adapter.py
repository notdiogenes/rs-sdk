"""Waterfall normal-controller terminal, exit, reward and supply diagnostics."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal as terminal
import dt_realtime_loss as loss
from suite import require

SCRIPT = 'control/tasks/quests/waterfall-quest.ts'
JOURNAL = 7350
SHORE = [2527, 3413, 0]
RUNE_IDS = (556,557,555)
REWARDS = {1601:2,2357:2,299:40}
PILLARS = (1 << 19) - 2
REWARD_KIT = (297,1601,1601,2357,2357,(299,40))


def seed_config(case):
    profile = case['fixture']['profile']
    if profile.startswith('completed'):
        clutter = [1511] * 22 if profile == 'completed-full' else []
        worn = [dict(id=1333, count=1, slot=3)] if clutter else []
        return dt.fixture(2809,3441,dt.items(*REWARD_KIT,*clutter),dt.items(954,(995,100)),varps={65:10,66:PILLARS},equipment=worn)
    if profile == 'treasure':
        return dt.fixture(2603,9912,dt.items(296,298),[],varps={65:8,66:PILLARS})
    if profile == 'raised-return':
        return dt.fixture(2566,9899,dt.items(295,296,298),[],varps={65:8,66:PILLARS})
    if profile == 'pillar-shortage':
        return dt.fixture(2566,9915,dt.items(295,296,298,(557,5),(555,5)),dt.items(954,(556,6),(557,1),(555,1)),varps={65:6,66:14})
    if profile == 'pillar-loss':
        return dt.fixture(2566,9915,dt.items(295,296,298,*[(i,5) for i in RUNE_IDS]),dt.items(295,295,296,296,954,954,*[(i,12) for i in RUNE_IDS]),varps={65:6,66:14})
    if profile == 'exit':
        return dt.fixture(2603,9912,dt.items(*REWARD_KIT,298),[],varps={65:10,66:PILLARS})
    if profile == 'pillar-partial':
        # First pillar settled. Exactly the five unplaced runes of each type.
        return dt.fixture(2566,9915,dt.items(295,296,298,*[(i,5) for i in RUNE_IDS]),[],
                          varps={65:6,66:14})
    if profile == 'crossing-bank':
        return dt.fixture(2655,3283,dt.items(295,296,*[(i,6) for i in RUNE_IDS]),dt.items(954),varps={65:4})
    if profile == 'crossing-shop':
        return dt.fixture(2655,3283,dt.items(295,296,*[(i,6) for i in RUNE_IDS]),dt.items((995,1000)),varps={65:4})
    if profile == 'empty':
        return dt.fixture(2522,3498,[],[])
    raise ValueError('Unwired fixture profile')


def prepare_game(game, case):
    if 'C01' in case['scenarios']:
        return loss.prepare_game(game, Path(__file__).with_name('engine.mjs'), case['fixture']['loss'])
    return terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def observed_events(rows, name, **values):
    return [e for e in rows if e['name']==name and all(e.get(k)==v for k,v in values.items())]


def exercise(game, case, initial):
    config = seed_config(case)
    profile = case['fixture']['profile']
    if profile.startswith('completed'):
        return terminal.exercise(game, case, initial, config, SCRIPT, JOURNAL, 1)
    points = int(profile=='exit')
    expected = 'complete' if points else 'not-started' if profile=='empty' else 'in-progress'
    dt.check_entry(game, config, initial, JOURNAL, expected, points)
    final, rows = dt.finish(game,SCRIPT,initial,JOURNAL,1-points,REWARDS,SHORE)
    proof = dict(tick=final['tick'], journal='complete', points=final['questPoints'],
                 landing=dt.tile(final), reward=REWARDS)
    checks = {'entry':dict(tick=initial['tick'], journal=expected), 'observed':proof, 'clock':terminal.clock(game)}
    if profile=='exit':
        require(not any(e['name']=='useItemOnLoc' and e.get('parameters',{}).get('locId')==2014 for e in rows),
                'The settled chalice must not be used a second time')
    else:
        uses = [e for e in rows if e['name']=='useItemOnLoc' and e.get('parameters',{}).get('locId')==2014]
        require(len(uses)==1 and uses[0]['item']['id']==296, 'Expected one urn hand-in')
        require(dt.counts(final['inventory'])[296]==0 and dt.counts(final['inventory'])[297]==1,
                'Expected ashes consumed exactly once')
        snapshots = [e for e in observed_events(rows,'game-snapshot') if ['7350','complete'] in e.get('journal',[])]
        require(snapshots and snapshots[0]['tick']>uses[0]['before']['tick'],'No completed journal after urn dispatch')
        checks['treasure'] = dict(dispatch=uses[0]['before']['tick'], observed=snapshots[0]['tick'])
    if profile=='pillar-partial':
        # The first pillar already has all three runes. The remaining fifteen
        # must be consumed once, even if an attempted first interaction has
        # the server report that its rune was previously placed.
        require(all(dt.counts(final['inventory'])[i]==0 for i in RUNE_IDS),'Remaining rune deficit')
        placements=[e for e in rows if e['name']=='useItemOnLoc' and e.get('parameters',{}).get('locId')==2004]
        require(len(placements)==18,'All six pillars must be visited for each rune')
        checks['placements'] = dict(uses=len(placements),consumed={i:5 for i in RUNE_IDS})
    faults={}
    if profile == 'raised-return':
        require(not any(e['name']=='useItemOnLoc' and e['parameters']['locId'] in (2004,2006) for e in rows),
                'Already raised floor attempted pillars or amulet again')
        door = next(e for e in rows if e['name']=='useItemOnLoc' and e['parameters']['locId']==2002
                    and e['parameters']['z']==9901 and e['outcome']=='dispatched')
        require(any(2600<=e['player']['x']<=2608 and e['tick']>door['before']['tick'] for e in
                    observed_events(rows,'game-snapshot')), 'No raised room landing after inner door')
        checks['raised-return'] = dict(door=door['before']['tick'])
    if profile == 'pillar-shortage':
        recovery, = observed_events(rows, 'waterfall-rune-recovery')
        require(not any(e['name']=='useItemOnLoc' and e['parameters']['locId']==2006
                        for e in rows[:rows.index(recovery)]),
                'Attempted amulet prior to shortage recovery')
        require(not any(e['name']=='tool-shop-purchase' for e in rows), 'Unexpected purchase with bank stock')
        snapshots=observed_events(rows,'game-snapshot')
        acquired=[e for e in snapshots if dt.counts(e['inventory'])[556]==6 and
                  all(dt.counts(e['inventory'])[i]==6 for i in RUNE_IDS)]
        require(acquired,'No full observed banked rune kit')
        require(all(dt.counts(final['inventory'])[i]==1 for i in RUNE_IDS), 'Partial flags were not conserved')
        checks['rune-recovery']=dict(tick=acquired[0]['tick'],remaining={i:1 for i in RUNE_IDS})
        faults['I02']=checks['rune-recovery']
    if profile == 'pillar-loss':
        audit=loss.verify(game,rows,case['fixture']['loss'])
        require(all(any(i==296 for i,n in d['inventory']) for d in audit['deaths']), 'Expected urn lost on each life')
        reads=[e for e in rows if e['name']=='quest-journal-read' and e['component']==JOURNAL]
        require(len(reads)>=3 and all('falls' in e['checkpoints'] for e in reads), 'Fresh falls journal missing after loss')
        require(not any(e['name']=='tool-shop-purchase' for e in rows), 'Unexpected purchase with replacement bank stock')
        checks['native-loss']=audit
        faults.update(C01=audit,I02=audit)
    target=case.get('supplyTarget')
    if target and target['id'] in (556,296):
        snapshots=observed_events(rows,'game-snapshot')
        after = checks['rune-recovery']['tick']-1 if target['id']==556 else audit['recovery'][-1]['resumed']['tick']
        stock=[e for e in snapshots if e['tick']>after and dt.counts(e['inventory'])[target['id']]==target['count']]
        require(stock,'No observed exact replacement supply')
        bank_actions=[e for e in observed_events(rows,'bankWithdraw') if e['outcome']=='dispatched'
                      and e.get('item',{}).get('id')==target['id']]
        # The loadout audit also verifies the item ID and exact carried count
        # without depending on bank action slot numbers.
        banks=[e for e in observed_events(rows,'quest-bank-loadout',outcome='complete')
               if any(i['id']==target['id'] and i['carried']==target['count'] for i in e.get('supplies',[]))]
        require(banks or bank_actions,'Missing observed bank source')
        checks['source-bank']=dict(tick=stock[0]['tick'],loadouts=banks,withdrawals=bank_actions)
        checks['required-items']=dict(id=target['id'],count=dt.counts(stock[0]['inventory'])[target['id']])
    elif target:
        # Both of these fixtures are one missing rope at the bankable crossing.
        if target['source']=='bank':
            loadouts=[e for e in observed_events(rows,'quest-bank-loadout',outcome='complete')
                      if any(i['id']==954 and i['carried']==1 for i in e.get('supplies',[]))]
            require(len(loadouts)==1,'Expected one banked rope reconciliation')
            source=dict(tick=None,event=loadouts[0])
        else:
            purchases=observed_events(rows,'tool-shop-purchase',itemId=954)
            require(len(purchases)==1 and purchases[0]['source']==target['source'] and
                    purchases[0]['requested']==purchases[0]['acquired']==1,'Unexpected rope acquisition')
            source=dict(event=purchases[0],tick=None)
        snapshots=observed_events(rows,'game-snapshot')
        use=next(e for e in rows if e['name']=='useItemOnLoc' and e['item']['id']==954)
        carried=[e for e in snapshots if e['tick']<=use['before']['tick'] and dt.counts(e['inventory'])[954]==1]
        require(carried,'No observed rope before use')
        source['tick']=carried[-1]['tick']
        checks['source-'+target['source']]=source
        checks['required-items']=dict(id=954,count=dt.counts(carried[-1]['inventory'])[954],tick=source['tick'])
        faults['I02']=source
    if 'Q01' in case['scenarios']:
        faults['Q01']=proof
    handoff=dict(step=case['steps'][-1],tick=final['tick'],evidence=proof)
    require(len(case['steps'])==1,'Adjacent pairs still need their separate handoff assertions')
    return dict(outcome='pass',checks=checks,faults=faults,handoffs=[handoff])


def verify_reload(game, case, live, reloaded):
    if case['fixture']['profile'].startswith('completed'):
        return terminal.verify_reload(game,case,live,reloaded,JOURNAL)
    proof=dt.reload_check(live,reloaded,JOURNAL,REWARDS,SHORE)
    if case['fixture']['profile'] in ('pillar-shortage','pillar-loss'):
        require(not dt.saved(game.directory / 'checkpoint.sav')[2], 'Replacement bank stock not exhausted exactly')
        proof['bankEmpty']=True
    return {'saved-checkpoint':proof}
