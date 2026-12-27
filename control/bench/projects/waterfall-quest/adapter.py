"""Waterfall normal-controller terminal, exit, reward and supply diagnostics."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal as terminal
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
    target=case.get('supplyTarget')
    if target:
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
    return {'saved-checkpoint':dt.reload_check(live,reloaded,JOURNAL,REWARDS,SHORE)}
