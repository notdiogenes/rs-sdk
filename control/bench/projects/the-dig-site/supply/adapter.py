"""Separate full-route supply diagnostics for the examiner and both winches."""
from pathlib import Path
import runpy
import sys

BENCH = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(BENCH))
import dt_campaign as dt
import dt_terminal as terminal
from suite import require

EAST = runpy.run_path(str(BENCH / 'dt-east.py'))
SCRIPT = 'control/tasks/quests/the-dig-site.ts'
JOURNAL, REWARD = 7354, {2357: 2}
START = [1978, 1609, 954, 954, 229, 973, 233, 590, 385, 385]
SHOPS = {590: {'arhein', 'ardougne', 'khazard', 'lumbridge', 'falador', 'rimmington', 'varrock', 'edgeville',
               'alkharid', 'burthorpe', 'yanille'}, 1978: {'tea-seller'}, 954: {'arhein', 'ardougne', 'khazard'}, 229: {'jatix'}, 233: {'jatix'},
         1059: {'thessalia'}, 1061: {'thessalia'}}


def prepare_game(game, case):
    return terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def seed_config(case):
    route = case['fixture']['route']
    if route in ('dig-mix', 'dig-tied'):
        return dict(EAST['CASES'][route][1], equipment=[])
    require(route == 'exam', 'Unsupported examination fixture')
    item = case.get('supplyTarget', {}).get('id')
    pack = START.copy()
    if item in (1059, 1061, 1609):
        pack.remove(1609)
        pack.extend([1059, 1061])
    pack = [i for i in pack if i != item]
    return dt.fixture(3361, 3341, dt.items(*pack), [], EAST['SKILLS'])


def permit_proof(rows, route, target):
    proof = EAST['verify_case'](route, rows)
    item = target['id']
    require((item, 1) in proof['loadouts'], 'Missing banked progress')
    # The first saved bank slot contains the named intermediate.
    withdrawal = next(r for r in rows if r['name'] == 'bankWithdraw')
    require(withdrawal['parameters']['slot'] == 0 and withdrawal['parameters']['amount'] == 1,
            'Unexpected first withdrawal')
    mix = next(r for r in rows if r['name'] == 'useItemOnItem')
    tick = withdrawal['before']['tick']
    require(tick < mix['before']['tick'], 'Banked stock arrived after mixing')
    return dict(tick=tick, beforeMix=mix['before']['tick'], held=1, source=target['source'],
                mixed=proof['mixed'], uses=proof['itemAndLoc'], loadouts=proof['loadouts'])


def exam_proof(rows, target):
    index = next(i for i, r in enumerate(rows) if r['name'] == 'talkToNpc' and r.get('target', {}).get('id') == 618)
    examiner = rows[index]['before']['tick']
    if not target:
        return dict(examiner=examiner)
    item, required = target['id'], target['count']
    proof = dict(examiner=examiner, source=target['source'])
    if item in (973, 1609):
        # These finds become legal only after the first exam. Confirm the
        # correct soil, trowel dispatch, gain and subsequent use in order.
        source = 'training-soil' if item == 973 else 'level-one-soil'
        result = next(i for i, r in enumerate(rows) if r['name'] == 'requirement-satisfied'
                      and r.get('itemId') == item and r.get('source') == source)
        require(result > index and rows[result]['carried'] == required, 'Unexpected excavation count')
        dig = next(r for r in reversed(rows[index:result]) if r['name'] == 'useItemOnLoc'
                   and r['item']['id'] == 676 and r['parameters']['locId'] in (2376, 2377, 2378))
        use = next(r for r in rows[result:] if (item == 973 and r['name'] == 'useItemOnItem' and r['item']['id'] == 233)
                   or (item == 1609 and r['name'] == 'talkToNpc' and r.get('target', {}).get('id') == 617))
        tick = dig['before']['tick']
        require(examiner < tick < use['before']['tick'], 'Excavation outside the legal handoff')
        proof.update(tick=tick, held=rows[result]['carried'], soil=dig['parameters']['locId'],
                     nextAction=use['before']['tick'])
    else:
        prefix = rows[:index]
        purchases = [r for r in prefix if r['name'].endswith('-purchase') and r.get('itemId') == item
                     and r.get('acquired', 0) > 0]
        require(purchases and sum(r['acquired'] for r in purchases) == required and
                all(r['source'] in SHOPS[item] and r['coinsSpent'] > 0 for r in purchases), 'Wrong purchase')
        receipts = [r for r in prefix if r['name'] == 'requirement-satisfied' and r.get('itemId') == item]
        require(receipts and receipts[-1]['carried'] == required, 'Missing exact pre-exam acquisition')
        tick = purchases[-1]['state']['tick']
        require(tick <= examiner, 'Purchased after the first examiner dialogue')
        proof.update(tick=tick, held=receipts[-1]['carried'],
                     orders=[{k: r[k] for k in ('source', 'requested', 'acquired', 'coinsSpent')} for r in purchases])
    return proof


def exercise(game, case, initial):
    route = case['fixture']['route']
    config = seed_config(case)
    dt.check_entry(game, config, initial, JOURNAL, 'not-started' if route == 'exam' else 'in-progress', 0)
    final, _ = dt.finish(game, SCRIPT, initial, JOURNAL, 2, REWARD)
    rows = EAST['read_events'](game.directory / 'task.log')
    target = case.get('supplyTarget')
    proof = exam_proof(rows, target) if route == 'exam' else permit_proof(rows, route, target)
    checks, faults = dict(route=proof, clock=terminal.clock(game)), {}
    if target:
        item = target['id']
        carried = dt.counts(config['inventory'] + config['equipment'])[item]
        stored = dt.counts(config['bank'])[item]
        require(not carried and stored == int(route != 'exam'), 'Invalid starting shortage')
        faults['I02'] = dict(missing=item, carried=carried, banked=stored)
        checks['source-' + target['source']] = dict(tick=proof['tick'], carried=proof['held'])
        checks['required-items'] = dict(id=item, count=proof['held'])
    require(not dt.counts(final['inventory'])[699], 'Tablet still present')
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=[dict(
        step=case['steps'][-1], tick=final['tick'], evidence=dict(bars=2, points=2, tile=dt.tile(final)))])


def verify_reload(game, case, live, reloaded):
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL, REWARD)}
