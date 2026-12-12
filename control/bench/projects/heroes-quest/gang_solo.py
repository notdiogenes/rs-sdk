"""Observed journal, crossings, fares and inventory for individual gang checkpoints."""
from collections import Counter
import re
import secrets

from gang_cases import SOLO, make_gang_seed
import ice_bench as ice
from ice_death import items
from ice_dialog import single, verify_journal
from rockslide import tile
from world import saved_stage

STEPS = tuple([name] for name in SOLO)
TRAVEL = {
    'phoenix-outbound': (2, 'alfonse', [2793,3188,0], 1),
    'phoenix-return': (5, 'straven', [3246,9781,0], 0),
    'black-arm-outbound': (7, 'grubor', [2810,3170,0], 0),
    'black-arm-return': (12, 'katrine', [3186,3385,0], 2),
}
# Authorized sailors, paid arrival, plank, exact landing.
SAILINGS = {
    ('outbound','brimhaven'): ((381,), [2775,3234,1], 2088, [2772,3234,0]),
    ('outbound','karamja'): ((376,377,378), [2956,3143,1], 2082, [2956,3146,0]),
    ('return','brimhaven'): ((380,), [2683,3268,1], 2086, [2683,3271,0]),
    ('return','karamja'): ((380,), [3032,3217,1], 2084, [3029,3217,0]),
}
# Location, approach, landing.
DOORS = {
    1754: ([3244,3383], [3244,3382,0], [3244,9782,0]),
    2405: ([3244,9783], [3244,9782,0], [3244,3382,0]),
    2628: ([2788,3189], [2788,3189,0], [2788,3190,0]),
    2629: ([2787,3190], [2787,3190,0], [2786,3190,0]),
    2622: ([2781,3197], [2781,3196,0], [2781,3197,0]),
}
JOURNAL = {
    1: 'I worked with the Phoenix Gang',
    2: 'I spoke to Straven about the Master Thieves Armband',
    3: "Then I told Alfonse the password 'Gherkin'",
    4: "Charlie told me about a secret door into Scarface Pete's",
    5: 'killed Grip and got the Treasure Room key for them',
    6: "I gave Straven Scarface Pete's candlestick",
    7: "I spoke to Katrine about the master thief's armband",
    12: 'With the help of a Phoenix Gang member who killed Grip',
}


def seed(case):
    if case['steps'] not in STEPS or case['fixture'].get('group') != 'phoenix':
        raise ValueError('Pending Phoenix probe: ' + case['id'])
    if case['steps'] == ['phoenix'] and (case['fixture'].get('firstWithdrawal') or
            case['fixture'].get('source') == 'bank' or case.get('supplyTarget', {}).get('source') == 'bank'):
        from gang_cases import supply
        item = case['fixture']['itemId']
        assert item in (556,558) and case['values']['gang'] == 'phoenix'
        assert case['id'] == f'{item}-bank' and case['fixture'] == supply('phoenix',item,'bank')
        assert case['outcome'] == 'pass' and case['scenarios'] == ['I02']
        assert case['supplyTarget'] == dict(id=item, count=55, source='bank')
    if case['fixture'].get('source') == 'betty' or case.get('supplyTarget', {}).get('source') == 'betty':
        from gang_cases import supply
        item = case['fixture'].get('purchase')
        assert item in (556, 558) and case['steps'] == ['phoenix'] and case['values']['gang'] == 'phoenix'
        assert case['id'] == f'{item}-betty' and case['fixture'] == supply('phoenix', item, 'betty')
        assert case['outcome'] == 'pass' and case['scenarios'] == ['I02']
        assert case['supplyTarget'] == dict(id=item, count=55, source='betty')
    return make_gang_seed(case)


def rune_probe(game, command, env):
    from pathlib import Path
    seed(game.case)
    f = game.case['fixture']
    assert f.get('source') == 'betty'
    preload = Path(__file__).with_name('phoenix-rune-stock.ts')
    return [command[0], '--preload', preload, *command[1:]], dict(
        env, HEROES_RUNE_ACTOR=game.account, HEROES_RUNE_ITEM=str(f['purchase']))


def named(events, label):
    return [e for e in events if e['name'] == label]


def dispatched(events, label):
    return [e for e in named(events, label) if e['kind'] == 'action' and e['outcome'] == 'dispatched']


def pack(state):
    return items(state['inventory'])


def inspect(state, stage):
    view = ice.inspect(state, stage)
    assert view['questPoints'] == 55 and view['feather'] == pack(state)[2149] == 1
    assert not state.get('modalOpen') and not state['dialog'].get('isWaiting')
    return view


def page_number(page):
    text = ' '.join(re.sub(r'@[a-z0-9]{3}@', '', page.lower()).replace('|', ' ').split())
    return next((j for j in sorted(JOURNAL, reverse=True) if JOURNAL[j].lower() in text), None)


def verify_common(case, initial, live, events, code, next_stage, label):
    assert code == 0 and not named(events,'heroes-exit'), 'Controller failed, see task.log'
    assert not named(events,'heroes-death') and not named(events,'heroes-respawn')
    f = case['fixture']
    before, after = inspect(initial, f['stage']), inspect(live, next_stage)
    assert before['tile'] == f['start'] and before['worn'] == after['worn']
    life = initial['player']['lifeId']
    accepted, = verify_journal(events, 1, initial)
    ready = single(events, label)
    assert ready['kind'] == 'milestone' and ready['stage'] == next_stage
    assert life == ready['lifeId'] == live['player']['lifeId']
    assert initial['tick'] <= accepted['tick'] <= ready['tick'] <= live['tick']
    observed = ready['state']
    assert tile(observed) == after['tile'] and pack(observed) == pack(live)
    assert items(observed['equipment']) == items(live['equipment'])
    assert observed['tick'] == ready['tick'] and observed['questPoints'] == 55
    assert dict(observed['journal'])['7363'] == 'in-progress'
    assert observed['player']['hp'] > 0 and observed['modal'] == -1 and not observed['dialog']
    reads, previous = [], -1
    for i,e in enumerate(events):
        if e['name'] != 'heroes-gang-journal':
            continue
        assert e['lifeId'] == life and accepted['tick'] <= e['tick'] <= ready['tick']
        assert e['stage'] == page_number(e['page']), 'Mismatched journal content'
        segment = events[previous+1:i]
        # Separate reads can have identical dictionaries. Keep stream positions.
        clicks = [k for k, a in enumerate(segment) if a['name'] == 'clickComponent' and
                  a['kind'] == 'action' and a['outcome'] == 'dispatched' and a['parameters']['componentId'] == 7363]
        pages = [k for k, a in enumerate(segment) if a['name'] == 'quest-journal-read']
        assert clicks and pages and clicks[-1] < pages[-1], 'Expected a page after the last Heroes click'
        read = segment[pages[-1]]
        assert read['component'] == 7363 and read['status'] == 'in-progress' and read['outcome'] == 'complete'
        assert read['tail'] == e['page'][-400:] and segment[clicks[-1]]['before']['tick'] <= e['tick']
        previous = i
        reads.append(e)
    assert reads and previous < events.index(ready), 'Missing journal before handoff'
    assert reads[0]['stage'] == f['stage'] and reads[-1]['stage'] == next_stage
    assert all(row['stage'] in (f['stage'], next_stage) for row in reads)
    assert all(a['stage'] <= b['stage'] and a['tick'] <= b['tick'] for a,b in zip(reads, reads[1:]))
    proof = dict(tick=ready['tick'], lifeId=life, stage=next_stage, next=ready['next'], start=before['tile'],
                 observed=observed, journal=[dict(stage=e['stage'],tick=e['tick'],page=e['page']) for e in reads])
    return ready, proof


def finish(case, proof, source=None):
    step, = case['steps']
    checks, faults = {'handoff-1':proof}, {}
    if 'Q01' in case['scenarios']:
        assert case['fixture']['resumed']
        faults['Q01'] = dict(start=proof['start'], stage=proof['journal'][0]['stage'],
                             end=tile(proof['observed']), next=proof['next'], tick=proof['tick'])
    if 'supplyTarget' in case:
        target = case['supplyTarget']
        assert source and source['source'] == target['source'] and source['id'] == target['id']
        assert source['count'] >= target['count'] and source['tick'] <= proof['tick']
        checks['source-' + source['source']] = faults['I02'] = source
        checks['required-items'] = dict(id=source['id'], count=source['count'])
    assert set(faults) == set(case['scenarios'])
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=step,tick=proof['tick'],evidence=proof)])


def location_packet(events, loc, xy, start, *, key=False):
    name = 'useItemOnLoc' if key else 'interactLoc'
    for event in reversed(dispatched(events, name)):
        args = event['parameters']
        if args.get('locId') != loc or [args['x'],args['z']] != xy or tile(event['before']) != start:
            continue
        if key:
            assert event['item']['id'] == 1586 and event['item']['count'] == 1
        else:
            assert args['optionIndex'] == 1
        return event
    raise AssertionError('No successful dispatch at location ' + str(loc))


def crossings(events, expected, proof):
    landings = named(events, 'heroes-phoenix-crossed')
    assert [e['id'] for e in landings] == expected
    proof['crossings'] = []
    previous = 0
    for end in landings:
        loc = end['id']
        xy, start, target = DOORS[loc]
        until = events.index(end)
        segment = events[previous:until]
        sent = named(segment,'heroes-phoenix-cross')[-1]
        assert sent['id'] == loc and sent['success'] and [sent['x'],sent['z']] == xy
        assert sent['entering'] == end['entering'] == (loc != 2405)
        assert sent['useKey'] == (loc == 2622)
        assert sent['lifeId'] == end['lifeId'] == proof['lifeId']
        packet = location_packet(segment[:segment.index(sent)], loc, xy, start, key=loc == 2622)
        assert sent['tick'] <= packet['before']['tick'] < end['tick'] <= proof['tick']
        assert tile(sent['state']) == start and tile(end['state']) == target
        assert pack(sent['state']) == pack(end['state'])
        proof['crossings'].append(dict(loc=loc, start=start, landing=target, tick=end['tick'], packet=packet))
        previous = until+1


def talk_packet(events, npc, index):
    for action in reversed(dispatched(events, 'talkToNpc')):
        if action['parameters']['npcIndex'] == index and action.get('target',{}).get('id') == npc:
            return action
    raise AssertionError('No talk dispatch for NPC ' + str(npc))


def grubor_arrival(events, ready, proof, initial, live):
    """Require an exterior J7 approach without triggering the password door."""
    step = 'black-arm-outbound'
    stage, successor, outside, _ = TRAVEL[step]
    assert ready['step'] == step and ready['stage'] == stage and ready['next'] == successor
    assert tile(ready['state']) == outside and ready['lifeId'] == proof['lifeId']
    assert not any(p['parameters'].get('locId') == 2626 for p in dispatched(events,'interactLoc'))
    assert not named(events,'heroes-black-arm-crossed')
    landed = single(events,'heroes-gang-ashore')
    assert landed['direction'] == 'outbound' and landed['gang'] == 'black-arm'
    assert landed['lifeId'] == ready['lifeId'] and landed['tick'] == landed['state']['tick']
    walks = [p for p in dispatched(events,'walkTo') if
             [p['parameters']['x'],p['parameters']['z']] == outside[:2]]
    assert walks and events.index(landed) < events.index(walks[-1]) < events.index(ready)
    assert landed['tick'] <= walks[-1]['before']['tick'] < ready['tick']
    attempts = named(events,'heroes-grubor-approach')
    assert attempts and tile(attempts[0]['state']) == [2807,3167,0]
    final = attempts[-1]
    assert final['success'] and [final['x'],final['z']] == outside[:2]
    assert final['lifeId'] == ready['lifeId'] and final['state']['tick'] == final['tick']
    assert tile(final['state']) == tile(walks[-1]['before'])
    assert landed['tick'] <= final['tick'] <= walks[-1]['before']['tick']
    assert events.index(walks[-1]) < events.index(final) < events.index(ready)
    proof.update(approach=final, walk=walks[-1])
    if ready['route'] != 'ashore':
        return
    assert proof['start'] == tile(landed['state']) == SAILINGS['outbound','brimhaven'][3]
    assert landed['route'] == 'ashore' and landed['cost'] == ready['cost'] == 0
    assert landed['beforeCoins'] == landed['coins'] == ready['coins'] == pack(initial)[995] == 90
    assert pack(initial) == pack(landed['state']) == pack(ready['state']) == pack(live)
    assert items(initial['equipment']) == items(landed['state']['equipment']) == items(live['equipment'])
    assert items(live['equipment']) == Counter([1165,1125,1540,1077,1580])
    assert not any(named(events, 'heroes-gang-'+label) for label in ('fare','sailor','deck','plank'))
    assert not any(dispatched(events, label) for label in ('talkToNpc','bankWithdraw','bankDeposit','shopBuy'))
    reads = named(events,'heroes-gang-journal')
    assert len(reads) >= 2 and events.index(reads[0]) < events.index(landed) < events.index(reads[-1])
    proof.update(sailing='ashore', shore=landed)


def verify_travel(case, initial, live, events, code):
    step, = case['steps']
    stage, successor, destination, tolerance = TRAVEL[step]
    assert case['fixture']['stage'] == stage
    direction = step.rsplit('-',1)[1]
    gang = case['values']['gang']
    assert step == gang + '-' + direction
    ready, proof = verify_common(case, initial, live, events, code, stage, 'heroes-gang-travel-ready')
    if step == 'black-arm-outbound':
        assert initial['player']['name'] == live['player']['name'] and initial['questJournal'] == live['questJournal']
        decision = single(events,'heroes-gang-route')
        assert decision['step'] == step and decision['lifeId'] == proof['lifeId']
        grubor_arrival(events,ready,proof,initial,live)
        if case['fixture'].get('ashore'):
            assert ready['route'] == 'ashore' and ready['page'] == proof['journal'][-1]['page']
            return finish(case,proof)
    assert ready['step'] == step and ready['next'] == successor and ready['cost'] == 30
    assert ready['page'] == proof['journal'][-1]['page']
    route = ready['route']
    sailors, deck, plank, shore = SAILINGS[direction,route]
    fare = single(events, 'heroes-gang-fare')
    board = single(events, 'heroes-gang-deck')
    land = single(events, 'heroes-gang-ashore')
    sailor = named(events,'heroes-gang-sailor')[-1]
    cross = named(events,'heroes-gang-plank')[-1]
    balance = pack(initial)[995]
    required = 60 if direction == 'outbound' else 30
    assert fare['target'] == required and fare['before'] == fare['coins'] == balance >= required
    assert pack(live) + Counter({995:30}) == pack(initial)
    assert ready['coins'] == balance - 30
    for e in (fare, sailor, board, cross, land):
        assert e['lifeId'] == proof['lifeId'] and e['direction'] == direction and e['gang'] == gang
        assert e['state']['tick'] == e['tick'] and e['coins'] == pack(e['state'])[995]
        assert pack(e['state']) == (pack(initial) if e is fare or e is sailor else pack(live))
        if e is not fare:
            assert e['route'] == route
    assert events.index(fare) < events.index(sailor) < events.index(board) < events.index(cross) < events.index(land) < events.index(ready)
    assert fare['tick'] <= sailor['tick'] < board['tick'] <= cross['tick'] < land['tick'] <= ready['tick']
    assert sailor['id'] in sailors and sailor['success'] and sailor['command'] == 'talkToNpc'
    talk = talk_packet(events[events.index(fare):events.index(sailor)], sailor['id'], sailor['index'])
    assert sailor['tick'] <= talk['before']['tick'] < board['tick']
    assert board['source'] == 'paid' and board['beforeCoins'] == land['beforeCoins'] == balance
    assert board['cost'] == land['cost'] == 30 and tile(board['state']) == deck
    xy = [a + (b-a)//3 for a,b in zip(deck[:2], shore[:2])]
    assert cross['success'] and cross['id'] == plank and [cross['x'],cross['z']] == xy
    packet = location_packet(events[events.index(board):events.index(cross)], plank, xy, deck)
    assert cross['tick'] <= packet['before']['tick'] < land['tick'] and tile(land['state']) == shore
    end = tile(ready['state'])
    assert end[2] == 0 and max(abs(end[i]-destination[i]) for i in (0,1)) <= tolerance
    if direction == 'return':
        assert pack(initial)[1577] == pack(live)[1577] == 1
    elif gang == 'black-arm':
        assert {(0,1165),(4,1125),(7,1077)} <= {(i['slot'],i['id']) for i in live['equipment']}
    else:
        assert pack(live)[556] >= 55 and pack(live)[558] >= 55 and pack(live)[379] >= 8
    proof.update(sailing=route, fare=fare, sailor=talk, deck=board, plank=packet, shore=land)
    if gang == 'phoenix':
        doors = [1754] if direction == 'return' else [2405] if proof['start'][1] > 9700 else []
        crossings(events, doors, proof)
    return finish(case,proof,dict(id=995, source='inventory', tick=fare['tick'], count=fare['before']))


def dialogue(events, proof, step):
    npc = {'phoenix':644, 'alfonse':793, 'charlie':794, 'straven':644}[step]
    reads = named(events,'heroes-gang-journal')
    segment = events[events.index(reads[0])+1:events.index(reads[-1])]
    talk = named(segment, 'heroes-phoenix-talk')[-1]
    assert talk['npc'] == npc and talk['success'] and talk['lifeId'] == proof['lifeId']
    packet = talk_packet(segment[:segment.index(talk)], npc, talk['index'])
    assert reads[0]['tick'] <= talk['tick'] <= packet['before']['tick'] < reads[-1]['tick']
    options = [e['option'].lower() for e in dispatched(segment[segment.index(packet):], 'clickDialogOption') if e.get('option') and e['option'].lower() != 'click here to continue']
    if step == 'alfonse':
        assert options == ['do you sell gherkins?']
    if step == 'charlie':
        assert len(options) == 2 and options[0] in ("i'm a fellow member of the phoenix gang.", "i'm looking for a gherkin...")
        assert options[1] == "i want to steal scarface pete's candlesticks."
    proof.update(talk=packet, options=options)


def betty_sale(item, events, trades, stocks, buys, purchase, trace):
    assert [t['target']['id'] for t in trades] == [553, 583]
    assert len(stocks) == 2 and buys
    dry, stock = stocks
    assert dry['source'] == 'aubury' and dry['itemId'] == item and dry['rowPresent'] and dry['stock'] == 0
    assert dry['requested'] == 55 and dry['coins'] == stock['coins'] == 1000
    outcomes = [e for e in named(events, 'requirement-source-outcome') if e.get('itemId') == item]
    assert len(outcomes) == 2 and all(e['requested'] == e['target'] == 55 for e in outcomes)
    failed, complete = outcomes
    assert failed['source'] == 'aubury' and failed['outcome'] == 'failed' and failed['remaining'] == 55
    assert failed['before'] == failed['after'] == failed['acquired'] == 0
    assert complete['source'] == 'betty' and complete['outcome'] == 'complete' and complete['remaining'] == 0
    assert complete['before'] == 0 and complete['after'] == complete['acquired'] == 55
    order = [trades[0], dry, failed, trades[1], stock, *buys, purchase, complete]
    assert all(events.index(a) < events.index(b) for a,b in zip(order, order[1:]))
    assert trades[0]['before']['tick'] <= dry['state']['tick'] < trades[1]['before']['tick'] <= stock['state']['tick']
    assert [row['event'] for row in trace] == ['depleted','empty-open','empty-closed','stocked-open','sold']
    assert all(a['tick'] < b['tick'] for a,b in zip(trace, trace[1:]))
    slot = {556: 2, 558: 4}[item]
    assert all(row['itemId'] == item and row['slot'] == slot and row['stage'] == 1 and row['aubury'] == 0
               for row in trace)
    assert all(row['carried'] == 0 and row['coins'] == 1000 and row['betty'] == 1000 for row in trace[:-1])
    assert all(b['parameters']['slot'] == slot and b['parameters']['amount'] in (1, 5, 10) for b in buys)
    sold = trace[-1]
    assert stock['stock'] == trace[-2]['betty'] and stock['stock'] - 55 <= sold['betty'] < stock['stock']
    assert sold['carried'] == 55 and 1000 - sold['coins'] == purchase['coinsSpent']
    return dict(emptyTrade=trades[0], emptyStock=dry, failed=failed, complete=complete, engine=trace)


def rune_purchase(item, initial, live, events, source='aubury', trace=()):
    assert not pack(initial)[item] and pack(live)[item] == 55
    assert not dispatched(events,'bankWithdraw') and not dispatched(events,'pickupItem')
    trades = [e for e in dispatched(events,'interactNpc') if e.get('target',{}).get('id') in (553, 583)
              and e.get('option','').lower() == 'trade']
    stocks = named(events,'supply-shop-stock')
    purchase = single(events,'supply-shop-purchase')
    buys = dispatched(events,'shopBuy')
    if source == 'betty':
        fallback = betty_sale(item, events, trades, stocks, buys, purchase, trace)
        stock = stocks[-1]
    else:
        assert source == 'aubury' and not trace and all(t['target']['id'] == 553 for t in trades)
        stock = single(events,'supply-shop-stock')
    assert trades and buys and events.index(trades[-1]) < events.index(stock) < events.index(buys[0])
    assert events.index(buys[-1]) < events.index(purchase)
    assert stock['source'] == purchase['source'] == source
    assert stock['itemId'] == purchase['itemId'] == item
    assert stock['rowPresent'] and stock['stock'] >= stock['requested'] == 55
    assert stock['coins'] == pack(initial)[995] >= 55 * stock['price'] > 0
    assert not purchase['before'] and purchase['acquired'] == purchase['quantity'] == purchase['requested'] == 55
    assert purchase['coinsSpent'] == pack(initial)[995] - pack(live)[995] > 0
    assert sum(e['parameters']['amount'] for e in buys) == 55
    assert len({e['parameters']['slot'] for e in buys}) == 1
    assert stock['state']['tick'] <= buys[0]['before']['tick'] <= buys[-1]['before']['tick'] < purchase['state']['tick']
    sale = dict(trade=trades[-1], stock=stock, packets=buys, purchase=purchase)
    if source == 'betty':
        sale['fallback'] = fallback
    return sale


def source_receipt(case, initial, live, events, proof):
    f = case['fixture']
    target = case.get('supplyTarget')
    if not target:
        return None
    item, source = target['id'], target['source']
    assert (item, source) == (f['itemId'],f['source'])
    if 'sale' in proof:
        sale = proof['sale']
        if item == 995:
            assert source == 'inventory'
            return dict(id=item, count=sale['stock']['coins'], tick=sale['stock']['state']['tick'], source=source)
        assert source == sale['purchase']['source'] and item == sale['purchase']['itemId']
        assert source == 'aubury' or source == 'betty' and sale.get('fallback')
        return dict(id=item, count=sale['purchase']['acquired'], tick=sale['purchase']['state']['tick'], source=source)
    count = pack(live)[item]
    assert count == target['count']
    row = dict(id=item, count=count, source=source)
    if source == 'held':
        assert pack(initial)[item] == count and not dispatched(events, 'bankWithdraw')
        return dict(row, tick=initial['tick'])
    if source == 'bank':
        assert not pack(initial)[item]
        actions = dispatched(events,'bankWithdraw')
        assert actions and sum(a['parameters']['amount'] for a in actions) == count
        if item == 1579:
            check = single(events,'heroes-eel-withdraw')
            assert check['id'] == item and check['confirmed'] and check['acquired'] == count
            assert check['bankBefore'] == count and check['bankAfter'] == 0
            assert check['lifeId'] == proof['lifeId'] and pack(check['state'])[item] == 1
        else:
            assert item in (556,558) and count == 55 and f['firstWithdrawal'] == 10
            assert not any(dispatched(events,label) for label in ('shopBuy','pickupItem','bankDeposit'))
            assert not any(a.get('option','').lower() == 'trade' for a in dispatched(events,'interactNpc'))
            fault = single(events,'heroes-phoenix-short-withdrawal')
            first, last = actions
            short, check = named(events,'heroes-phoenix-runes')
            assert fault['requested'] == fault['bankBefore'] == 55 and fault['amount'] == 10
            assert fault['itemId'] == item and fault['lifeId'] == proof['lifeId']
            assert pack(fault['state']) == pack(initial) and fault['tick'] == fault['state']['tick']
            door = proof['crossings'][0]['packet']
            ordered = (fault,first,short,last,check,door,proof['talk'])
            assert all(events.index(a) < events.index(b) for a,b in zip(ordered,ordered[1:]))
            assert fault['tick'] <= first['before']['tick'] < short['tick'] <= last['before']['tick']
            assert last['before']['tick'] < check['tick'] <= door['before']['tick'] <= proof['tick']
            for event, packet, held, got in ((short,first,0,10),(check,last,10,45)):
                assert event['source'] == source and event['itemId'] == item and event['lifeId'] == proof['lifeId']
                assert event['slot'] == packet['parameters']['slot'] == fault['slot']
                assert event['before'] == held and event['acquired'] == packet['parameters']['amount'] == got
                assert event['requested'] == event['bankBefore'] == 55-held
                assert event['remaining'] == event['bankAfter'] == 55-held-got
                assert event['success'] == (held > 0) and event['partial'] == (held == 0)
                state = event['state']
                assert state['tick'] == event['tick'] and state['questPoints'] == 55 and state['player']['hp'] > 0
                assert dict(state['journal'])['7363'] == 'in-progress'
                assert pack(state) == pack(initial) + Counter({item:held+got})
            assert pack(single(events,'heroes-phoenix-crossed')['state']) == pack(live)
            row.update(fault=fault, partial=short)
        assert events.index(actions[-1]) < events.index(check) and actions[-1]['before']['tick'] < check['tick']
        return dict(row, tick=check['tick'], dispatch=actions, gain=check)
    assert item == 1579 and source in ('spare','exchange') and proof['exchange']['source'] == source
    return dict(row, tick=proof['exchange']['tick'], gain=proof['exchange'])


def verify(case, initial, live, events, code, trace=()):
    cfg = seed(case)
    f = case['fixture']
    assert items(cfg['inventory']) == pack(initial) and not initial['equipment']
    step, = case['steps']
    if step in TRAVEL:
        return verify_travel(case, initial, live, events, code)
    _, _, successor, stage = SOLO[step]
    ready, proof = verify_common(case, initial, live, events, code, stage, 'heroes-'+step+'-ready')
    assert ready['next'] == successor and ready['questPoints'] == 55
    assert ready['partner'] and ready['partner'] != initial['player']['name'].lower().replace('_',' ')
    end = tile(ready['state'])
    assert [ready['position'][k] for k in ('x','z','level')] == end
    for key,item in (('key',1586),('candles',1577),('armband',1579),('air',556),('mind',558),('meals',379)):
        assert ready[key] == pack(live)[item]
    expected = pack(initial) + items(cfg['bank'])
    doors = []
    if step == 'phoenix':
        doors = [] if f['start'][1] > 9700 else [1754]
        assert ready['air'] == ready['mind'] == 55 and ready['meals'] == 8
        if 'purchase' in f:
            shop = 'betty' if f['source'] == 'betty' else 'aubury'
            proof['sale'] = rune_purchase(f['purchase'], initial, live, events, shop, trace)
            expected[f['purchase']] += 55
            expected[995] -= proof['sale']['purchase']['coinsSpent']
        assert 3235 <= end[0] <= 3254 and 9760 <= end[1] <= 9787 and end[2] == 0
    elif step == 'alfonse':
        assert 2787 <= end[0] <= 2800 and 3182 <= end[1] <= 3189 and end[2] == 0
    elif step == 'charlie':
        doors = [] if f['start'][1] == 3190 else [2628]
        assert 2787 <= end[0] <= 2800 and 3190 <= end[1] <= 3193 and end[2] == 0
    elif step == 'side-room':
        doors = ([2628] if f['start'][1] < 3190 else []) + [2629,2622]
        assert end == [2780,3198,0] and ready['key'] == 1
    else:
        assert step == 'straven'
        source = f.get('source','exchange')
        assert ready['source'] == source and ready['armband'] == 1 and not ready['candles']
        if source in ('exchange','spare'):
            exchange = single(events, 'heroes-straven-exchange')
            cost = int(source == 'exchange')
            assert exchange['spent'] == exchange['candles'] == pack(initial)[1577] == cost
            assert exchange['stage'] == 6 and exchange['source'] == source and exchange['gained'] == 1
            assert exchange['lifeId'] == proof['lifeId'] and exchange['tick'] <= proof['tick']
            assert pack(exchange['state']) == pack(live)
            expected[1577] -= cost
            expected[1579] += 1
            if source == 'spare':
                doors = [2405,1754]
                visit = next(e for e in named(events,'heroes-eel-bank') if e['ids'] == [1579])
                assert not visit['taking'] and not items(visit['stock'])[1579]
                assert not dispatched(events,'bankWithdraw')
            proof['exchange'] = exchange
        else:
            assert not named(events,'heroes-straven-exchange') and not named(events,'heroes-phoenix-talk')
    assert pack(live) == +expected, 'Unexpected stock change at Phoenix handoff'
    crossings(events, doors, proof)
    if step in ('phoenix','alfonse','charlie') or 'exchange' in proof:
        dialogue(events, proof, step)
    elif step == 'side-room':
        assert not named(events,'heroes-phoenix-talk')
    if f.get('source') == 'betty':
        sale = proof['sale']
        door = proof['crossings'][0]
        assert events.index(sale['fallback']['complete']) < events.index(door['packet']) < events.index(proof['talk'])
        assert sale['purchase']['state']['tick'] <= door['packet']['before']['tick']
        assert pack(single(events,'heroes-phoenix-crossed')['state']) == pack(live)
    source = source_receipt(case, initial, live, events, proof)
    return finish(case, proof, source)


def exercise(game, case, initial):
    seed(case)
    peer = 'ba' + game.account[2:]
    env = dict(RS_HEROES_STOP=case['steps'][-1], RS_ACTIVITY_HEROES_PARTNER=peer,
               RS_ACTIVITY_HEROES_RUN=secrets.token_hex(16))
    preload = []
    if case['fixture'].get('firstWithdrawal'):
        from pathlib import Path
        env.update(HEROES_RUNE_ACTOR=game.account, HEROES_RUNE_ITEM=str(case['fixture']['itemId']))
        preload.append(Path(__file__).with_name('phoenix-rune-bank.ts'))
    lite = game.lite
    code = game.start_script(ice.SCRIPT, env=env, preload=preload).wait()
    events = ice.records(game.directory/'task.log')
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1
    trace = []
    if case['fixture'].get('source') == 'betty':
        import json
        prefix = '[heroes-runes] '
        trace = [json.loads(line[len(prefix):]) for line in (game.directory/'engine.log').read_text().splitlines()
                 if line.startswith(prefix)]
    result = verify(case, initial, game.state(), events, code, trace)
    if case['steps'][0] not in TRAVEL:
        ready = single(events,'heroes-' + case['steps'][0] + '-ready')
        assert ready['partner'] == peer.lower()
        result['checks']['handoff-1']['partner'] = peer
    return result


def reload(game, case, live, reloaded):
    stage = SOLO[case['steps'][0]][3]
    assert saved_stage(game.directory/'checkpoint.sav') == stage
    before, after = inspect(live, stage), inspect(reloaded, stage)
    assert live['questJournal'] == reloaded['questJournal']
    assert {k:v for k,v in before.items() if k!='prayer'} == {k:v for k,v in after.items() if k!='prayer'}
    return {'saved-checkpoint':dict(after, prayerAtExit=before['prayer'])}
