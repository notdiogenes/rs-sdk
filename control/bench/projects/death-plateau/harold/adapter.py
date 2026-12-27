"""Observe one ordinary equipment-route drink, preserving the next stock."""
from collections import Counter
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parents[2]), str(HERE.parent)]
import chain
import dt_campaign as dt
import dt_terminal
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
MAP, ALE, SPECIAL, GP = 3104, 1905, 2028, 995
# Equipment varp, drink, merchant, unit price ceiling, minimum purse.
STAGES = {'ale': (40, ALE, 'tostig', 10, 101), 'special': (50, SPECIAL, 'blurberry-bar', 50, 1000)}
OPEN = 100 << 9
DRUNK = 1 << 25


def seed_config(case):
    stage, = case['steps']
    equipment, drink, _, _, purse = STAGES[stage]
    profile = case['fixture']['profile']
    require(profile in ('clean', 'drink-bank', 'buy', 'coin-bank', 'earn'), 'Unknown drink profile')
    short = profile in ('coin-bank', 'earn')
    coins = purse - 1 if short else 1050
    pack = dt.items(MAP, (GP, coins))
    if stage == 'ale':
        pack += dt.items(SPECIAL)
    if profile not in ('buy', 'drink-bank'):
        pack += dt.items(drink)
    bank = dt.items(drink) if profile == 'drink-bank' else dt.items(GP) if profile == 'coin-bank' else []
    return dt.fixture(2809, 3441, pack, bank, varps={314: equipment, 315: 8, 316: OPEN})


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def source_proof(case, rows, before):
    stage, = case['steps']
    _, drink, merchant, ceiling, purse = STAGES[stage]
    profile = case['fixture']['profile']
    target = case.get('supplyTarget')
    cfg = seed_config(case)
    start, stored = dt.counts(cfg['inventory']), dt.counts(cfg['bank'])
    seen = dt.counts(before['inventory'])

    def find(name):
        return [e for e in rows if e['name'] == name]

    def earned(name):
        return [e for e in find(name) if e.get('itemId') == GP and e.get('target') == purse]

    # First verify bank precedence, including the actual shortage observed at departure.
    if profile != 'clean':
        item = GP if profile in ('coin-bank', 'earn') else drink
        count = purse if item == GP else 1
        source = 'bank' if stored else 'citizens' if item == GP else merchant
        require(target == dict(id=item, count=count, source=source) and start[item] == count - 1,
                'Wrong source binding or missing one-unit shortage')
        bank_checks = [e for e in find('quest-bank-withdrawals')
                       if any(s['id'] == item and s['count'] >= count for s in e['supplies'])]
        require(bank_checks, 'Missing bank check for the requested item')
    withdrawals = find('bankWithdraw')
    purchases = find('supply-shop-purchase')
    attempts = find('quest-coin-pickpocket')
    require(not find('bankDeposit') and not find('quest-coin-pickup'), 'Unexpected deposit or coin pickup')
    require(len(withdrawals) == int(bool(stored)) and len(purchases) == int(profile == 'buy')
            and bool(attempts) == (profile == 'earn'), 'Unexpected or repeated acquisition')
    expected = start.copy()
    evidence = {}
    if stored:
        take, = withdrawals
        require(take['outcome'] == 'dispatched' and take['parameters'] == dict(slot=0, amount=1),
                'Expected a single withdrawal of the only banked unit')
        expected.update(stored)
        evidence = dict(tick=take['before']['tick'], withdrawal=take)
    elif profile == 'buy':
        quote, = find('supply-shop-stock')
        sale, = purchases
        require(rows.index(quote) < rows.index(sale)
                and quote['itemId'] == sale['itemId'] == drink and quote['source'] == sale['source'] == merchant
                and quote['stock'] > 0 and quote['coins'] == start[GP] and sale['before'] == 0
                and quote['requested'] == sale['requested'] == sale['quantity'] == sale['acquired'] == 1
                and 0 < quote['price'] == sale['coinsSpent'] <= ceiling, 'Invalid quote, acquisition or payment')
        outcome, = [e for e in find('requirement-satisfied') if e.get('itemId') == drink]
        require(outcome['source'] == merchant and outcome['carried'] == 1, 'Unverified merchant handoff')
        expected[GP] -= sale['coinsSpent']
        expected[drink] = 1
        evidence = dict(tick=sale['state']['tick'], quote=quote, purchase=sale, satisfied=outcome)
    elif profile == 'earn':
        funded, = earned('requirement-satisfied')
        gains = [e for e in attempts if e['after'] > e['before']]
        require(len(gains) == 1 and all(e['source'] == 'citizens' and e['target'] == purse for e in attempts)
                and funded['source'] == 'citizens' and gains[0]['before'] == start[GP]
                and gains[0]['after'] == funded['carried'] >= purse, 'Unverified citizen earnings')
        expected[GP] = funded['carried']
        evidence = dict(tick=gains[0]['state']['tick'], gain=gains[0], satisfied=funded)
    else:
        require(not target, 'Stocked control cannot claim a source')
    require(seen == expected and seen[GP] >= purse and seen[drink] == 1 and seen[MAP] == 1,
            'Unexpected stock before Harold')
    if evidence:
        first = (withdrawals or purchases or attempts)[0]
        require(rows.index(bank_checks[0]) < rows.index(first) and evidence['tick'] <= before['tick'],
                'Acquisition before bank check or after Harold contact')
        evidence['bankCheck'] = bank_checks[0]
    return evidence


def delivery(case, rows, initial):
    stage, = case['steps']
    _, drink, _, _, _ = STAGES[stage]
    before, = [e for e in rows if e['name'] == 'plateau-before-harold']
    after, = [e for e in rows if e['name'] == 'plateau-after-harold']
    stages = [e['journalStage'] for e in rows if e['name'] == 'death-plateau-equipment-room']
    talks = [e for e in rows if e['name'] == 'talkToNpc' and (e.get('target') or {}).get('name') == 'Harold'
             and e.get('outcome') == 'dispatched']
    require(stages == ([4, 5] if stage == 'ale' else [5]) and len(talks) == 1
            and rows.index(before) < rows.index(talks[0]) < rows.index(after)
            and before['tick'] < after['tick'], 'Missing journal transition or repeated contact')
    require(not any(e['name'].startswith('death-plateau-wager') or e['name'] == 'death-plateau-report'
                    for e in rows), 'Unexpected wager or report')
    served = [e['item'] for e in rows if e['name'] == 'death-plateau-premade-served']
    require(served == ([SPECIAL] if stage == 'special' else []), 'Wrong special service milestone')
    for mark in (before, after):
        x, z, level = mark['tile']
        require(mark['stage'] == stage and mark['lifeId'] == initial['player']['lifeId'] and mark['hp'] > 0
                and mark['journal'] == 'in-progress' and mark['points'] == 0
                and level == 1 and 2905 <= x <= 2907 and 3536 <= z <= 3542, 'Wrong player or Harold room')
    source = source_proof(case, rows[:rows.index(before)], before)
    pack = dt.counts(before['inventory'])
    require(pack - Counter({drink: 1}) == dt.counts(after['inventory']), 'Expected exactly one drink debit')
    checks = dict(delivery=dict(before=before, after=after, stages=stages))
    faults = {}
    if target := case.get('supplyTarget'):
        faults['I02'] = checks['source-' + target['source']] = source
        checks['required-items'] = dict(id=target['id'], count=pack[target['id']])
    return checks, faults


def observe(case, rows, initial, live):
    stage, = case['steps']
    checks, faults = delivery(case, rows, initial)
    after = checks['delivery']['after']
    require(dt.counts(after['inventory']) == dt.counts(live['inventory'])
            and dt.tile(live) == after['tile'], 'Unexpected action after drink delivery')
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=stage, tick=after['tick'], evidence=after)],
                plannedStops={'1': dict(step=stage, tick=after['tick'], exit=86)})


def exercise(game, case, initial):
    stage, = case['steps']
    dt.check_entry(game, seed_config(case), initial, 8438, 'in-progress', 0)
    task = game.start_script(SCRIPT, env={'RS_DT_STOP': 'equipment', 'RS_BENCH_HAROLD': stage},
                             preload=[HERE / 'boundary.mjs'])
    require(task.wait() == 86, 'Did not stop at the planned drink handoff')
    result = observe(case, dt.events(game), initial, game.state())
    result['checks']['clock'] = dt_terminal.clock(game)
    return result


def verify_reload(game, case, live, reloaded):
    stage, = case['steps']
    before = chain.saved_progress(game.directory / 'initial.sav')
    after = chain.saved_progress(game.directory / 'checkpoint.sav')
    expected = {314: 50, 315: 8, 316: OPEN | (DRUNK if stage == 'special' else 0)}
    require(before == seed_config(case)['varps'] and after == expected,
            'Expected ale progress, preserved purse and correct drink flag')
    require(reloaded['inGame'] and reloaded['player']['hp'] > 0 and not reloaded['player']['isDead']
            and dt.tile(reloaded) == dt.tile(live) and not reloaded['modalOpen'] and not reloaded['dialog']['isOpen']
            and live['questPoints'] == reloaded['questPoints'] == 0
            and live['questJournal']['8438'] == reloaded['questJournal']['8438'] == 'in-progress',
            'Changed tile, dialogue or quest credit after reload')
    bag, gear, bank = dt.saved(game.directory / 'checkpoint.sav')
    require(not bank and not gear and not live['equipment'] and not reloaded['equipment']
            and bag == dt.counts(live['inventory']) == dt.counts(reloaded['inventory']),
            'Changed inventory, bank or gear after logout')
    return {'saved-checkpoint': dict(initial=before, final=after, tile=dt.tile(reloaded), inventory=bag)}
