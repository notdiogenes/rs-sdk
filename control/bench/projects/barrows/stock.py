"""Barrows preparation boundaries and observed supply effects. Fixtures only."""
from collections import Counter

from effects import KIT, dispatched
from suite import require


# The normal control wears a strength amulet as well as the preferred melee kit.
WORN = Counter([1163, 1725, 4151, 1127, 1201, 1079])
LIMITS = {'pack-full': 0, 'pack-seven': 7, 'pack-eight': 8, 'pack-nine': 9}
TARGETS = {
    'falador-spade': (952, 1, 'spade-spawn-2981-3369'),
    'shop-escape-runes': (556, 3, 'aubury'),
    'empty-bank-spade': (952, 1, 'spade-spawn-3120-3359'),
    'one-dose-batches': (2434, 9, 'decant-prayer'),
    'brew-deficit': (139, 1, 'brew-prayer'),
    'banked-whip': (4151, 1, 'owned-gear'),
}


def counts(rows):
    result = Counter()
    for row in rows:
        result[row['id']] += row['count']
    return result


def setup(config, case):
    key = case['fixture'].get('stock')
    if not key:
        return
    bag, bank = Counter(KIT), Counter()
    if key == 'pack-full':
        # A retained stack needs a partial deposit, while three other IDs leave entirely.
        bag.update({946: 1, 995: 2500, 229: 6, 556: 4})
    elif key == 'pack-seven':
        bag[946] = 1
    elif key == 'pack-eight':
        bank[946] = 1
    elif key == 'pack-nine':
        bag[2434] -= 1
        bank.update({946: 1, 2434: 1})
    elif key in ('empty-bank-spade', 'falador-spade'):
        del bag[952]
        bag[946] = 1
    elif key == 'shop-escape-runes':
        del bag[554]
        bag[556] = 2
        bank.update({946: 1, 995: 8})
    else:
        bag, bank = Counter({946: 1}), Counter(KIT)
        if key == 'one-dose-batches':
            del bank[2434]
            bank[143] = 36
        elif key == 'brew-deficit':
            config['skills']['Herblore'] = 38
            bank[2434] = 8
            bank.update({143: 1, 99: 1, 231: 1})
        else:
            require(key == 'banked-whip', 'Unknown Barrows stock fixture')
            config['equipment'] = [e for e in config['equipment'] if e['slot'] != 3]
            bank[4151] = 1
    config['inventory'] = [dict(id=i, count=n if i in (554, 556, 563, 995) else 1)
                           for i, n in bag.items() for _ in range(1 if i in (554, 556, 563, 995) else n)]
    config['bank'] = [dict(id=i, count=n) for i, n in bank.items()]


def expected_bank(key):
    bank = Counter({946: 1})
    if key == 'pack-full':
        bank.update({995: 2500, 229: 6, 556: 4})
    elif key == 'one-dose-batches':
        bank[229] = 27
    elif key == 'brew-deficit':
        bank[229] = 1
    return bank


def supply(key, config, rows, after, bank, checks, faults):
    """Return the source action and its observed item count before use or at handoff."""
    mixes = dispatched(rows, 'useItemOnItem')
    uses = [r.get('item', {}).get('id') for r in mixes]
    if key == 'falador-spade':
        hidden = faults['I02']['hidden']
        failed, = [r for r in rows if r['name'] == 'requirement-source-outcome'
                   and r.get('source') == 'spade-spawn-3120-3359']
        pickup, = dispatched(rows, 'pickupItem')
        require(not bank and failed['outcome'] == 'failed' and failed['acquired'] == 0 and
                rows.index(failed) < rows.index(pickup) and hidden['tick'] < pickup['before']['tick'],
                'No observed switch from an unavailable first pile')
        p = pickup['before']['player']
        require([p['x'], p['z'], p['plane']] == [2982, 3369, 0] and
                pickup['parameters'] == dict(x=2981, z=3369, itemId=952),
                'Missing Falador pickup from the east side of the pile')
        return pickup, after[952]
    if key == 'shop-escape-runes':
        buys = dispatched(rows, 'shopBuy')
        require(len(buys) == 2 and bank == Counter({946: 1, 995: 8}) and
                not counts(config['inventory'])[554], 'Expected two funded elemental shortages')
        receipts = {}
        for item, before in [(554, 0), (556, 2)]:
            quote, = [r for r in rows if r['name'] == 'supply-shop-stock' and r['itemId'] == item]
            sale, = [r for r in rows if r['name'] == 'supply-shop-purchase' and r['itemId'] == item]
            action, = [r for r in buys if rows.index(quote) < rows.index(r) < rows.index(sale)]
            require(quote['source'] == sale['source'] == 'aubury' and quote['stock'] > 0 and
                    quote['price'] == sale['coinsSpent'] == 4 and sale['before'] == before and
                    sale['requested'] == sale['quantity'] == sale['acquired'] == action['parameters']['amount'] == 1
                    and after[item] == before + 1, 'Wrong purchase or price for rune ' + str(item))
            receipts[str(item)] = dict(tick=action['before']['tick'], price=quote['price'], gain=sale['acquired'])
        checks['rune-purchases'] = receipts
        return buys[-1], after[556]
    if key == 'empty-bank-spade':
        require(not bank and not counts(config['inventory'])[952], 'Expected no spade and an empty bank')
        pickup, = dispatched(rows, 'pickupItem', itemId=952, x=3120, z=3359)
        return pickup, after[952]
    if key == 'one-dose-batches':
        require(bank[143] == 36 and not sum(bank[i] for i in (2434, 139, 141)), 'Expected 36 single doses')
        require(len(uses) == 27 and set(uses) <= {139, 141, 143}, 'Unverified single-dose combinations')
        # At least one real withdrawal must separate the mixing batches.
        a, b = rows.index(mixes[0]), rows.index(mixes[-1])
        require(dispatched(rows[a:b], 'bankWithdraw'), 'No second withdrawal during decanting')
        return mixes[-1], after[2434]
    if key == 'brew-deficit':
        require(config['skills']['Herblore'] == 38 and bank[2434] == 8 and bank[143] == 1 and
                not bank[139] and not bank[141] and bank[99] == bank[231] == 1, 'Expected one recipe for 33 doses')
        # The three-dose brew must exist before it is consumed by the second action.
        require(uses == [231, 139], 'Expected one snape grass mix then the newly brewed three-dose potion')
        return mixes[0], mixes[1]['item']['count']
    require(key == 'banked-whip' and bank[4151] == 1 and not counts(config['equipment'])[4151],
            'Whip was not missing at entry')
    wield, = [r for r in dispatched(rows, 'useInventoryItem') if r.get('item', {}).get('id') == 4151]
    require(dispatched(rows[:rows.index(wield)], 'bankWithdraw') and
            any(r['name'] == 'quest-combat-gear' and r.get('slot') == 3 and r.get('equipped')
                for r in rows[rows.index(wield):]), 'No confirmed weapon transfer and equip')
    return wield, wield['item']['count']


def check(case, config, rows, observed, checks, faults):
    key = case['fixture'].get('stock')
    if not key:
        return
    ready = observed['prepare']
    trace = rows[:rows.index(ready)]
    start = next(r for r in trace if r['name'] == 'barrows-start')
    initial, bank = counts(config['inventory']), counts(config['bank'])
    before = 28 - len(start['inventory'])
    require(Counter(start['inventory']) == Counter(r['id'] for r in config['inventory']) and
            Counter(start['equipment']) == counts(config['equipment']), 'Initial pack or gear changed before preparation')
    after = counts(ready['inventory'])
    require(after == KIT and ready['freeSlots'] == 8 and Counter(ready['equipment']) == WORN,
            'Expected the exact twenty-slot kit and worn equipment')
    fault = dict(tick=start['tick'], free=before, bag=dict(initial), bank=dict(bank), worn=start['equipment'])
    if key in LIMITS:
        require(before == case['fixture']['free'] == LIMITS[key], 'Wrong backpack boundary')
        deposits = Counter()
        for r in trace:
            if r['name'] == 'loadout-deposit':
                deposits[r['itemId']] += r['quantity']
        require(deposits == initial - after, 'Incorrect surplus quantities or removal of retained items')
        require(bool(dispatched(trace, 'bankWithdraw')) == (key == 'pack-nine'), 'Unexpected withdrawal behavior')
        require(bool(dispatched(trace, 'bankDeposit')) == bool(deposits), 'Deposit action mismatch')
        require(ready['source'] == ('carried' if key == 'pack-eight' else 'bank'), 'Wrong loadout branch')
        faults['I01'] = fault
    else:
        item, target, source = TARGETS[key]
        require(case['supplyTarget'] == dict(id=item, count=target, source=source) and initial[item] == (2 if key == 'shop-escape-runes' else 0),
                'Unexpected source or already carrying the target')
        action, acquired = supply(key, config, trace, after, bank, checks, faults)
        tick = action['before']['tick']
        require(start['tick'] <= tick <= ready['tick'] and acquired == target, 'Missing supply before handoff')
        checks['source-' + source] = dict(tick=tick, action=action['name'], parameters=action['parameters'],
                                          combinations=len(dispatched(trace, 'useItemOnItem')))
        checks['required-items'] = dict(id=item, count=acquired)
        faults['I02'] = dict(fault, item=item, source=source, **faults.get('I02', {}))
    checks['stock-proof'] = dict(tick=ready['tick'], kit=dict(after), free=ready['freeSlots'],
                                worn=ready['equipment'], expectedBank=dict(expected_bank(key)))


def reload(case, inventory, equipment, bank):
    key = case['fixture'].get('stock')
    if not key:
        return {}
    require(inventory == KIT and equipment == WORN, 'Saved kit or worn gear changed')
    require(bank == expected_bank(key), f'Unexpected saved bank for {key}: {dict(bank)}')
    return {'stock-reload': dict(inventory=dict(inventory), equipment=dict(equipment), bank=dict(bank))}
