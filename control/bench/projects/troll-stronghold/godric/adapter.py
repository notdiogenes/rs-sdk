"""Isolated prison checkpoint. Stop before the first action toward Dunstan."""
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from struct import unpack_from
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
import dt_campaign as dt
import dt_terminal
from suite import require

spec = spec_from_file_location('troll_pair', HERE.parent / 'adapter.py')
pair = module_from_spec(spec)
spec.loader.exec_module(pair)
CELL = [2832, 10078, 0]
KIT = dt.counts(pair.KIT)
BAG = {385: 10}
BEFORE = {314: 80, 315: 8, 317: 30, 318: 28}
AFTER = {**BEFORE, 317: 40}


def seed_config(case):
    require(case['steps'] == ['godric'], 'Expected an isolated Godric rescue')
    return pair.seed_config(dict(case, steps=['godric', 'dunstan']))


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def progress(path):
    """Read the four quest variables from validated v6 and v10 saves."""
    dt.saved(path)  # version, magic, container and CRC checks
    data = path.read_bytes()
    dense = int.from_bytes(data[2:4], 'big') == 6
    pos = 4 + 5 + 13 + 2 + 4 + 21 * 5
    size = int.from_bytes(data[pos:pos + 2], 'big')
    pos += 2
    values = {}
    for index in range(size):
        if dense:
            value = int.from_bytes(data[pos:pos + 4], 'big')
            pos += 4
        else:
            index = int.from_bytes(data[pos:pos + 2], 'big')
            pos += 2
            value = 0
            while True:
                byte = data[pos]
                pos += 1
                value = (value << 7) | (byte & 127)
                if byte < 128:
                    break
        if index in BEFORE:
            values[index] = value
    return values


def check_journal(event, rescued):
    checkpoints = event['checkpoints']
    require(event['status'] == 'in-progress' and event['outcome'] == 'complete'
            and {'champion', 'stronghold', 'prison'} <= set(checkpoints)
            and ('godric' in checkpoints) == rescued, 'Unexpected Godric journal')


def marker(rows, name):
    mark, = [e for e in rows if e['name'] == name]
    require(mark['tile'] == CELL and mark['hp'] > 0 and mark['points'] == 1
            and mark['journal'] == 'in-progress' and dt.counts(mark['inventory']) == BAG
            and dt.counts(mark['equipment']) == KIT, 'Wrong Godric landing, stock or points')
    return mark


def proof(rows, case):
    """Verify one concrete debit, chronologically before the rescued journal."""
    held = case['fixture'].get('key', False)
    journal = [e for e in rows if e['name'] == 'quest-journal-read' and e['component'] == pair.JOURNAL]
    require(journal, 'No prison journal observed')
    check_journal(journal[0], False)
    key, = [e for e in rows if e['name'] == 'troll-stronghold-cell-key']
    unlock, = [e for e in rows if e['name'] == 'interactLoc' and e['parameters']['locId'] == 3767]
    debit = marker(rows, 'godric-debit')
    require(key['itemId'] == pair.CELL_KEY and key['carried'] == 1 and debit['dialog']
            and unlock['outcome'] == 'dispatched' and unlock['option'] == 'Unlock'
            and unlock['parameters'] ==
            dict(x=CELL[0], z=CELL[1], locId=3767, optionIndex=1)
            and rows.index(journal[0]) < rows.index(key) < rows.index(unlock) < rows.index(debit)
            and key['tick'] <= unlock['before']['tick'] < debit['tick'], 'Unconfirmed cell key use')
    require(not any(e['name'] in ('bankWithdraw', 'bankDeposit', 'talkToNpc', 'troll-stronghold-supplies')
                    for e in rows), 'Unexpected supply or NPC work')
    attacks = [e for e in rows if e['name'] == 'interactNpc']
    pickups = [e for e in rows if e['name'] == 'pickupItem']
    checks = dict(debit=dict(entry=journal[0]['checkpoints'], held=key['tick'],
                              unlock=unlock['before']['tick'], observed=debit))
    faults = {}
    if held:
        require(not attacks and not pickups and not case.get('supplyTarget'), 'Repeated key acquisition')
    else:
        require(case['supplyTarget'] == dict(id=3136, count=1, source='twig-combat'), 'Wrong key source')
        defeat, = [e for e in rows if e['name'] == 'combat-defeat-observed']
        picked, = pickups
        require(defeat['targetId'] in (1126, 1128) and defeat['hp'] == 0 and attacks
                and all(e['outcome'] == 'dispatched' and e.get('option') == 'Attack'
                        and e['target']['id'] in (1126, 1128) and e['parameters']['npcIndex'] == defeat['targetIndex']
                        and rows.index(journal[0]) < rows.index(e) < rows.index(defeat)
                        and e['before']['tick'] <= defeat['tick'] for e in attacks),
                'Unconfirmed Twig defeat or different target')
        require(picked['parameters']['itemId'] == pair.CELL_KEY and picked['outcome'] == 'dispatched'
                and rows.index(defeat) < rows.index(picked) < rows.index(key)
                and defeat['tick'] <= picked['before']['tick'] <= key['tick'], 'Wrong cell key pickup')
        checks['source-twig-combat'] = dict(tick=key['tick'], defeat=defeat, pickup=picked['before']['tick'],
                                             forms=[e['target']['id'] for e in attacks])
        checks['required-items'] = dict(id=3136, count=1, usedAt=unlock['before']['tick'])
        faults['I02'] = dict(missing=3136, thieving=1)
    if case['fixture'].get('interrupt'):
        require(rows[-1] == debit and len(journal) == 1, 'Did not stop at the committed debit')
    return checks, faults


def handoff(rows, resumed):
    mark = marker(rows, 'godric-rescued')
    require(rows[-1] == mark and not mark['dialog'] and not mark['modal']
            and rows[-2]['kind'] == 'phase' and rows[-2]['name'] == 'troll-stronghold-return',
            'Unsettled Godric handoff')
    if resumed:
        require(all(e['outcome'] == 'dispatched' and (e['name'] == 'closeModal' or
                    (e['name'] == 'clickComponent' and e['parameters'] == {'componentId': pair.JOURNAL}))
                    for e in rows if e['kind'] == 'action')
                and not any(e['name'] in ('troll-stronghold-godric', 'troll-stronghold-cell-key') for e in rows),
                'Repeated rescue or premature return on restart')
        relevant = rows
    else:
        debit = marker(rows, 'godric-debit')
        require(mark['lifeId'] == debit['lifeId'] and mark['tick'] > debit['tick'], 'Stale rescue observation')
        relevant = rows[rows.index(debit) + 1:]
    reads = [e for e in relevant if e['name'] == 'quest-journal-read' and e['component'] == pair.JOURNAL]
    require(reads, 'No rescue journal after cell unlock')
    for event in reads:
        check_journal(event, True)
    return dict(mark, checkpoints=reads[-1]['checkpoints'])


def check_state(state, settled=True):
    require(state['inGame'] and not state['player']['isDead'] and state['player']['hp'] > 0
            and dt.tile(state) == CELL and state['questJournal'][str(pair.JOURNAL)] == 'in-progress'
            and state['questPoints'] == 1 and dt.counts(state['inventory']) == BAG
            and dt.counts(state['equipment']) == KIT, 'Unexpected prison state')
    if settled:
        require(not state['dialog']['isOpen'] and not state['modalOpen'], 'Unsettled prison interface')


def checkpoint(game, live, reloaded, interrupted=False):
    path = game.directory / 'checkpoint.sav'
    check_state(live, not interrupted)
    check_state(reloaded)
    require(progress(path) == AFTER and dt.saved(path) == (BAG, KIT, {})
            and list(unpack_from('>HHB', path.read_bytes(), 4)) == CELL, 'Incorrect rescue save')
    require(live['questJournal'] == reloaded['questJournal'] and
            {s['name']: s['experience'] for s in live['skills']} ==
            {s['name']: s['experience'] for s in reloaded['skills']}, 'Journal or XP changed on reload')
    return dict(tile=CELL, tick=reloaded['tick'], points=1, varps=AFTER, inventory=BAG, equipment=KIT,
                bank={}, saveSha256=sha256(path.read_bytes()).hexdigest())


def invoke(game, cut, log):
    task = game.start_script(pair.SCRIPT, env=dict(RS_DT_STOP='godric', RS_GODRIC_CUT=cut),
                             preload=[HERE / 'boundary.mjs'], log=log)
    require(task.wait() == 86, 'Did not reach the requested Godric boundary')
    return dt.events(game, log)


def exercise(game, case, initial):
    config = seed_config(case)
    dt.check_entry(game, config, initial, pair.JOURNAL, 'in-progress', 1)
    require(progress(game.directory / 'initial.sav') == BEFORE and not config['bank']
            and dt.counts(initial['inventory'])[pair.CELL_KEY] == int(case['fixture'].get('key', False))
            and next(v['baseLevel'] for v in initial['skills'] if v['name'] == 'Thieving') == 1,
            'Unexpected quest flags, key source or pickpocket access')
    restart = case['fixture'].get('interrupt', False)
    rows = invoke(game, 'debit' if restart else 'rescue', 'task.log')
    checks, faults = proof(rows, case)
    require(checks['debit']['observed']['lifeId'] == initial['player']['lifeId'], 'Unexpected life change')
    checks['clock'] = dt_terminal.clock(game)
    stops = {'1': dict(exit=86, tick=rows[-1]['tick'], name=rows[-1]['name'])}
    if restart:
        # Keep the committed save and logs before the runner performs its final reload.
        live = game.state()
        checks['restart'] = checkpoint(game, live, game.reload(), interrupted=True)
        for file in ('checkpoint.sav', 'logout.log', 'reload-lite.log'):
            (game.directory / file).rename(game.directory / ('debit-' + file))
        rows = invoke(game, 'rescue', 'resume.log')
        stops['2'] = dict(exit=86, tick=rows[-1]['tick'], name=rows[-1]['name'])
    mark = checks['handoff'] = handoff(rows, restart)
    check_state(game.state())
    return dict(outcome='pass', checks=checks, faults=faults, plannedStops=stops,
                handoffs=[dict(step='godric', tick=mark['tick'], evidence=mark)])


def verify_reload(game, case, live, reloaded):
    return {'saved-checkpoint': checkpoint(game, live, reloaded)}
