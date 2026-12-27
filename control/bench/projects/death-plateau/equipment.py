"""Main-suite Harold starts. Service is intermediate evidence, never the door handoff."""
from collections import Counter

import chain
import dt_campaign as dt
import harold.adapter as bar
from suite import require

JOURNAL = {20: 2, 30: 3, 40: 4, 50: 5, 55: 6, 60: 7}
DRINKS = {40: 'ale', 50: 'special'}
PAPERS = {55: 3103, 60: 3102}


def drink_case(case):
    entry = case['fixture']['entry']
    return dict(case, steps=[DRINKS[entry]], fixture=dict(profile=case['fixture']['method']))


def seed(case):
    entry = case['fixture']['entry']
    method = case['fixture']['method']
    require(case['steps'] == ['equipment'] and entry in JOURNAL, 'Unexpected equipment boundary')
    if entry in DRINKS:
        return bar.seed_config(drink_case(case))
    if entry in PAPERS:
        paper = PAPERS[entry]
        expected = None if method == 'clean' else dict(id=paper, count=1, source=method)
        require(method in ('clean', 'bank', 'harold') and case.get('supplyTarget') == expected,
                'Wrong equipment paper source')
        stock = dt.items(bar.MAP, (bar.GP, 1150))
        if method == 'clean':
            stock += dt.items(paper)
        return dt.fixture(2809, 3441, stock, dt.items(paper) if method == 'bank' else [],
                          varps={314: entry, 315: 8, 316: chain.AFTER_WAGER})
    require(method == 'clean' and not case.get('supplyTarget'), 'Expected stocked guard entry')
    config = chain.seed('equipment')
    config['varps'][314] = entry
    return config


def paper_source(case, rows, read):
    entry = case['fixture']['entry']
    item = PAPERS[entry]
    bank = case['fixture']['method'] == 'bank'
    decisions = [r for r in rows if r['name'] == 'quest-bank-withdrawals']
    loadout, = [r for r in rows if r['name'] == 'quest-bank-loadout' and 'supplies' in r]
    request, = decisions
    plan, = request['supplies']
    actual, = loadout['supplies']
    require(plan['id'] == actual['id'] == item and plan['count'] == actual['count'] == 1
            and actual['carried'] == int(bank) and loadout['outcome'] == ('complete' if bank else 'shortage'),
            'Expected one paper bank check and exact carried result')
    contacts = [r for r in rows if r['name'] == 'talkToNpc' and (r.get('target') or {}).get('name') == 'Harold']
    withdrawals = [r for r in rows if r['name'] == 'bankWithdraw']
    require(not any(r['name'] == 'bankDeposit' for r in rows), 'Unexpected paper deposit')
    if bank:
        action, = withdrawals
        require(not contacts and action['parameters'] == dict(slot=0, amount=1)
                and rows.index(request) < rows.index(action) < rows.index(loadout), 'Wrong bank replacement')
    else:
        action, = contacts
        require(not withdrawals and rows.index(request) < rows.index(loadout) < rows.index(action),
                'Harold before bank shortage')
    require(action['outcome'] == 'dispatched', 'Failed paper request')
    marker = read
    if entry == 60:
        marker, = [r for r in rows if r['name'] == 'death-plateau-document']
        require(marker['itemId'] == item and marker['outcome'] == 'recovered'
                and marker['source'] == ('bank' if bank else 'Harold') and marker['carried'] == 1,
                'Missing recovered combination')
    require(max(rows.index(loadout), rows.index(action)) < rows.index(marker), 'Unconfirmed paper source order')
    return dict(tick=marker['tick'] if entry == 60 else read['before']['tick'],
                loadout=loadout, action=action, observed=marker)


def verify(case, rows, initial, bag):
    entry = case['fixture']['entry']
    stages = [r for r in rows if r['name'] == 'death-plateau-equipment-room']
    progression = [r['journalStage'] for r in stages]
    require(progression == list(range(JOURNAL[entry], 8)), 'Missing or repeated equipment stage')
    purse = dt.counts(initial['inventory'])[bar.GP]
    checks, faults = {}, {}
    if entry in DRINKS:
        delivery, = [r for r in rows if r['name'] == 'plateau-after-harold']
        service = rows[:rows.index(delivery) + 1]
        checks, faults = bar.delivery(drink_case(case), service, initial)
        purse = dt.counts(delivery['inventory'])[bar.GP]
    evidence = dict(stages=progression)
    if entry <= 30:
        contacts = [r['target']['name'] for r in rows if r['name'] == 'talkToNpc'
                    and r.get('target') and r['target']['name'] in ('Harold', 'Eohric')
                    and r['outcome'] == 'dispatched']
        expected = (['Harold'] if entry == 20 else []) + ['Eohric'] + ['Harold'] * 3
        require(contacts == expected, 'Missing guard dialogue or duplicate service')
        evidence['contacts'] = contacts
    reads = [r for r in rows if r['name'] == 'useInventoryItem' and (r.get('item') or {}).get('id') == 3103]
    read = None
    if entry <= 55:
        read, = reads
        require(read['outcome'] == 'dispatched' and read['item']['count'] == 1
                and read['parameters']['optionIndex'] == 1
                and rows.index(stages[-2]) < rows.index(read) < rows.index(stages[-1]), 'Wrong IOU read')
        evidence['read'] = read
    else:
        require(not reads, 'Repeated IOU read')
    if entry in PAPERS and not case.get('supplyTarget'):
        require(not any(r['name'] == 'bankWithdraw' or
                        (r['name'] == 'talkToNpc' and (r.get('target') or {}).get('name') == 'Harold')
                        for r in rows), 'Replaced an intact paper')
    if entry in PAPERS and (target := case.get('supplyTarget')):
        source = paper_source(case, rows, read)
        checks['source-' + target['source']] = faults['I02'] = source
        checks['required-items'] = dict(id=target['id'], count=1)
    served = [r for r in rows if r['name'] == 'death-plateau-premade-served']
    submissions = [r for r in rows if r['name'] == 'death-plateau-wager-submitted']
    clicks = [r for r in rows if r['name'] == 'clickComponent' and r['parameters'].get('componentId') == 8421]
    results = [r for r in rows if r['name'] == 'death-plateau-wager-result']
    if entry <= 50:
        drink, = served
        stake, = submissions
        click, = clicks
        result, = results
        bet = 1000 if entry == 50 else 101
        require(drink['item'] == bar.SPECIAL and stake['outcome'] == 'complete'
                and stake['bet'] == result['bet'] == bet and click['before']['modal'] == 6675
                and click['outcome'] == 'dispatched' and result['iou'] and result['coinsChanged'] == 100
                and rows.index(stages[-3]) < rows.index(drink) < rows.index(stake) < rows.index(click)
                < rows.index(result) < rows.index(stages[-2]), 'Unsettled Harold wager')
        evidence.update(stake=stake, roll=click, payout=result)
        purse += result['coinsChanged']
    else:
        require(not (served or submissions or clicks or results), 'Repeated drink or wager')
    require(bag == Counter({bar.MAP: 1, 3102: 1, bar.GP: purse}), 'Unexpected coins, drinks or documents')
    mechanisms = [r['parameters']['locId'] for r in rows if r['name'] == 'useItemOnLoc'
                  and r['parameters']['locId'] in (3676, 3677) and r['outcome'] == 'dispatched']
    require(mechanisms == [3676, 3676, 3677, 3677, 3676], 'Wrong puzzle mechanisms')
    evidence['mechanisms'] = mechanisms
    evidence['coins'] = purse
    checks['equipment'] = evidence
    return checks, faults


def verify_saves(directory, case):
    before = chain.saved_progress(directory / 'initial.sav')
    after = chain.saved_progress(directory / 'checkpoint.sav')
    require(before == seed(case)['varps'], 'Wrong initial Harold progress')
    bits = after[316]
    require(after[314] == 70 and after[315] == 8 and (bits & ~255) == (chain.AFTER_WAGER & ~255)
            and 2 <= bits & 15 <= 12 and 2 <= (bits >> 4) & 15 <= 12, 'Missing door or wager settlement')
    if before[314] >= 55:
        require(bits == before[316], 'Settled dice changed after the IOU')
    return dict(initial=before, checkpoint=after)
