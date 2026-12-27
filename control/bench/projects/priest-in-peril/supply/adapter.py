"""Selected full routes from the isolated Priest in Peril supply fixtures."""
from pathlib import Path
import runpy
import sys

BENCH = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(BENCH))
import dt_campaign as dt
import dt_terminal as terminal
from suite import require

EAST = runpy.run_path(str(BENCH / 'dt-east.py'))
SCRIPT = 'control/tasks/quests/priest-in-peril.ts'
JOURNAL, REWARD, SURFACE = 8115, {2952: 1}, [3405, 3506, 0]


def prepare_game(game, case):
    return terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def seed_config(case):
    name = case['fixture']['route']
    if name == 'priest-stocked':
        return dt.fixture(3253, 3420, [], dt.items((1436, 50), 1925, (385, 2)))
    require(name in ('priest-food', 'priest-bucket', 'priest-essence'), 'Unsupported Priest supply case')
    return dict(EAST['CASES'][name][1], equipment=[])


def supply_proof(rows, name, target):
    # The original driver checks the actual kit before Roald, both withdrawals,
    # meal reservation and (only for an essence deficit) fifty banked units.
    proof = EAST['verify_case'](name, rows)
    if target is None:
        return proof
    item, source = target['id'], target['source']
    first = next(i for i, r in enumerate(rows)
                 if r['name'] == 'talkToNpc' and r.get('target', {}).get('id') == 648)
    prefix = rows[:first]
    held = proof['briefing']['pack'][{1436: 'Rune essence', 1925: 'Bucket', 1891: 'Cake'}[item]]
    require(held == target['count'], 'Incorrect briefing stock for the selected route')
    events = [r for r in prefix if r['name'] == 'requirement-satisfied' and r.get('source') == source]
    require(len(events) == 1, 'Missing or repeated supply source')
    event = events[0]
    if item == 1436:
        require(event['banked'] == event['target'] == 50 and event['itemId'] == item,
                'Expected 50 freshly mined units')
        batches = [r['quantity'] for r in prefix if r['name'] == 'mining-haul-confirmed'
                   and r['resource'] == 'essence' and r['mode'] == 'bank']
        require(sum(batches) == 50, 'Unexpected mining total')
        after = prefix[prefix.index(event) + 1:]
        loads = [e for e in after if e['name'] == 'bankWithdraw' and e['parameters']['amount'] == held]
        require(len(loads) == 1, 'Expected a single first load after the mine')
        tick = loads[0]['before']['tick']
        proof['batches'] = batches
    else:
        require(event['carried'] == held and event['target'] == held, 'Wrong acquisition delta')
        tick = event['state']['tick']
    require(tick <= proof['briefing']['talkTick'], 'Acquired the item after starting the briefing')
    proof.update(tick=tick, source=source, item=item, held=held)
    return proof


def exercise(game, case, initial):
    config = seed_config(case)
    dt.check_entry(game, config, initial, JOURNAL, 'not-started', 0)
    require(initial['questJournal']['7335'] == 'not-started', 'Expected no Rune Mysteries credit')
    name = case['fixture']['route']
    mining = name == 'priest-essence'
    final, _ = dt.finish(game, SCRIPT, initial, JOURNAL, 2 if mining else 1, REWARD, SURFACE)
    require(final['questJournal']['7335'] == ('complete' if mining else 'not-started'),
            'Wrong Rune Mysteries progress')
    rows = EAST['read_events'](game.directory / 'task.log')
    target = case.get('supplyTarget')
    proof = supply_proof(rows, name, target)
    checks, faults = dict(kit=proof, clock=terminal.clock(game)), {}
    if target:
        missing = target['id']
        require(not any(dt.counts(config[key])[missing] for key in ('inventory', 'equipment', 'bank')),
                'Tested item present before procurement')
        faults['I02'] = dict(missing=missing, source=proof['source'], held=proof['held'])
        checks['source-' + target['source']] = dict(tick=proof['tick'], carried=proof['held'])
        checks['required-items'] = dict(id=missing, count=proof['held'])
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=[dict(
        step=case['steps'][-1], tick=final['tick'], evidence=dict(wolfbane=1, points=final['questPoints'],
        runeMysteries=final['questJournal']['7335'], tile=dt.tile(final)))])


def verify_reload(game, case, live, reloaded):
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL, REWARD, SURFACE)}
