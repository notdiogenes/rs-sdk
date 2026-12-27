"""Troll Stronghold handoff fixtures. Death Plateau is complete and scouted."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal
from suite import require

SCRIPT = 'control/tasks/quests/troll-stronghold.ts'
JOURNAL, TALISMAN, CELL_KEY = 191, 1458, 3136
KIT = [dict(id=i, count=1, slot=s) for i, s in [(1333, 3), (1101, 4), (3105, 10)]]


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def seed_config(case):
    load = case['fixture']
    skills = dict(Agility=15, Prayer=43)
    if case['steps'] == ['completed']:
        full = load.get('full')
        bag = dt.items(TALISMAN, (995, 500), *([385] * 26)) if full else dt.items(TALISMAN)
        return dt.fixture(3012, 3355, bag, dt.items((385, 20)), skills,
                          {314: 80, 315: 8, 317: 50, 318: 62}, equipment=KIT if full else [])
    if case['steps'] == ['godric', 'dunstan']:
        bag = dt.items(*([385] * 10)) + (dt.items(CELL_KEY) if load.get('key') else [])
        return dt.fixture(2852, 10105, bag, [], skills, {314: 80, 315: 8, 317: 30, 318: 28}, equipment=KIT)
    require(case['steps'] == ['dunstan'], 'Unwired Troll Stronghold stage')
    return dt.fixture(2919, 3576, dt.items(385, 385, (995, 2)), [], skills,
                      {314: 80, 315: 8, 317: 40, 318: 30}, equipment=KIT)


def exercise(game, case, initial):
    config = seed_config(case)
    if case['steps'] == ['completed']:
        return dt_terminal.exercise(game, case, initial, config, SCRIPT, JOURNAL, 2)
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress', 1)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 1, {TALISMAN: 1, CELL_KEY: 0})
    x, z, level = dt.tile(final)
    require(not level and abs(x - 2919) <= 8 and abs(z - 3576) <= 8, 'Unexpected Dunstan landing')
    require(not any(e['name'] in ('troll-stronghold-supplies', 'bankWithdraw') for e in rows),
            'Unexpected combat preparation')
    entry = next(e for e in rows if e['name'] == 'quest-journal-read' and e['component'] == JOURNAL)
    rescued = next(i for i, e in enumerate(rows) if e['name'] == 'quest-journal-read' and
                   e['component'] == JOURNAL and 'godric' in e['checkpoints'])
    require(any(e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 1082
                for e in rows[rescued + 1:]), 'No Dunstan conversation after rescue')
    proof = dict(tile=dt.tile(final), points=final['questPoints'], talismans=1)
    checks = {'handoff': proof, 'clock': dt_terminal.clock(game)}
    faults = {}
    handoffs = []
    if case['steps'][0] == 'godric':
        require('prison' in entry['checkpoints'] and 'godric' not in entry['checkpoints'], 'Wrong prison entry')
        unlock, = [i for i, e in enumerate(rows[:rescued]) if e['name'] == 'interactLoc'
                   and e['parameters']['locId'] == 3767 and e['outcome'] == 'dispatched']
        key, = [e for e in rows[:unlock] if e['name'] == 'troll-stronghold-cell-key']
        require(key['carried'] == 1 and key['itemId'] == CELL_KEY, 'Expected one cell key before unlock')
        tick = next(e['before']['tick'] for e in rows[rescued + 1:] if 'tick' in (e.get('before') or {}))
        handoffs.append(dict(step='godric', tick=tick, evidence=rows[rescued]))
        if target := case.get('supplyTarget'):
            skill = next(s['baseLevel'] for s in initial['skills'] if s['name'] == 'Thieving')
            require(skill == 1 and not dt.counts(initial['inventory'])[CELL_KEY], 'Expected no key or pickpocket')
            faults['I02'] = dict(missing=CELL_KEY, thieving=skill)
            defeat, = [e for e in rows[:unlock] if e['name'] == 'combat-defeat-observed'
                       and e.get('targetId') in (1126, 1128) and e['hp'] == 0]
            pickup, = [e for e in rows[:unlock] if e['name'] == 'pickupItem' and
                       e['parameters']['itemId'] == CELL_KEY and e['outcome'] == 'dispatched']
            require(defeat['tick'] <= pickup['before']['tick'] <= key['tick'] <= rows[unlock]['before']['tick'],
                    'Key pickup not between Twig defeat and cell unlock')
            checks['source-' + target['source']] = dict(tick=key['tick'], defeat=defeat)
            checks['required-items'] = dict(id=key['itemId'], count=key['carried'], usedAt=rows[unlock]['before']['tick'])
    else:
        require('godric' in entry['checkpoints'] and not any(e['name'] == 'troll-stronghold-godric'
                for e in rows), 'Repeated rescue after Godric was free')
    handoffs.append(dict(step='dunstan', tick=final['tick'], evidence=proof))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def verify_reload(game, case, live, reloaded):
    if case['steps'] == ['completed']:
        return dt_terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    proof = dt.reload_check(live, reloaded, JOURNAL, {TALISMAN: 1, CELL_KEY: 0})
    return {'saved-checkpoint': proof}
