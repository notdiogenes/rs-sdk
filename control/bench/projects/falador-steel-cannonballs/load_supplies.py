"""Load-specific supply checks. Require a live acquisition before the normal handoff."""
from suite import require
from support import COAL, COINS, IRON, MOULD, PICK, counts, events, stock

NOTES = 3
CASTLE = [3229, 3223, 2]


def dispatched(trace, name):
    return [e for e in trace if e['kind'] == 'action' and e['name'] == name and e['outcome'] == 'dispatched']


def marker(trace, item, source):
    rows = [e for e in trace if e['name'] == 'falador-source' and e['source'] == source
            and e['itemId'] == item and e['id'] == item]
    require(rows, f'No source observation for {item} from {source}')
    return rows[0]


def mine(trace, ore):
    rocks = {IRON: (2092, 2093, 2121, 2122, 4982, 4983, 4984), COAL: (2096, 2097, 2125, 2126, 4676, 4985, 4986, 4987)}[ore]
    clicks = [e for e in dispatched(trace, 'interactLoc') if e['parameters']['locId'] in rocks
              and e.get('option') == 'Mine']
    gain = marker(trace, ore, 'mine')
    require(clicks and clicks[0]['before']['tick'] < gain['tick'], 'Missing mining dispatch before ore gain')
    return dict(rock=clicks[0]['parameters'], clickTick=clicks[0]['before']['tick'], gainTick=gain['tick'],
                count=gain['count'])


def purchase(trace, initial):
    journal = initial['questJournal']
    require(journal.get('7356') == 'complete', 'Trading needs completed Dwarf Cannon')
    trades = [e for e in dispatched(trace, 'interactNpc') if e.get('target', {}).get('id') == 209
              and e.get('option') == 'Trade']
    buys = dispatched(trace, 'shopBuy')
    receipts = [e for e in trace if e['name'] == 'supply-shop-purchase' and e['itemId'] == MOULD]
    require(trades and len(buys) == len(receipts) == 1, 'Missing Nulodion trade or duplicate purchase')
    receipt = receipts[0]
    require(receipt['source'] == 'shop' and receipt['before'] == 0 and
            receipt['requested'] == receipt['quantity'] == receipt['acquired'] == receipt['coinsSpent'] == 1,
            'Unexpected ammo mould transaction')
    click = buys[0]['before']['tick']
    require(trades[-1]['before']['tick'] <= click <= receipt['state']['tick'] <= marker(trace, MOULD, 'shop')['tick'],
            'Order of Nulodion purchase changed')
    quotes = [e for e in trace if e['name'] == 'supply-shop-stock' and e['itemId'] == MOULD]
    require(quotes and quotes[-1]['rowPresent'] and quotes[-1]['stock'] > 0 and quotes[-1]['price'] == 1
            and quotes[-1]['coins'] >= 1 and quotes[-1]['state']['tick'] <= click, 'Missing funded shop quote')
    return dict(npc=209, coinsSpent=1, bought=MOULD, clickTick=click, tick=receipt['state']['tick'],
                coinsAtShop=quotes[-1]['coins'], quoteTick=quotes[-1]['state']['tick'])


def coins(trace, source, purchase_tick):
    if source == 'bank':
        withdrawals = [e for e in dispatched(trace, 'bankWithdraw') if e['before']['tick'] < purchase_tick]
        require(len(withdrawals) == 1 and withdrawals[0]['parameters']['amount'] == 1,
                'Expected one bank withdrawal before purchase')
        require(not any(e['name'] == 'quest-coins-earned' for e in trace), 'Unexpected coin earning')
        quote = next(e for e in trace if e['name'] == 'supply-shop-stock' and e['itemId'] == MOULD)
        require(quote['coins'] == 1 and withdrawals[0]['after']['tick'] <= quote['state']['tick'],
                'Bank withdrawal did not fund the quoted price')
        return dict(tick=quote['state']['tick'], count=quote['coins'], transfer=withdrawals[0]['parameters'])
    require(source == 'citizens', 'Unrecognized coin source')
    attempts = [e for e in trace if e['name'] == 'requirement-source-outcome' and e.get('source') == 'bank'
                and e.get('outcome') == 'failed' and e.get('acquired') == 0]
    gains = [e for e in trace if e['name'] == 'quest-coin-pickpocket' and e['source'] == source
             and e['before'] == 0 and e['after'] == 3]
    require(attempts and len(gains) == 1 and trace.index(attempts[0]) < trace.index(gains[0]),
            'Need exhausted bank before one successful citizen pickpocket')
    gain = gains[0]
    require(gain['npc'] in (1,2,3,4,5,6,16,24,25) and any(
        e['name'] == 'quest-coins-earned' and e['source'] == source and e['carried'] == 3 for e in trace),
        'Missing citizen coin receipt')
    quotes = [e for e in trace if e['name'] == 'supply-shop-stock' and e['itemId'] == MOULD]
    require(len(quotes) >= 2 and quotes[0]['coins'] == 0 and quotes[-1]['coins'] == gain['after'] and
            quotes[0]['state']['tick'] < gain['state']['tick'] < quotes[-1]['state']['tick'],
            'Missing unfunded quote or funded return to Nulodion')
    return dict(tick=gain['state']['tick'], count=gain['after'], npc=gain['npc'], bankAttempt=attempts[0]['outcome'])


def complete(game, case, initial, api, dialogue=None):
    trace = events(game)
    handoffs = api['observed'](case, initial, trace)
    live = game.state()
    require(live and live['inGame'] and live['tick'] >= handoffs[-1]['tick'], 'Missing final live state')
    require(live['player']['lifeId'] == initial['player']['lifeId'] and not live['player']['isDead'],
            'Unexpected life transition during supply recovery')
    fixture = case['fixture']
    require(counts(live['inventory']) == stock(fixture['expected'][-1]['bag']) and
            counts(live['equipment']) == counts(initial['equipment']), 'Load changed before logout')

    target = case['supplyTarget']
    item, source, needed = target['id'], target['source'], target['count']
    bag, equipped = counts(initial['inventory'])[item], counts(initial['equipment'])[item]
    bank = stock(fixture['bank'])[item]
    expected = {'carried': (needed,0,0), 'equipped': (0,needed,0), 'bank': (0,0,needed)}
    require((bag,equipped,bank) == expected.get(source, (0,0,0)), 'Earlier source available or wrong seed')
    proof = {}
    if item in (NOTES, COINS):
        if item == COINS:
            proof = purchase(trace, initial)
            evidence = coins(trace, source, proof['clickTick'])
            require(evidence['tick'] <= proof['clickTick'], 'Coins arrived after purchase')
        else:
            require(dialogue, 'Missing notes receipt')
            proof = evidence = dialogue
    else:
        evidence = marker(trace, item, 'carried' if source == 'equipped' else source)
        require(evidence['lifeId'] == initial['player']['lifeId'], 'Wrong life at acquisition')
        if item == PICK:
            proof = mine(trace, IRON)
            require(evidence['tick'] <= proof['clickTick'], 'Mining preceded pickaxe recovery')
            if source == 'pickaxe-spawn':
                pickups = [e for e in dispatched(trace, 'pickupItem') if e['parameters']['itemId'] == PICK]
                require(len(pickups) == 1 and evidence['tile'] == CASTLE, 'Missing castle pickup')
                pickup = pickups[0]
                require([pickup['parameters']['x'], pickup['parameters']['z'], pickup['before']['player']['plane']] == CASTLE
                        and pickup['before']['tick'] < evidence['tick'], 'Wrong pickaxe pickup tile or tick')
                proof['pickup'] = pickup['parameters']
            if source == 'bank':
                require(any(e['name']=='quest-bank-loadout' and any(
                    r['id']==PICK and r['carried']==1 for r in e.get('supplies', [])) for e in trace), 'Missing withdrawn pickaxe')
            if source == 'bob':
                buys = dispatched(trace, 'shopBuy')
                require(len(buys) == 1 and buys[0]['parameters']['slot'] == 0 and
                        buys[0]['before']['tick'] < evidence['tick'], 'No Bob shop purchase before pickaxe gain')
                require(any(e.get('target', {}).get('name') == 'Bob' for e in dispatched(trace, 'interactNpc')),
                        'Wrong shopkeeper')
                require(any(e['name']=='requirement-source-outcome' and e.get('source')=='pickaxe-spawn'
                            and e.get('outcome')=='blocked' for e in trace), 'No failed castle search')
                proof['purchase'] = buys[0]['parameters']
        elif source == 'mine':
            proof = mine(trace, item)
        elif source == 'shop':
            proof = purchase(trace, initial)
        elif source == 'replacement':
            require(dialogue and dialogue['tick'] <= evidence['tick'], 'Missing Nulodion notes proof')
            proof = dialogue
        else:
            require(evidence['bankBefore'] - evidence['bankAfter'] == evidence['withdrawn'] == bank and
                    evidence['held'] == bag, 'Wrong bank or carried quantity at load')
            proof = dict(held=bag, withdrawn=bank)
    require(evidence['count'] == needed or item == COINS and source == 'citizens' and evidence['count'] == 3,
            'Wrong item quantity at source')
    require(initial['tick'] <= evidence['tick'] <= handoffs[-1]['tick'], 'Acquisition outside observed run')
    checks = {'handoff-1': handoffs[-1]['evidence'], 'source-' + source: evidence, 'acquisition': proof,
              'required-items': {'id':item, 'count':evidence['count']}}
    fault = dict(id=item, carried=bag, equipped=equipped, banked=bank, source=source)
    return dict(outcome='pass', checks=checks, faults={'I02':fault}, handoffs=handoffs)


def verify_reload(game, case, live, reloaded, api):
    return api['verify_reload'](game, case, live, reloaded)
