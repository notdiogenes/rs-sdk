"""Prove consecutive Phoenix stages from one uninterrupted Heroes controller invocation."""
from collections import Counter
import secrets

import gang_solo as solo
import ice_bench as ice
from gang_cases import SOLO
from ice_death import items
from ice_dialog import single, verify_journal
from phoenix_pairs import STEPS, seed
from rockslide import tile
from world import create_game, saved_stage

pack = solo.pack


def position(state):
    p = state['player']
    return [p['worldX'], p['worldZ'], p['level']] if 'worldX' in p else tile(state)


def check_span(events, ready, proof, initial, live, stage, final):
    life = proof['lifeId']
    assert events[-1] is ready and ready['kind'] == 'milestone'
    assert ready['stage'] == final and ready['lifeId'] == life
    assert initial['tick'] <= ready['tick'] == proof['tick'] <= live['tick']
    assert position(initial) == proof['start'] and position(live) == tile(ready['state'])
    assert pack(live) == pack(ready['state'])
    assert items(initial['equipment']) == items(ready['state']['equipment']) == items(live['equipment'])
    pages, last = [], -1
    for i, event in enumerate(events):
        if event['name'] != 'heroes-gang-journal':
            continue
        segment = events[last+1:i]
        clicks = [j for j, a in enumerate(segment) if a['name'] == 'clickComponent' and a['kind'] == 'action'
                  and a['outcome'] == 'dispatched' and a['parameters']['componentId'] == 7363]
        reads = [j for j,a in enumerate(segment) if a['name'] == 'quest-journal-read' and a['component'] == 7363]
        assert clicks and reads and clicks[-1] < reads[-1]
        read = segment[reads[-1]]
        assert read['outcome'] == 'complete' and read['status'] == 'in-progress'
        assert event['page'][-400:] == read['tail'] and solo.page_number(event['page']) == event['stage']
        assert event['lifeId'] == life and event['stage'] in (stage,final)
        assert initial['tick'] <= segment[clicks[-1]]['before']['tick'] <= event['tick'] <= ready['tick']
        assert not pages or (event['tick'] >= pages[-1]['tick'] and event['stage'] >= pages[-1]['stage'])
        pages.append(event)
        last = i
    assert pages and pages[0]['stage'] == stage and pages[-1]['stage'] == final
    for event in (*pages, ready):
        s = event['state']
        assert s['tick'] == event['tick'] and s['questPoints'] == 55
        assert s['player']['hp'] > 0 and s['modal'] == -1 and not s['dialog']
        assert dict(s['journal'])['7363'] == 'in-progress'
    proof.update(stage=final, next=ready['next'], observed=ready['state'],
                 journal=[dict(stage=e['stage'], tick=e['tick'], page=e['page']) for e in pages])


def verify_sailing(step, gang, events, ready, proof, initial, live):
    """A paid crossing inside an observed pair. Neither shore alone proves travel."""
    stage, successor, destination, tolerance = solo.TRAVEL[step]
    check_span(events, ready, proof, initial, live, stage, stage)
    direction = step.rsplit('-',1)[1]
    assert step == gang + '-' + direction and ready['name'] == 'heroes-gang-travel-ready'
    assert ready['step'] == step and ready['next'] == successor and ready['cost'] == 30
    assert ready['page'] == proof['journal'][-1]['page']
    route = ready['route']
    sailors, deck, plank, shore = solo.SAILINGS[direction,route]
    fare = single(events,'heroes-gang-fare')
    board = single(events,'heroes-gang-deck')
    landed = single(events,'heroes-gang-ashore')
    assert len(proof['journal']) >= 2 and proof['journal'][0]['tick'] <= fare['tick']
    assert landed['tick'] <= proof['journal'][-1]['tick']
    sailor = solo.named(events,'heroes-gang-sailor')[-1]
    cross = solo.named(events,'heroes-gang-plank')[-1]
    balance = pack(initial)[995]
    assert fare['target'] == (60 if direction == 'outbound' else 30)
    assert fare['before'] == fare['coins'] == balance >= fare['target']
    assert pack(live) + Counter({995:30}) == pack(initial) and ready['coins'] == balance - 30
    sequence = [fare, sailor, board, cross, landed]
    indices = {id(e):i for i,e in enumerate(events)}
    for a,b in zip(sequence,sequence[1:]):
        assert indices[id(a)] < indices[id(b)] and a['tick'] <= b['tick']
    for e in sequence:
        assert e['lifeId'] == proof['lifeId'] and e['direction'] == direction and e['gang'] == gang
        assert e['tick'] == e['state']['tick'] and e['coins'] == pack(e['state'])[995]
        assert pack(e['state']) == (pack(initial) if e is fare or e is sailor else pack(live))
        assert e is fare or e['route'] == route
    assert sailor['id'] in sailors and sailor['command'] == 'talkToNpc' and sailor['success']
    talk = solo.talk_packet(events[indices[id(fare)]:indices[id(sailor)]], sailor['id'], sailor['index'])
    assert sailor['tick'] <= talk['before']['tick'] < board['tick']
    assert board['source'] == 'paid' and board['cost'] == landed['cost'] == 30
    assert board['beforeCoins'] == landed['beforeCoins'] == balance and tile(board['state']) == deck
    xy = [a + (b-a)//3 for a,b in zip(deck[:2],shore[:2])]
    assert cross['success'] and cross['id'] == plank and [cross['x'],cross['z']] == xy
    packet = solo.location_packet(events[indices[id(board)]:indices[id(cross)]], plank, xy, deck)
    assert cross['tick'] <= packet['before']['tick'] < landed['tick'] <= ready['tick']
    assert tile(landed['state']) == shore
    end = tile(ready['state'])
    assert end[2] == 0 and max(abs(end[i]-destination[i]) for i in (0,1)) <= tolerance
    if direction == 'return':
        assert pack(initial)[1577] == pack(live)[1577] == 1
    elif gang == 'black-arm':
        assert items(live['equipment']) >= Counter([1165,1125,1077])
    else:
        assert pack(live)[556] >= 55 and pack(live)[558] >= 55 and pack(live)[379] >= 8
    if gang == 'phoenix':
        doors = [1754] if direction == 'return' else [2405] if proof['start'][1] > 9700 else []
        solo.crossings(events,doors,proof)
    proof.update(sailing=route, fare=fare, sailor=talk, deck=board, plank=packet, shore=landed)
    return proof


def verify_phoenix(step, events, ready, proof, initial, live, partner):
    stage, _, successor, final = SOLO[step]
    check_span(events, ready, proof, initial, live, stage, final)
    assert ready['name'] == 'heroes-' + step + '-ready' and ready['next'] == successor
    assert ready['partner'] == partner.lower().replace('_', ' ') and ready['questPoints'] == 55
    end = tile(ready['state'])
    assert [ready['position'][k] for k in ('x','z','level')] == end and end[2] == 0
    for field,item in (('air',556),('mind',558),('key',1586),('candles',1577),('armband',1579),('meals',379)):
        assert ready[field] == pack(live)[item]
    doors = []
    if step == 'phoenix':
        doors = [] if proof['start'][1] > 9700 else [1754]
        assert ready['air'] >= 55 and ready['mind'] >= 55 and ready['meals'] >= 8
        assert 3235 <= end[0] <= 3254 and 9760 <= end[1] <= 9787
    elif step == 'alfonse':
        assert 2787 <= end[0] <= 2800 and 3182 <= end[1] <= 3189
    elif step == 'charlie':
        doors = [] if proof['start'][1] == 3190 else [2628]
        assert 2787 <= end[0] <= 2800 and 3190 <= end[1] <= 3193
    elif step == 'side-room':
        doors = ([2628] if proof['start'][1] < 3190 else []) + [2629,2622]
        assert end == [2780,3198,0] and ready['key'] == 1
    else:
        assert step == 'straven' and ready['source'] == 'exchange'
        exchange = single(events,'heroes-straven-exchange')
        assert exchange['lifeId'] == proof['lifeId'] and exchange['tick'] <= ready['tick']
        assert exchange['source'] == 'exchange' and exchange['stage'] == 6
        assert exchange['spent'] == exchange['candles'] == pack(initial)[1577] == 1
        assert exchange['gained'] == ready['armband'] == 1 and not ready['candles']
        assert pack(exchange['state']) == pack(live)
        assert pack(initial) + Counter({1579:1}) == pack(live) + Counter({1577:1})
        proof['exchange'] = exchange
    if step != 'straven':
        assert pack(initial) == pack(live)
    solo.crossings(events,doors,proof)
    if step != 'side-room':
        solo.dialogue(events, proof, step)
    proof['partner'] = ready['partner']
    return proof


def continuity(state, expected, tick):
    assert state['tick'] >= tick and state['questPoints'] == 55
    assert state['modal'] == -1 and not state['dialog'] and state['player']['hp'] > 0
    assert dict(state['journal'])['7363'] == 'in-progress'
    assert tile(state) == position(expected) and pack(state) == pack(expected)
    assert items(state['equipment']) == items(expected['equipment'])


def supply(case, initial, proofs):
    item, source = case['fixture']['itemId'], case['fixture']['source']
    if source == 'held':
        count, tick = pack(initial)[item], initial['tick']
        assert item in (556,558) and all(pack(p['observed'])[item] == count for p in proofs)
    elif source == 'inventory':
        assert item == 995
        fare, = [p['fare'] for p in proofs if 'fare' in p]
        count, tick = fare['before'],fare['tick']
        assert count == pack(initial)[995]
    else:
        assert source == 'exchange' and item == 1579 and not pack(initial)[item]
        sale = proofs[-1]['exchange']
        count, tick = sale['gained'],sale['tick']
    assert count >= case['supplyTarget']['count']
    return dict(id=item, source=source, count=count, tick=tick)


def verify(case, initial, live, events, code, partner):
    cfg = seed(case)
    assert code == 0 and not any(e['name'] in ('heroes-exit','heroes-death','heroes-respawn') for e in events)
    first, last = case['steps']
    before = solo.inspect(initial, SOLO[first][0])
    after = solo.inspect(live, SOLO[last][3])
    assert before['tile'] == case['fixture']['start'] and before['worn'] == after['worn'] == []
    assert pack(initial) == items(cfg['inventory'])
    life = initial['player']['lifeId']
    assert life == live['player']['lifeId'] and initial['player']['name'] == live['player']['name']
    assert initial['player']['name'].lower().replace('_',' ') != partner.lower().replace('_',' ')
    entry, = verify_journal(events, 1, initial)
    assert entry['lifeId'] == life
    routes = [i for i,e in enumerate(events) if e['name'] == 'heroes-gang-route']
    assert [events[i]['step'] for i in routes] == [first,last]
    assert events.index(entry) < routes[0]
    proofs, handoffs = [], []
    previous, tick = initial, entry['tick']
    for i,step in enumerate((first,last)):
        limit = routes[i+1] if i == 0 else len(events)
        segment = events[routes[i]:limit]
        route = segment[0]
        assert route['kind'] == 'decision' and route['lifeId'] == life
        continuity(route['state'], previous, tick)
        phase = single(segment, 'heroes-'+step)
        assert phase['kind'] == 'phase'
        continuity(phase['state'],route['state'],route['state']['tick'])
        ready = single(segment,'heroes-gang-travel-ready' if step in solo.TRAVEL else 'heroes-'+step+'-ready')
        start, end = segment.index(phase), segment.index(ready)
        assert 0 < start < end and phase['state']['tick'] < ready['tick'] <= live['tick']
        assert not any(e['kind'] == 'action' for e in segment[:start] + segment[end+1:])
        span = segment[start:end+1]
        proof = dict(start=tile(phase['state']),tick=ready['tick'],lifeId=life)
        final = ready['state'] if i == 0 else live
        if step in solo.TRAVEL:
            verify_sailing(step,'phoenix',span,ready,proof,phase['state'],final)
        else:
            verify_phoenix(step,span,ready,proof,phase['state'],final,partner)
        previous,tick = proof['observed'],proof['tick']
        proofs.append(proof)
        handoffs.append(dict(step=step,tick=tick,evidence=proof))
    assert proofs[0]['next'] == last and proofs[0]['stage'] == proofs[1]['journal'][0]['stage']
    edge = dict(steps=[first,last],lifeId=life,start=before['tile'],end=after['tile'],
                intermediate=proofs[1]['start'],ticks=[p['tick'] for p in proofs])
    checks = {'handoff-1':proofs[0],'handoff-2':proofs[1],'continuous':edge}
    faults = {}
    if 'Q01' in case['scenarios']:
        assert before['tile'] != SOLO[first][1]
        faults['Q01'] = edge
    if 'I02' in case['scenarios']:
        receipt = supply(case,initial,proofs)
        checks['source-'+receipt['source']] = faults['I02'] = receipt
        checks['required-items'] = dict(id=receipt['id'],count=receipt['count'])
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def exercise(game, case, initial):
    seed(case)
    partner = 'ba' + game.account[2:]
    env = dict(RS_HEROES_STOP=case['steps'][-1], RS_ACTIVITY_HEROES_PARTNER=partner,
               RS_ACTIVITY_HEROES_RUN=secrets.token_hex(16))
    lite = game.lite
    code = game.start_script(ice.SCRIPT,env=env).wait()
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1
    return verify(case, initial, game.state(), ice.records(game.directory/'task.log'), code, partner)


def reload(game, case, live, reloaded):
    stage = SOLO[case['steps'][-1]][3]
    assert saved_stage(game.directory/'checkpoint.sav') == stage
    before, after = solo.inspect(live,stage), solo.inspect(reloaded,stage)
    assert live['questJournal'] == reloaded['questJournal'] and live['player']['name'] == reloaded['player']['name']
    assert {k:v for k,v in before.items() if k != 'prayer'} == {k:v for k,v in after.items() if k != 'prayer'}
    return {'saved-checkpoint':dict(after,prayerAtExit=before['prayer'])}
