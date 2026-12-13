"""Ice equipment checkpoint. All effects must be observed on the living account."""
from collections import Counter
import json
from pathlib import Path
from heroes_seeds import make_seed
import ice_death, pickaxe_cases, meal_cases, ice_restart, ice_dialog
import loose_head, pickaxe_race, castle_match
from world import saved_stage

HERE = Path(__file__).resolve().parent
SCRIPT = 'control/tasks/quests/heroes-quest.ts'
FOOD = {379, 1891, 333, 329, 361, 373, 385, 2142, 2140, 1893, 1895}
PICKS = (1275, 1271, 1273, 1269, 1267, 1265)
ROUTE = {'rockslide': [2837, 3517, 0], 'entrana': 1580, 'eel-kit': 1583}
PROTECTED = (1577, 1579, 1581, 1582, 1584, 1585, 1586, 1588, 2148, 2149)


def inventory(items):
    result = Counter()
    for row in items:
        result[row['id']] += row['count']
    return result


def rows(items):
    return [dict(id=i, count=1) for i in items]


def seed(case):
    f = case['fixture']
    group = f['group']
    if group == 'death':
        from ice_death import ice_seed
        return ice_seed(case)
    if group == 'tool':
        if f.get('unproven'):
            raise ValueError('Pending world stimulus for ' + case['id'] + ' — ' + str(f['unproven']))
        from pickaxe_cases import pickaxe_seed
        return pickaxe_seed(case, make_seed)
    if group in ('meal', 'coins'):
        from meal_cases import meal_seed
        return meal_seed(case, make_seed)
    assert group == 'core'
    data = make_seed(case['values']['gang'])
    data['varps'][188] = int(case['steps'] == ['ice-kit'])
    data['inventory'] = rows(f['pack'])
    data['equipment'] = [dict(id=id, slot=slot, count=1) for slot, id in f['worn']]
    data['bank'] = rows(f['bank'])
    data['skills'].update(f.get('skills', {}))
    return data


def inspect(state, stage):
    player = state['player']
    assert state['inGame'] and not player['isDead'] and player['hp'] > 0
    assert not state['dialog']['isOpen'] and state['modalInterface'] == -1
    journal = state['questJournal']
    assert state['questPoints'] >= 55
    assert journal['7363'] == ('in-progress' if stage else 'not-started')
    assert all(journal[str(id)] == 'complete' for id in [7345, 7367, 7368, 7383])
    pack = inventory(state['inventory'])
    worn = {i['slot']: i['id'] for i in state['equipment']}
    skills = {s['name']: s['level'] for s in state['skills']}
    return dict(stage=stage, journal=journal['7363'], questPoints=state['questPoints'],
                tile=[player[k] for k in ('worldX', 'worldZ', 'level')], slots=len(state['inventory']),
                meals=sum(pack[id] for id in FOOD), prayer=state['prayers']['prayerPoints'],
                mining=skills['Mining'], gloves=pack[1580] + int(worn.get(9) == 1580), feather=pack[1583],
                pickaxe=next((id for id in PICKS if pack[id] or worn.get(3) == id), None),
                pack=sorted(pack.items()), worn=sorted(worn.items()))


def confirm(initial, live, ready, next_step):
    check = inspect(live, 1)
    assert live['questPoints'] == initial['questPoints']
    assert next_step == ready['next'] and live['player']['lifeId'] == ready['lifeId']
    assert check['tile'] == [ready['position'][k] for k in ('x', 'z', 'level')]
    assert check['meals'] == ready['meals'] and check['slots'] == 28 - ready['freeSlots']
    assert check['prayer'] == ready['prayer']
    if next_step == 'rockslide':
        assert check['tile'] == ROUTE['rockslide'] and check['mining'] >= 50
        assert check['pickaxe'] and ready['pickaxe'] == check['pickaxe']
        assert check['meals'] >= 8 and check['slots'] < 28
        assert check['prayer'] >= live['prayers']['prayerLevel'] >= 43
        assert live['player']['hp'] > live['player']['maxHp'] * 0.7
    else:
        assert ready['itemId'] == ROUTE[next_step]
        assert check['gloves' if next_step == 'entrana' else 'feather'] >= 1
    for key in ('inventory', 'equipment'):
        old, now = inventory(initial[key]), inventory(live[key])
        assert all(now[id] >= old[id] for id in PROTECTED), 'Quest supplies lost'
    return check


def records(path):
    prefix = '[rs-activity-audit] '
    return [json.loads(row[len(prefix):]) for row in path.read_text().splitlines() if row.startswith(prefix)]


def verify_kit_recovery(events, initial, fixture, pair):
    # The paired application is J0. Only a J1 resume can retry the opening page.
    if not any(e['name'] == 'heroes-journal-retry' or
               (e['name'] == 'quest-journal-read' and e.get('component') == 7363 and
                e.get('outcome') == 'failed') for e in events):
        return
    assert not pair, 'No combat journal retry during application'
    cycles = 1 + fixture.get('deaths', 0) + int(fixture.get('fault') == 'restart')
    # Coin supply may also read Shield of Arrav. It cannot prove a Heroes handoff.
    heroes = [e for e in events if e['name'] != 'quest-journal-read' or e.get('component') != 7345]
    ice_dialog.verify_journal(heroes, cycles, initial)


def exercise(game, case, initial):
    f = case['fixture']
    group = f['group']
    pair = case['steps'] == ['accept', 'ice-kit']
    assert pair or case['steps'] == ['ice-kit']
    before = inspect(initial, int(not pair))
    data = seed(case)
    assert before['tile'] == [data['position'][k] for k in ('x','z','level')]
    expected = inventory(data['inventory'])
    expected[995] += data.get('coins', 0)
    assert inventory(initial['inventory']) == +expected
    assert before['worn'] == sorted((i['slot'], i['id']) for i in data['equipment'])
    env = {'RS_HEROES_STOP': 'ice-kit'}
    preloads = []
    if 'R02' in case['scenarios']:
        preloads.append(HERE / 'stale.ts')
    if group == 'tool':
        from pickaxe_cases import verify_pickaxe_initial, pickaxe_options
        if f['source'] == 'lost-head':
            initial = loose_head.prepare(game, case, initial)
            before = inspect(initial, 1)
        verify_pickaxe_initial(case, initial)
        if options := pickaxe_options(case):
            env['RS_HEROES_PICKAXE_OPTIONS'] = json.dumps(options)
            preloads.append(HERE / 'pickaxe-probe.ts')
    if group in ('meal', 'coins'):
        from meal_cases import meal_options
        env['RS_HEROES_MEAL_OPTIONS'] = json.dumps(meal_options(case))
        preloads.append(HERE / 'meal-probe.ts')
        if group == 'coins':
            env['RS_HEROES_PICKAXE_OPTIONS'] = json.dumps(f['pickaxeOptions'])
            preloads.append(HERE / 'pickaxe-probe.ts')
    planned = {}
    faults = {}
    if group == 'core' and f.get('fault') == 'restart':
        events, planned, faults = ice_restart.exercise_restart(game, case, initial, records)
        code = 0
    else:
        if group == 'core' and pair and f.get('fault') in ('target','dialog'):
            env['RS_HEROES_FAULT'] = f['fault']
            preloads.append(HERE / 'accept-faults.ts')
        elif group == 'core' and f.get('fault') == 'dialog':
            setup = ice_dialog.prepare(game, case, initial, records)
            env['RS_HEROES_ICE_FAULT'] = 'dialog'
            preloads.append(HERE / 'ice-dialog.ts')
        elif group == 'core' and f.get('fault'):
            env['RS_HEROES_ICE_FAULT'] = f['fault']
            preloads.append(HERE / 'ice-faults.ts')
        rival = None
        if group == 'tool' and f['source'] == 'castle-wars':
            code, rival = castle_match.exercise(game,case,initial,SCRIPT,env,preloads)
        elif group == 'tool' and (f['source'].startswith('spawn-') or pickaxe_cases.contested(f['source'], f['itemId'])):
            code, rival = pickaxe_race.exercise(game, pickaxe_cases.pickaxe_world(case), SCRIPT, env, preloads)
        else:
            task = game.start_script(SCRIPT, env=env, preload=preloads)
            code = task.wait()
        events = records(game.directory / 'task.log')
        if rival:
            events.append(rival)
    live = game.state()
    def named(name):
        return [e for e in events if e['name'] == name]
    verify_kit_recovery(events, initial, f, pair)
    entry = named('heroes-preflight-result')[0]
    assert entry['step'] == ('eligible' if pair else 'resume') and entry['tick'] >= initial['tick']
    assert entry['questPoints'] == before['questPoints']
    accepted = named('heroes-accepted')[0]
    assert accepted['tick'] >= entry['tick'] and accepted['journal'] == 'in-progress'
    choices = [e.get('option') for e in named('clickDialogOption') if e['before']['tick'] <= accepted['tick']
               and e.get('option') != 'Click here to continue']
    assert choices == (["I'm a hero, may I apply to join?", "I'll start looking for all those things then."] if pair else [])
    checks, handoffs = {}, []
    if pair:
        checks['handoff-1'] = dict(tick=accepted['tick'], journal='in-progress', choices=choices,
                                   objectives=accepted['objectives'], questPoints=entry['questPoints'])
        handoffs.append(dict(step='accept', tick=accepted['tick'], evidence=checks['handoff-1']))
        if f.get('fault') in ('target','dialog'):
            missed, = named('heroes-fault')
            assert missed['fault'] == f['fault'] and missed['tick'] < accepted['tick']
            assert missed['before']['journal'] == 'not-started'
            if f['fault'] == 'target':
                assert missed['npcId'] == 796 and missed['returned'] is None
                assert named('heroes-apply-talk')[0]['tick'] > missed['tick']
                faults['T01'] = missed
            else:
                assert not missed['dispatched'] and missed['reason'] == 'stale_dialog'
                assert named('quest-dialogue-click-retry')
                faults['D01'] = missed
    elif group == 'core' and f.get('fault') == 'dialog':
        faults['D01'] = ice_dialog.verify(game, case, initial, setup, events, live)
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(journal=accepted['journal'], questPoints=entry['questPoints'], mining=before['mining'])
    if 'I01' in case['scenarios']:
        assert before['slots'] == 28
        faults['I01'] = dict(initial=28, remaining=len(live['inventory']))
    if 'R02' in case['scenarios']:
        stale, = named('heroes-stale-probe')
        assert stale['tick'] < entry['tick']
        faults['R02'] = stale
    if case['outcome'] == 'block':
        assert not pair and code == 1 and not named('heroes-ice-kit-ready')
        exit_event, = named('heroes-exit')
        assert case['reason'] in exit_event['message'] and inspect(live, 1) == before
        checks['blocked'] = dict(reason=exit_event['message'], preserved=before)
        return dict(outcome='block', reason=case['reason'], checks=checks, faults=faults)
    assert code == 0, 'Ice preparation did not finish'
    ready, = named('heroes-ice-kit-ready')
    assert ready['tick'] >= accepted['tick'] and ready['tick'] <= live['tick']
    target = f.get('next', 'entrana' if f.get('target') == 1580 else 'rockslide')
    verified = confirm(initial, live, ready, target)
    proof = {k:v for k,v in ready.items() if k not in ('kind','name','state')}
    proof['observed'] = verified
    checks['handoff-2' if pair else 'handoff-1'] = proof
    handoffs.append(dict(step='ice-kit', tick=ready['tick'], evidence=proof))
    if group == 'death':
        from ice_death import verify_ice_death
        evidence = verify_ice_death(game, case, initial, events, live)
        faults.update(evidence)
    if group == 'tool':
        from pickaxe_cases import verify_pickaxe, pickaxe_engine_events
        measured = verify_pickaxe(case, initial, events + pickaxe_engine_events(game.directory / 'engine.log'), live)
        checks.update(measured['checks'])
        faults.update(measured['faults'])
    if group in ('meal', 'coins'):
        from meal_cases import verify_meal, meal_engine_events
        measured = verify_meal(case, initial, events + meal_engine_events(game.directory / 'engine.log'), live)
        checks.update(measured['checks'])
        faults.update(measured['faults'])
        if 'T01' in case['scenarios']:
            hidden, returned = measured['faults']['I02']['release']
            assert hidden['tick'] < returned['tick'] <= ready['tick']
            faults['T01'] = dict(hidden=hidden, returned=returned)
    if group == 'core':
        for item in (307, 227):
            assert inventory(live['inventory'])[item] >= expected[item], 'Fishing supplies lost'
    if group == 'core' and f.get('source'):
        assert ready['source'] == f['source']
        if 'supplyTarget' in case:
            source, item = f['source'], f['itemId']
            assert case['supplyTarget'] == dict(id=item, count=1, source=source)
            assert item == ready['itemId'] and (item in (*PICKS, 1580) if pair else item == 1583)
            assert initial['player']['lifeId'] == ready['lifeId'] and before['questPoints'] == 55
            carried, equipped = inventory(initial['inventory']), inventory(initial['equipment'])
            banked = inventory(data['bank'])
            assert (carried[item], equipped[item], banked[item]) == (
                int(source == 'pack'), int(source == 'worn'), int(source == 'bank'))
            final_pack, final_worn = inventory(live['inventory']), inventory(live['equipment'])
            assert (final_pack[item], final_worn[item]) == (int(source != 'worn'), int(source == 'worn'))
            if source == 'worn':
                slot = 9 if item == 1580 else 3
                assert (slot, item) in before['worn'] and (slot, item) in verified['worn']
            evidence = dict(tick=ready['tick'], item=item, origin=source)
            if item in PICKS:
                assert ready['next'] == 'rockslide' and ready['pickaxe'] == item
                assert sum(carried[i] + equipped[i] + banked[i] for i in PICKS) == 1
                assert sum(final_pack[i] + final_worn[i] for i in PICKS) == 1
                receipt, = [e for e in named('requirement-satisfied') if e.get('goal') == 'pickaxe']
                assert receipt['source'] == source and receipt['itemId'] == item and receipt['target'] == 1
                assert receipt['carried'] == final_pack[item] and receipt['equipped'] == bool(final_worn[item])
                assert accepted['tick'] <= receipt['tick'] <= ready['tick']
                evidence.update(tick=receipt['tick'], receipt=receipt)
            if source == 'bank':
                withdrawal, = named('bankWithdraw')
                assert withdrawal['outcome'] == 'dispatched' and withdrawal['parameters']['amount'] == 1
                start, end = withdrawal['before']['tick'], withdrawal['after']['tick']
                assert accepted['tick'] <= start <= end <= evidence['tick']
                supplied, = [s for e in named('quest-bank-loadout') if e['outcome'] == 'complete'
                             for s in e['supplies'] if s.get('id') == item and s['count'] == s['carried'] == 1]
                evidence.update(withdrawal=withdrawal, bankItem=supplied)
                if item in PICKS:
                    gain, = [e for e in named('requirement-source-outcome') if e.get('goal') == 'pickaxe']
                    assert gain['source'] == source and gain['itemId'] == item and gain['outcome'] == 'complete'
                    assert gain['before'] == gain['remaining'] == 0
                    assert gain['requested'] == gain['acquired'] == gain['after'] == 1
                    assert accepted['tick'] <= gain['state']['tick'] <= start
                    assert end <= gain['resultState']['tick'] <= evidence['tick']
                    evidence['gain'] = gain
                else:
                    observed, = named('heroes-ice-bank')
                    assert observed['requested'] == item and inventory(observed['stock'])[item] == 1
                    assert accepted['tick'] <= observed['tick'] <= start
                    evidence['stock'] = observed
            else:
                assert not named('bankWithdraw')
            checks['source-'+source] = evidence
            checks['required-items'] = dict(id=item, count=1)
            faults['I02'] = dict(before=before, after=verified, source=source)
    if group == 'core' and f.get('fault') in ('movement','withdraw-zero','withdraw-rejected'):
        failed, = named('heroes-ice-fault')
        assert failed['fault'] == f['fault'] and not failed['dispatched']
        assert accepted['tick'] <= failed['before']['tick'] < ready['tick']
        if f['fault'] == 'movement':
            gap, = named('heroes-ice-arrival-missing')
            assert gap['state']['player']['x'] == failed['before']['player']['x']
            assert gap['state']['player']['z'] == failed['before']['player']['z']
            assert before['tile'] != verified['tile'] and target == 'rockslide'
            faults.update(N01=failed, N02=gap)
        else:
            miss, = named('heroes-ice-withdraw-missing')
            assert miss['requested'] == failed['id'] == 1580 and failed['count'] == 1
            assert failed['success'] == (f['fault'] == 'withdraw-zero')
            assert not before['gloves'] and verified['gloves'] == 1
            assert [e['attempt'] for e in named('heroes-ice-bank')] == [1,2]
            faults['A01'] = dict(missed=miss, attempt=failed, observed=1)
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs, plannedStops=planned)


def verify_funded_reload(live, reloaded, stage):
    saved = inspect(reloaded, stage)
    # The native coin gain can leave a transient dialogue on the live frame.
    assert live['modalInterface'] == -1
    entry = dict(live, dialog=dict(live['dialog'], isOpen=False))
    assert inspect(entry, stage) == saved and saved['questPoints'] == 55
    assert live['questJournal'] == reloaded['questJournal']
    return {'saved-checkpoint': saved}


def reload(game, case, live, reloaded):
    stage = saved_stage(game.directory / 'checkpoint.sav')
    assert stage == 1, 'Ice preparation changed the quest stage'
    group = case['fixture']['group']
    if group == 'death' and case['steps'] == ['rockslide']:
        from rockslide import empty_recovery

        if empty_recovery(case):
            return verify_funded_reload(live, reloaded, stage)
    check = inspect(reloaded, stage)
    assert inspect(live, stage) == check, 'Changed kit, position or quest on reload'
    if group == 'tool':
        from pickaxe_cases import verify_pickaxe_reload
        verify_pickaxe_reload(case, live, reloaded, stage)
    if group == 'death':
        from ice_death import verify_ice_reload
        verify_ice_reload(case, live, reloaded)
    return {'saved-checkpoint': check}
