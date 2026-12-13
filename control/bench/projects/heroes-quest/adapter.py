"""Verify Heroes’ Quest checkpoints and paired completion in a disposable world."""
import json
import heroes_eel_finish
import black_arm_solo, gang_solo, heroes_partner
import heroes_reward
import heroes_full
import heroes_grip
import heroes_bridges
import heroes_phoenix_pairs
import heroes_arm_pairs
import heroes_transfers
import heroes_reward_pairs
import heroes_dungeon
from pathlib import Path

import heroes_eel, heroes_entrana, heroes_feather, ice_bench, ice_gloves, ice_lair, rockslide
from heroes_seeds import make_seed
from world import create_game as create_base_game, saved_stage

HERE = Path(__file__).resolve().parent
COMPONENTS = {'shield': '7345', 'lost-city': '7367', 'merlin': '7368', 'dragon': '7383'}


def additional_route(case):
    for route in (heroes_grip, heroes_bridges, heroes_phoenix_pairs, heroes_arm_pairs,
                  heroes_transfers, heroes_reward_pairs):
        if case['steps'] in route.STEPS:
            return route
    return None


def create_game(case, *args):
    if route := additional_route(case):
        return route.create_game(case, *args)
    if case['steps'] == ['completion']:
        return heroes_full.create_game(case, *args)
    if case['steps'] in heroes_dungeon.STEPS:
        return heroes_dungeon.create_game(case, *args)
    if case['steps'] in heroes_reward.STEPS:
        return heroes_reward.create_game(case, *args)
    if case['fixture'].get('group') == 'gang-pair':
        return heroes_partner.create_game(case, *args)
    if case['steps'] in black_arm_solo.STEPS:
        return black_arm_solo.create_game(case, *args)
    if case['steps'] in heroes_eel_finish.STEPS:
        return heroes_eel_finish.create_game(case, *args)
    if case['steps'] in heroes_eel.STEPS:
        return heroes_eel.create_game(case, *args)
    if case['steps'] in heroes_feather.STEPS:
        return heroes_feather.create_game(case, *args)
    if case['steps'] in heroes_entrana.STEPS:
        return heroes_entrana.create_game(case, *args)
    return create_base_game(case, *args)


def seed_config(case):
    if route := additional_route(case):
        return route.seed(case)
    if case['steps'] == ['completion']:
        return heroes_full.seed(case)
    if case['steps'] in heroes_dungeon.STEPS:
        return heroes_dungeon.seed(case)
    if case['steps'] in heroes_reward.STEPS:
        return heroes_reward.seed(case)
    if case['fixture'].get('group') == 'gang-pair':
        return heroes_partner.seed(case)
    if case['steps'] in black_arm_solo.STEPS:
        return black_arm_solo.seed(case)
    if case['steps'] in gang_solo.STEPS:
        return gang_solo.seed(case)
    if case['steps'] in heroes_eel_finish.STEPS:
        return heroes_eel_finish.seed(case)
    if case['steps'] in heroes_eel.STEPS:
        return heroes_eel.seed(case)
    if case['steps'] in heroes_feather.STEPS:
        return heroes_feather.seed(case)
    if case['steps'] in heroes_entrana.STEPS:
        return heroes_entrana.seed(case)
    if case['steps'] in ice_gloves.STEPS:
        return ice_gloves.seed(case)
    if case['steps'] in ice_lair.STEPS:
        return ice_lair.seed(case)
    if case['steps'] in rockslide.STEPS:
        return rockslide.seed(case)
    if 'ice-kit' in case['steps']:
        return ice_bench.seed(case)
    if case['steps'] not in (['preflight'], ['accept'], ['preflight', 'accept']):
        raise ValueError('Only preflight through Entrana is wired. Complete the selected checkpoint before running it.')
    config = make_seed(case['values']['gang'], case.get('reason'))
    pack = case['fixture']['slots']
    config['inventory'] = [{'id': 1925, 'count': 1} for _ in range(pack)]
    if case['fixture'].get('start'):
        config['position'] = dict(zip(('x','z','level'), case['fixture']['start']))
    return config


def verify(case, state, accepted=False):
    config = seed_config(case)
    missing = case.get('reason')
    player = state['player']
    assert state['inGame'] and not player['isDead'] and player['hp'] > 0, 'Expected living player'
    tile = [player[k] for k in ('worldX', 'worldZ', 'level')]
    if accepted:
        assert tile[2] == 0 and max(abs(tile[0]-2904), abs(tile[1]-3510)) <= 12, tile
    else:
        assert tile == [config['position'][k] for k in ['x', 'z', 'level']], tile
    journal = state['questJournal']
    assert journal['7363'] == ('in-progress' if accepted else 'not-started'), 'Wrong Heroes’ Quest status'
    for name, key in COMPONENTS.items():
        assert journal[key] == ('not-started' if missing == name else 'complete'), name
    assert state['questPoints'] == (54 if missing == 'points' else 55), 'Incorrect quest point total'
    assert not state['equipment'] and not state['dialog']['isOpen'] and state['modalInterface'] == -1
    assert sorted((i['id'], i['count']) for i in state['inventory']) == [(1925, 1)] * len(config['inventory'])
    return dict(questPoints=state['questPoints'], journal=journal['7363'], slots=len(state['inventory']),
                prerequisites={key: journal[key] for key in COMPONENTS.values()}, tile=tile)


def exercise(game, case, initial):
    if route := additional_route(case):
        return route.exercise(game, case, initial)
    if case['steps'] == ['completion']:
        return heroes_full.exercise(game, case, initial)
    if case['steps'] in heroes_dungeon.STEPS:
        return heroes_dungeon.exercise(game, case, initial)
    if case['steps'] in heroes_reward.STEPS:
        return heroes_reward.exercise(game, case, initial)
    if case['fixture'].get('group') == 'gang-pair':
        return heroes_partner.exercise(game, case, initial)
    if case['steps'] in black_arm_solo.STEPS:
        return black_arm_solo.exercise(game, case, initial)
    if case['steps'] in gang_solo.STEPS:
        return gang_solo.exercise(game, case, initial)
    if case['steps'] in heroes_eel_finish.STEPS:
        return heroes_eel_finish.exercise(game, case, initial)
    if case['steps'] in heroes_eel.STEPS:
        return heroes_eel.exercise(game, case, initial)
    if case['steps'] in heroes_feather.STEPS:
        return heroes_feather.exercise(game, case, initial)
    if case['steps'] in heroes_entrana.STEPS:
        return heroes_entrana.exercise(game, case, initial)
    if case['steps'] in ice_gloves.STEPS:
        return ice_gloves.exercise(game, case, initial)
    if case['steps'] in ice_lair.STEPS:
        return ice_lair.exercise(game, case, initial)
    if case['steps'] in rockslide.STEPS:
        return rockslide.exercise(game, case, initial)
    if 'ice-kit' in case['steps']:
        return ice_bench.exercise(game, case, initial)
    snapshot = verify(case, initial)
    if 'accept' in case['steps']:
        return test_acceptance(game, case, initial, snapshot)
    stale = 'R02' in case['scenarios']
    task = game.start_script('control/tasks/quests/heroes-quest.ts',
                             env={'RS_HEROES_STOP':'preflight'}, preload=[HERE / 'stale.ts'] if stale else [])
    blocked = case['outcome'] == 'block'
    assert task.wait() == int(blocked), 'Unexpected controller exit, inspect task.log'
    prefix = '[rs-activity-audit] '
    events = [json.loads(row[len(prefix):]) for row in (game.directory / 'task.log').read_text().splitlines()
              if row.startswith(prefix)]
    assert not any(e['kind'] == 'action' for e in events), 'Unexpected gameplay dispatch'
    entry, = [e for e in events if e['name'] == 'heroes-entry']
    event, = [e for e in events if e['name'] == 'heroes-preflight-result']
    assert event['tick'] > entry['state']['tick'] >= initial['tick']
    assert event['step'] == ('blocked' if blocked else 'eligible')
    assert event.get('reason') == case.get('reason')
    assert event['questPoints'] == snapshot['questPoints'] and event['journal'] == snapshot['journal']
    assert verify(case, game.state()) == snapshot
    evidence = dict(snapshot, decision=event['step'], reason=event.get('reason'), actions=0,
                    entryTick=entry['state']['tick'], decisionTick=event['tick'])
    faults = {}
    if stale:
        fault, = [e for e in events if e['name'] == 'heroes-stale-probe']
        assert fault['tick'] < event['tick'], 'Stale frame was accepted'
        faults['R02'] = fault
    if 'I01' in case['scenarios']:
        assert snapshot['slots'] == 28
        faults['I01'] = {'unchangedSlots': 28}
    if 'Q01' in case['scenarios']:
        faults['Q01'] = evidence
    result = dict(outcome=case['outcome'], checks={'decision': evidence}, faults=faults)
    if blocked:
        result['reason'] = case['reason']
    else:
        result['handoffs'] = [dict(step='preflight', tick=event['tick'], evidence=evidence)]
    return result


def records(path, prefix):
    return [json.loads(line[len(prefix):]) for line in path.read_text().splitlines() if line.startswith(prefix)]


def acceptance_choices(events):
    expected = ["I'm a hero, may I apply to join?", "I'll start looking for all those things then."]
    attempts = [e for e in events if e['name'] == 'clickDialogOption' and e.get('option') != 'Click here to continue']
    # Raw action audits include an attempted click rejected by the client guard.
    # Count actual dispatches and only allow these specific validation failures.
    for event in attempts:
        if event['outcome'] == 'dispatched':
            continue
        assert event['outcome'] == 'failed' and event.get('resultPhase') == 'validation'
        assert event.get('reason') == 'stale_dialog' and event.get('option') in expected
    dispatched = [e['option'] for e in attempts if e['outcome'] == 'dispatched']
    assert dispatched == expected, dispatched
    return dispatched


def test_acceptance(game, case, initial, snapshot):
    fixture = case['fixture']
    mode = fixture.get('fault', '')
    preloads = [HERE / 'stale.ts'] if 'R02' in case['scenarios'] else []
    if mode:
        preloads.append(HERE / 'accept-faults.ts')
    task = game.start_script('control/tasks/quests/heroes-quest.ts', preload=preloads,
                             env={'RS_HEROES_FAULT': mode, 'RS_HEROES_STOP': 'accept'})
    restart = mode == 'restart'
    exit_code = task.wait()
    assert exit_code == (143 if restart else 0), f'Unexpected acceptance exit {exit_code}, inspect task.log'
    events = records(game.directory / 'task.log', '[rs-activity-audit] ')
    planned = {}
    if restart:
        assert case['steps'] == ['accept'] and game.lite.poll() is None
        cut, = [e for e in events if e['name'] == 'heroes-fault']
        assert cut['component'] == 7363 and cut['signal'] == 'SIGTERM' and cut['dispatched']
        assert cut['after']['journal'] == 'in-progress' and cut['after']['modal'] == 8134
        assert not any(e['name'] in ('heroes-accepted', 'quest-journal-read') for e in events)
        committed = game.state()
        assert committed['questJournal']['7363'] == 'in-progress' and committed['questPoints'] == 55
        assert committed['player']['lifeId'] == cut['lifeId'] == initial['player']['lifeId']
        assert committed['inventory'] == initial['inventory'] and committed['equipment'] == initial['equipment']
        resumed = game.start_script('control/tasks/quests/heroes-quest.ts', log='resume.log',
                                    env={'RS_HEROES_STOP': 'accept'})
        assert resumed.wait() == 0 and game.lite.poll() is None, 'Resume failed, inspect resume.log'
        second = records(game.directory / 'resume.log', '[rs-activity-audit] ')
        decision, = [e for e in second if e['name'] == 'heroes-preflight-result']
        assert decision['step'] == 'resume' and decision['journal'] == 'in-progress'
        assert decision['tick'] > cut['after']['tick'] and decision['questPoints'] == 55
        assert not any(e['name'] in ('interactNpc', 'talkToNpc', 'clickDialogOption') for e in second)
        planned['1'] = dict(exit=exit_code, interruption=cut, resumeTick=decision['tick'], repeatedDialogue=False)
        events += second

    def named(name):
        return [e for e in events if e['name'] == name]
    entry = named('heroes-preflight-result')[0]
    assert entry['step'] == 'eligible' and entry['tick'] >= initial['tick'] and entry['questPoints'] == 55
    accepted, = named('heroes-accepted')
    assert accepted['tick'] > entry['tick'] and accepted['journal'] == 'in-progress'
    read, = named('quest-journal-read')
    assert read['component'] == 7363 and read['status'] == 'in-progress' and read['outcome'] == 'complete'
    if restart:
        assert accepted['lifeId'] == cut['lifeId'] and accepted['tick'] > decision['tick']
    text = accepted['objectives'].lower()
    gang = 'phoenix gang' if case['values']['gang'] == 'phoenix' else 'black arm gang'
    assert gang in text, 'Wrong gang in the journal'
    assert all(s in text for s in ['entranan firebird feather', 'cooked lava eel', "master thief's armband"])
    choices = acceptance_choices(events)
    actual = verify(case, game.state(), True)
    assert actual['slots'] == snapshot['slots']
    faults = {}
    proof = dict(actual, objectives=accepted['objectives'], choices=choices, lifeId=accepted['lifeId'])
    if 'Q01' in case['scenarios']:
        faults['Q01'] = proof
    if 'I01' in case['scenarios']:
        assert actual['slots'] == 28
        faults['I01'] = {'unchangedSlots': 28}
    if 'R02' in case['scenarios']:
        stale, = named('heroes-stale-probe')
        assert stale['tick'] < entry['tick']
        faults['R02'] = stale
    if mode:
        fault, = named('heroes-fault')
        assert fault['fault'] == mode and fault['tick'] < accepted['tick']
        gap = mode in ('gap-open', 'gap-closed')
        assert fault['before']['journal'] == ('in-progress' if restart or gap else 'not-started')
        if gap:
            frame, = named('heroes-gap-frame')
            resumed, = named('quest-dialogue-observation-resumed')
            page = 7 if mode == 'gap-open' else 8
            assert fault['signal'] == 'waitForTicks(2) safety timeout - no state updates received'
            assert fault['page'] == page and not fault['dispatched']
            assert fault['before'] == fault['after'] and fault['before']['dialog'] == (page == 7)
            assert fault['before']['modal'] == -1 and frame['journal'] == 'in-progress'
            assert frame['inGame'] and frame['hp'] > 0
            assert fault['lifeId'] == frame['lifeId'] == resumed['lifeId'] == accepted['lifeId'] == initial['player']['lifeId']
            assert fault['tick'] == resumed['fromTick'] < frame['tick'] <= resumed['tick'] < accepted['tick']
            assert len(game.scripts) == 1 and not named('heroes-death')
            talk, = named('talkToNpc')
            button, = named('clickComponent')
            assert talk['target']['id'] == 796 and talk['outcome'] == 'dispatched'
            assert button['parameters']['componentId'] == 7363 and button['outcome'] == 'dispatched'
            clicks = [e for e in named('clickDialogOption') if e['outcome'] == 'dispatched']
            cont = 'Click here to continue'
            assert [e['option'] for e in clicks] == [cont, cont, choices[0], cont, cont, cont, choices[1], cont, cont]
            before, after = clicks[page], clicks[8] if page == 7 else button
            assert before['after']['tick'] <= fault['tick'] and after['before']['tick'] >= resumed['tick']
            start, end = events.index(fault), events.index(resumed)
            assert events.index(before) < start < events.index(frame) < end < events.index(after)
            assert not any(e['kind'] == 'action' for e in events[start+1:end])
            fault.update(observed=frame, resumed=resumed, clicks=len(clicks), journalButtonTick=button['before']['tick'])
        if mode in ('dialog', 'zero', 'rejected', 'movement'):
            assert not fault['dispatched']
        if mode == 'movement':
            assert named('heroes-approach-missing') and actual['tile'] != snapshot['tile']
        if mode == 'late':
            assert fault['after']['tick'] > fault['tick'] and fault['dispatched']
        for label in fixture['injected']:
            faults[label] = planned['1'] if restart else fault
    if game.deaths:
        trace = records(game.directory / 'engine.log', '[heroes-death] ')
        assert [v['event'] for v in trace] == ['death','zero-hp','respawn','return'] * game.deaths + ['accepted'], trace
        deaths = named('heroes-death')
        revivals = named('heroes-respawn')
        assert len(deaths) == len(revivals) == game.deaths
        for old, new in zip(deaths, revivals):
            assert old['lifeId'] == new['previousLife'] != new['lifeId']
            assert new['state']['player']['hp'] > 0
            assert old['state']['tick'] < new['state']['tick'] < accepted['tick']
            for event in events:
                if event['kind'] != 'action' or event['outcome'] != 'dispatched':
                    continue
                prior = event['before']
                assert prior['player']['hp'] > 0, 'Action dispatched without a living player'
                assert not old['state']['tick'] < prior['tick'] < new['state']['tick'], 'Dispatch before respawn'
        faults['C01'] = dict(engine=trace, deaths=deaths, revivals=revivals)
    handoffs = [dict(step='accept', tick=accepted['tick'], evidence=proof)]
    if case['steps'][0] == 'preflight':
        handoffs.insert(0, dict(step='preflight', tick=entry['tick'], evidence=dict(snapshot, decision=entry['step'])))
    return dict(outcome='pass', checks={'acceptance':proof}, handoffs=handoffs, faults=faults, plannedStops=planned)


def verify_reload(game, case, live, reloaded):
    if route := additional_route(case):
        return route.reload(game, case, live, reloaded)
    if case['steps'] == ['completion']:
        return heroes_full.reload(game, case, live, reloaded)
    if case['steps'] in heroes_dungeon.STEPS:
        return heroes_dungeon.reload(game, case, live, reloaded)
    if case['steps'] in heroes_reward.STEPS:
        return heroes_reward.reload(game, case, live, reloaded)
    if case['fixture'].get('group') == 'gang-pair':
        return heroes_partner.reload(game, case, live, reloaded)
    if case['steps'] in black_arm_solo.STEPS:
        return black_arm_solo.reload(game, case, live, reloaded)
    if case['steps'] in gang_solo.STEPS:
        return gang_solo.reload(game, case, live, reloaded)
    if case['steps'] in heroes_eel_finish.STEPS:
        return heroes_eel_finish.reload(game, case, live, reloaded)
    if case['steps'] in heroes_eel.STEPS:
        return heroes_eel.reload(game, case, live, reloaded)
    if case['steps'] in heroes_feather.STEPS:
        return heroes_feather.reload(game, case, live, reloaded)
    if case['steps'] in heroes_entrana.STEPS:
        return heroes_entrana.reload(game, case, live, reloaded)
    if case['steps'] in ice_gloves.STEPS:
        return ice_gloves.reload(game, case, live, reloaded)
    if case['steps'] in ice_lair.STEPS:
        return ice_lair.reload(game, case, live, reloaded)
    if case['steps'] in rockslide.STEPS or 'ice-kit' in case['steps']:
        return ice_bench.reload(game, case, live, reloaded)
    accepted = 'accept' in case['steps']
    saved = verify(case, reloaded, accepted)
    assert verify(case, live, accepted) == saved, 'Checkpoint changed after reload'
    stage = saved_stage(game.directory / 'checkpoint.sav')
    assert stage == int(accepted), f'Unexpected saved stage {stage}'
    return {'saved-checkpoint': dict(saved, stage=stage)}
