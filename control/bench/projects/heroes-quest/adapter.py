"""Read-only Heroes' Quest eligibility checkpoint in a disposable world."""
import json
from pathlib import Path

from heroes_seeds import make_seed

HERE = Path(__file__).resolve().parent
COMPONENTS = {'shield': '7345', 'lost-city': '7367', 'merlin': '7368', 'dragon': '7383'}


def seed_config(case):
    if case['steps'] != ['preflight']:
        raise ValueError('Only preflight is wired. Complete the selected checkpoint before running it.')
    config = make_seed(case['values']['gang'], case.get('reason'))
    pack = case['fixture']['slots']
    config['inventory'] = [{'id': 1925, 'count': 1} for _ in range(pack)]
    return config


def verify(case, state):
    config = seed_config(case)
    missing = case.get('reason')
    player = state['player']
    assert state['inGame'] and not player['isDead'] and player['hp'] > 0, 'Expected living player'
    assert [player[k] for k in ('worldX', 'worldZ', 'level')] == [2904, 3510, 0], 'Unexpected guild tile'
    journal = state['questJournal']
    assert journal['7363'] == 'not-started', 'Preflight changed Heroes’ Quest'
    for name, key in COMPONENTS.items():
        assert journal[key] == ('not-started' if missing == name else 'complete'), name
    assert state['questPoints'] == (54 if missing == 'points' else 55), 'Incorrect quest point total'
    assert not state['equipment'] and not state['dialog']['isOpen'] and state['modalInterface'] == -1
    assert sorted((i['id'], i['count']) for i in state['inventory']) == [(1925, 1)] * len(config['inventory'])
    return dict(questPoints=state['questPoints'], journal=journal['7363'], slots=len(state['inventory']),
                prerequisites={key: journal[key] for key in COMPONENTS.values()}, tile=[2904, 3510, 0])


def exercise(game, case, initial):
    snapshot = verify(case, initial)
    stale = 'R02' in case['scenarios']
    task = game.start_script('control/tasks/quests/heroes-quest.ts',
                             preload=[HERE / 'stale.ts'] if stale else [])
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


def verify_reload(game, case, live, reloaded):
    saved = verify(case, reloaded)
    assert verify(case, live) == saved, 'Checkpoint changed after reload'
    return {'saved-checkpoint': saved}
