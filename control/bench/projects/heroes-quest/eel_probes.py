"""Interruption checks for Heroes' Quest eel preparation on one disposable account."""
from collections import Counter
import json
from signal import SIGTERM
from time import sleep

import heroes_entrana as ferry
import heroes_feather as feather
import ice_bench as ice
from ice_death import items, pack
from ice_dialog import single
from ice_lair import named
from rockslide import tile

CHOICE = 'I want to find out how to catch a lava eel.'


def actions(events, name):
    return ferry.actions(events, name)


def funding_event(row):
    return (row['name'] == 'quest-coin-pickpocket' and row.get('itemId') == 995
            and row['after'] > row['before'])


def wait_for_recovery_funding(game, controller):
    """Stop at a real coin gain on the recovered life while the client stays attached."""
    running = [process for process in game.processes if process.poll() is None]
    resumed = False
    funding = None
    prefix = '[rs-activity-audit] '
    with (game.directory/'task.log').open() as log:
        while controller.poll() is None:
            offset = log.tell()
            line = log.readline()
            if not line.endswith('\n'):
                log.seek(offset)
                assert all(process.poll() is None for process in running), 'Lost a local process during recovery'
                sleep(0.05)
                continue
            if not line.startswith(prefix):
                continue
            row = json.loads(line[len(prefix):])
            if row['name'] == 'heroes-respawn':
                resumed = True
                funding = None
            if resumed and row['name'] == 'food-acquisition' and row.get('source') == 'baker':
                funding = 55 * row['requested']
            if funding and funding_event(row) and row['target'] == funding:
                controller.send_signal(SIGTERM)
                return row
    raise AssertionError('Controller exited before the recovery funding checkpoint')


def recovery_funding(case, initial, live, events, trace, cut, code):
    f = case['fixture']
    assert f['deaths'] == 1 and not f['banked'] and code in (143, -SIGTERM)
    hit, zero, spawn = [row for row in trace if row['event'] != 'stock']
    assert [row['event'] for row in (hit, zero, spawn)] == ['death', 'zero-hp', 'respawn']
    assert hit['skulled'] == f['skull'] and not spawn['skulled']
    assert hit['hp'] > 0 == zero['hp'] and spawn['hp'] > 0
    assert hit['tick'] == zero['tick'] < spawn['tick']
    assert not any(row['bank'] for row in trace)
    expected = Counter() if f['skull'] else Counter({379: 3})
    assert pack(spawn) == expected and not spawn['equipment']
    assert all(pack(hit)[item] == 1 for item in (1583, 1581, 97))
    fault = single(events, 'heroes-eel-fault')
    died = single(events, 'heroes-death')
    revived = single(events, 'heroes-respawn')
    old, new = initial['player']['lifeId'], live['player']['lifeId']
    assert fault['fault'] == 'oil-death' and not fault['dispatched'] and pack(fault['state']) == pack(hit)
    assert fault['lifeId'] == died['lifeId'] == revived['previousLife'] == old != new == revived['lifeId']
    assert died['state']['player']['hp'] == 0 < revived['state']['player']['hp']
    assert pack(revived['state']) == expected and tile(revived['state']) == [spawn[k] for k in ('x','z','level')]
    assert not any(e['kind'] == 'action' and e['outcome'] == 'dispatched'
                   and died['state']['tick'] <= e['before']['tick'] < revived['state']['tick'] for e in events)
    resumed = events[events.index(revived)+1:events.index(cut)+1]
    kit = single(resumed, 'heroes-ice-kit')
    assert kit['lifeId'] == new and pack(kit['state']) == expected
    food = next(e for e in resumed if e['name'] == 'requirement-source' and e.get('goal') == 'food'
                and e.get('source') == 'baker')
    pickaxe, = [e for e in named(resumed, 'requirement-source-outcome') if e.get('goal') == 'pickaxe' and e['acquired']]
    assert pickaxe['acquired'] == 1 and pickaxe['itemId'] in ice.PICKS
    tick = cut['state']['tick']
    assert funding_event(cut) and cut['before'] == 0 and cut['after'] > 0
    assert cut['target'] == 55 * (8 - expected[379])
    assert pickaxe['resultState']['tick'] <= food['state']['tick'] < tick <= live['tick'] and live['player']['hp'] > 0
    stocked = expected + Counter({pickaxe['itemId']: 1})
    assert any(row['life'] == 2 and pack(row) == stocked for row in trace)
    funded = stocked + Counter({995: cut['after']})
    assert any(row['life'] == 2 and pack(row) == funded for row in trace)
    assert pack(live) == funded and not live['equipment']
    assert live['questJournal'] == initial['questJournal'] and live['questPoints'] == initial['questPoints'] == 55
    proof = dict(tick=tick, boundary='recovery-funding', lifeId=new, previousLife=old, death=died['state']['tick'],
                 respawn=revived['state']['tick'], lost=dict(pack(hit)-expected), retained=dict(expected),
                 source=cut['source'], foodSource=food['source'], gained=cut['after'], target=cut['target'],
                 pickaxe=pickaxe['itemId'], pickaxeSource=pickaxe['source'],
                 emptyBank=True, position=[live['player'][k] for k in ('worldX','worldZ','level')])
    return dict(outcome='pass', checks={'handoff-1':proof},
                faults={'C01':proof, 'I02':proof},
                handoffs=[dict(step=case['steps'][0], tick=tick, evidence=proof)],
                plannedStops={'1':dict(exit=code, tick=tick, boundary='recovery-funding')})


def death_proof(case, initial, live, events, trace, queen, bird):
    f = case['fixture']
    n, mode, skull = f['deaths'], f['fault'], f['skull']
    assert n in (1,2) and mode in ('kit-death', 'oil-death', 'rod-death')
    probes, died, revived = (named(events, name) for name in ('heroes-eel-fault', 'heroes-death', 'heroes-respawn'))
    assert len(probes) == len(died) == len(revived) == n
    rows = [r for r in trace if r['event'] != 'stock']
    assert [r['event'] for r in rows] == ['death','zero-hp','respawn'] * n + ['return']
    assert rows[-1]['life'] == n+1 and not rows[-1]['skulled']
    lives, receipts = [initial['player']['lifeId']], []
    passages = feather.entrances(events)
    gloves = ferry.queen_proofs(events, queen)
    extra = 0
    for i, (fault, old, new) in enumerate(zip(probes, died, revived)):
        hit, zero, spawn, back = rows[3*i:3*i+4]
        assert hit['life'] == zero['life'] == spawn['life'] == fault['attempt'] == i+1
        assert hit['tick'] == zero['tick'] < spawn['tick'] < back['tick']
        assert hit['skulled'] == zero['skulled'] == fault['skull'] == skull and not spawn['skulled']
        assert hit['hp'] > 0 and zero['hp'] == 0 and spawn['hp'] > 0
        assert all(hit[k] == zero[k] for k in ('inventory','equipment','x','z','level'))
        assert hit['bank'] == zero['bank'] == spawn['bank']
        assert spawn['level'] == 0 and max(abs(spawn['x']-3221), abs(spawn['z']-3218)) <= 2
        assert fault['fault'] == mode and not fault['dispatched']
        assert fault['tick'] == fault['state']['tick'] and pack(fault['state']) == pack(hit)
        assert fault['lifeId'] == old['lifeId'] == new['previousLife'] == lives[-1]
        assert new['lifeId'] not in lives
        lives.append(new['lifeId'])
        before, after = old['state'], new['state']
        assert before['player']['hp'] == 0 and after['player']['hp'] > 0
        assert tile(after) == [spawn['x'], spawn['z'], 0] and not spawn['equipment']
        kept, lost = pack(spawn), pack(hit) - pack(spawn)
        assert pack(after) == kept and kept + lost == pack(hit)
        assert kept == (Counter() if skull else Counter({379:3}))
        assert lost[1583] == 1 and pack(back)[1583] == 1
        if mode == 'kit-death':
            assert fault['id'] == 558 and max(abs(hit['x']-3013), abs(hit['z']-3225)) <= 12
            assert not pack(hit)[1581] and not pack(back)[1581]
        else:
            ids = [1581,97] if mode == 'oil-death' else [1582,307]
            assert fault['inputs'] == ids and all(lost[k] and pack(back)[k] for k in ids)
        assert events.index(fault) < events.index(old) < events.index(new)
        assert fault['tick'] <= before['tick'] < after['tick']
        assert not any(e['kind'] == 'action' and e['outcome'] == 'dispatched' and
                       before['tick'] <= e['before']['tick'] < after['tick'] for e in events)
        end = events.index(probes[i+1]) if i+1 < n else len(events)
        span = events[events.index(new)+1:end]
        accepted = single(span, 'heroes-accepted')
        assert accepted['lifeId'] == lives[-1] and accepted['journal'] == 'in-progress'
        assert not pack(accepted['state'])[1583]
        if f['banked']:
            assert items(spawn['bank'])[1583] == items(back['bank'])[1583] + 1
            kit = single(span, 'heroes-ice-kit-ready')
            route = span[:span.index(kit)+1]
            stock = single(route, 'heroes-ice-bank')
            packet, = actions(route, 'bankWithdraw')
            assert stock['requested'] == 1583 and items(stock['stock'])[1583] == items(spawn['bank'])[1583]
            assert kit['source'] == 'bank' and kit['next'] == 'eel-kit' and kit['itemId'] == 1583
            assert items(ferry.frame(kit,lives[-1])['inventory'])[1583] == 1
            assert stock['tick'] <= packet['before']['tick'] < kit['tick'] and packet['parameters']['amount'] == 1
            assert not pack(single(route, 'heroes-ice-kit')['state'])[1583]
            phase = single(span,'heroes-sarim-return')
            voyage = feather.return_proof(span[span.index(phase):span.index(single(span,'heroes-sarim-ready'))+1],lives[-1])
            assert voyage['source']=='mainland' and kit['tick'] <= phase['tick']
            recovery = dict(source='bank',itemId=1583,voyage=voyage,before=items(spawn['bank'])[1583],after=items(back['bank'])[1583],
                            dispatch=packet['before']['tick'],tick=kit['tick'])
        else:
            assert not items(spawn['bank'])[1583]
            arrival = single(span, 'heroes-entrana-ready')
            phase = single(span, 'heroes-sarim-return')
            assert arrival['lifeId'] == phase['lifeId'] == lives[-1]
            gain = feather.bird_proof(span, bird[3*extra:3*extra+3], '', lives[-1], extra)
            extra += 1
            assert arrival['tick'] <= gain['tick'] <= phase['tick']
            route = feather.return_proof(span[span.index(phase):], lives[-1])
            assert route['source'] == 'entrana'
            recovery = dict(source='fire-bird', bird=gain, voyage=route)
        receipts.append(dict(lifeId=lives[-1], previousLife=lives[-2], lost=dict(lost), kept=dict(kept),
                             death=before['tick'], respawn=after['tick'], recovery=recovery))
    assert len(passages) == len(gloves) == extra and len(bird) == 3*extra
    assert lives[-1] == live['player']['lifeId']
    return dict(C01=dict(lives=lives, controllerInvocations=1, engine=rows),
                I02=dict(replacements=receipts, inbound=passages, gloves=gloves))


def glider_recovery(events, end):
    recovery = single(events, 'travel-shortcut-unconfirmed')
    arriving = recovery['start']
    assert arriving['level'] == 0 and max(abs(arriving['x']-2847),abs(arriving['z']-3498)) <= 1
    assert recovery['destination'] == dict(x=3221,z=3226,level=0)
    assert 'Sindarpos (White Wolf Mountain) -> Ta Quir Priw' in recovery['message']
    split = events.index(recovery)
    before, after = events[:split], events[split+1:]
    pilot, = [e for e in actions(before,'interactNpc') if (e.get('target') or {}).get('id') == 170]
    assert tile(pilot['before']) == [2847,3498,0] and pilot['parameters']['optionIndex'] == 1
    assert pilot['before']['tick'] <= recovery['tick'] < end and actions(after,'walkTo')
    assert not any(e['parameters'].get('componentId') == 825 for e in actions(events,'clickComponent'))
    result = dict(pilot=pilot, recovery=recovery)
    faults = named(before, 'heroes-eel-fault')
    if faults:
        fault, = faults
        assert fault['fault'] == 'oil-glider' and fault['component'] == 825 and fault['success'] is False
        assert fault['dispatched'] is False and pilot['before']['tick'] <= fault['tick'] <= recovery['tick']
        assert tile(fault['state']) == [arriving['x'],arriving['z'],0]
        result['fault'] = fault
        result['trigger'] = 'injected-departure-rejection'
    else:
        result['trigger'] = 'observed-no-departure'
    return {'I02': result}


def verify(case, initial, live, events, trace, queen, bird, end):
    mode = case['fixture'].get('fault', '')
    if mode.endswith('-death'):
        return death_proof(case, initial, live, events, trace, queen, bird)
    assert not queen and not bird and all(r['event'] == 'stock' for r in trace)
    if mode == 'oil-glider':
        return glider_recovery(events, end)
    if not mode:
        assert not named(events, 'heroes-eel-fault')
        return {}
    fault = single(events, 'heroes-eel-fault')
    tick, state = fault['tick'], fault['state']
    assert fault['fault'] == mode and state['tick'] == tick < end
    assert fault['lifeId'] == initial['player']['lifeId'] == live['player']['lifeId']
    assert pack(state)[1583] == 1 and state['questPoints'] == 55 and state['player']['hp'] > 0
    assert dict(state['journal'])['7363'] == 'in-progress'
    assert fault['dispatched'] == (mode in ('oil-restart','rod-restart'))
    rest = events[events.index(fault)+1:]
    proof = dict(fault=fault, completed=end)
    if mode == 'oil-druid-miss':
        drop = single(rest, 'heroes-eel-drop')
        assert fault['npcId'] == 14 and fault['success'] is False
        assert drop['npc'] in (1,2,3) and drop['itemId'] == 205
        assert tick < drop['killTick'] < drop['tick'] <= end and drop['acquired'] == 1
        return {'I02': dict(proof, alternate=drop)}
    if mode in ('oil-pile','oil-pile-second','rod-pile','oil-jatix','rod-harry'):
        item, source = case['fixture']['itemId'], case['fixture']['source']
        first, second = 'spawn-m43-52-0-56-15','spawn-m43-52-0-57-14'
        rod, shop = 'spawn-m44-52-0-44-7','shop-fishingshop'
        routes = {229: [first,second,'shop-herbloreshop'], 307: [rod,shop,'shop-fishingshop2'],
                  313: [shop,'shop-fishingshop2']}
        sites = {first:(2808,3343),second:(2809,3342),rod:(2860,3335),shop:(3013,3225),
                 'shop-herbloreshop':(2899,3427),'shop-fishingshop2':(2834,3445)}
        earlier = routes[item][:routes[item].index(source)]
        assert source != shop and fault['itemId'] == item and fault['count'] == 1 and not fault['success']
        assert pack(initial) == pack(state) and not pack(state)[item] and not items(trace[0]['bank'])[item]
        stock, = [e for e in named(events,'heroes-eel-bank') if e['ids'] == ([227,229] if item==229 else [item])]
        assert stock['lifeId'] == fault['lifeId'] and not stock['stock'] and not stock['taking'] and not stock.get('id')
        assert pack(stock['state']) == pack(state) and stock['tick'] == stock['state']['tick'] <= tick
        disabled = named(events,'heroes-eel-unavailable')
        outcomes = [e for e in named(events,'requirement-source-outcome') if e['goal'] == 'Heroes lava eel '+str(item)]
        assert [r['source'] for r in disabled] == earlier
        assert [r['source'] for r in outcomes] == earlier + [source]
        assert all(r['itemId'] == item and not r['before'] and r['requested'] == r['target'] == 1 for r in outcomes)
        result = outcomes[-1]
        assert result['outcome'] == 'complete' and result['acquired'] == result['after'] == 1 and not result['remaining']

        def near(s, src, radius):
            x,z = sites[src]
            a,b,plane = tile(s)
            assert plane == 0 and max(abs(a-x),abs(b-z)) <= radius

        def arrival(start, finish, src):
            area = events[events.index(start)+1:events.index(finish)]
            travel = named(area,'quest-travel')[-1]
            x,z = sites[src]
            radius = 3 if src.startswith('shop-') else 2
            assert travel['destination'] == dict(x=x,z=z,level=0,tolerance=radius) and travel['outcome']=='complete'
            near(travel['after'],src,radius)
            return travel

        last = stock
        for absent,row in zip(disabled,outcomes):
            src = row['source']
            travel = arrival(last,absent,src)
            assert events.index(absent) < events.index(row) < events.index(fault)
            assert not absent['dispatched'] and absent['itemId'] == item and absent['lifeId'] == fault['lifeId']
            assert travel['after']['tick'] <= absent['tick'] == absent['state']['tick'] <= tick
            assert pack(absent['state']) == pack(state) and row['outcome'] == 'failed'
            assert not row['after'] and not row['acquired'] and row['remaining'] == 1
            if src == shop:
                x,z = sites[src]
                near(absent['state'],src,3)
                assert absent['npcId'] == 558 and absent['index'] >= 0 and row['reason']=='Gerrant unavailable.'
                assert max(abs(absent['x']-x),abs(absent['z']-z)) <= 12
                assert not any((e.get('target') or {}).get('id')==558 for e in actions(events,'interactNpc'))
            else:
                near(absent['state'],src,2)
                assert (absent['x'],absent['z']) == sites[src] and absent['radius'] == 8
                assert absent['count'] == 1 and (item == 229 or absent['reachable'])
                assert row['reason']=='No item gain observed'
            last = row
        x,z = sites[source]
        if source.startswith('spawn-'):
            assert arrival(last,fault,source)['after']['tick'] <= tick
            near(state,source,2)
            assert (fault['x'],fault['z']) == (x,z) and fault['source'] == source
            missed, gain = named(events,'heroes-eel-pile')
            retry, = actions(events, 'spellOnGroundItem' if item == 229 else 'pickupItem')
            parameters = dict(itemId=item,x=x,z=z)
            if item == 229:
                parameters['spellComponent'] = 1168
            assert not actions(events,'shopBuy') and retry['parameters'] == parameters
            assert rest.index(missed) < rest.index(retry) < rest.index(gain) < rest.index(result)
            for n,e in enumerate((missed,gain),1):
                assert e['itemId'] == item and e['source'] == source and (e['x'],e['z']) == (x,z)
                assert e['attempt'] == n and e['lifeId'] == fault['lifeId'] and e['tick'] == e['state']['tick']
                assert e['count'] == 1 and (item == 229 or e['reachable'])
                assert e['acquired'] == n-1 and e['success'] == (n==2)
                expected = pack(state) + Counter([item]*(n-1))
                if item == 229 and n == 2:
                    expected -= Counter([556,563])
                assert pack(e['state']) == expected
            assert missed['previous'] <= tick <= missed['tick'] < gain['previous'] <= retry['before']['tick']
            gained = gain['tick']
        else:
            npc = 587 if item == 229 else 576
            first_quote, quote = named(events,'supply-shop-stock')
            missed, paid = named(events,'supply-shop-purchase')
            retry, = actions(events,'shopBuy')
            order = single(events,'heroes-eel-shop-order')
            assert not actions(events,'pickupItem') and not actions(events,'spellOnGroundItem')
            assert order['lifeId'] == fault['lifeId']
            assert pack(order['state']) == pack(state) and order['slot'] == fault['slot']
            for start,offer,attempt,purchase in ((last,first_quote,fault,missed),(missed,quote,order,paid)):
                travel = arrival(start,offer,source)
                trade, = [a for a in actions(events[events.index(travel):events.index(offer)],'interactNpc')
                          if a.get('option','').lower()=='trade']
                target = trade['target']
                assert target['id']==npc and max(abs(target['x']-x),abs(target['z']-z)) <= 12
                assert events.index(offer) < events.index(attempt) < events.index(purchase)
                assert trade['before']['tick'] <= offer['state']['tick'] <= attempt['tick'] <= purchase['state']['tick']
                assert offer['source'] == purchase['source'] == source and offer['itemId'] == purchase['itemId'] == item
                assert offer['rowPresent'] and offer['stock'] == attempt['stock'] >= 1
                assert offer['coins'] == pack(state)[995] >= offer['price'] == attempt['price'] > 0
                assert offer['requested'] == purchase['requested'] == purchase['quantity'] == 1 and not purchase['before']
                for s in (attempt['state'],offer['state'],purchase['state']):
                    near(s,source,12)
            assert not missed['acquired'] and not missed['coinsSpent'] and missed['state']['tick'] < quote['state']['tick']
            assert rest.index(order) < rest.index(retry) < rest.index(paid) < rest.index(result)
            gained = paid['state']['tick']
        assert tick < retry['before']['tick'] < gained <= end
        return dict(I02=dict(proof, bank=stock['tick'], unavailable=disabled, attempts=outcomes,
                             retry=retry['before']['tick'], gained=gained))
    talks = [e for e in actions(rest, 'talkToNpc') if (e.get('target') or {}).get('id') == 558]
    if mode.endswith('-walk'):
        retry = actions(rest, 'walkTo')[0]
        assert fault['success'] and tile(retry['before']) == tile(state)
        assert tick < retry['before']['tick'] < end
        assert (fault['x'], fault['z']) != (state['player']['x'],state['player']['z'])
        moved = next(e for e in rest if e.get('state',{}).get('player') and tile(e['state']) != tile(state))
        assert retry['before']['tick'] <= moved['state']['tick'] <= end
        return dict(N01=dict(proof, retry=retry['before']['tick']),
                    N02=dict(stationary=tile(state), arrival=tile(moved['state']), tick=moved['state']['tick']))
    if mode.endswith('-bank'):
        item = case['fixture']['itemId']
        assert fault['id'] == fault['itemId'] == item and fault['count'] == 1 and fault['success']
        missed, gained = [e for e in named(rest, 'heroes-eel-withdraw') if e['id'] == item]
        assert not missed['confirmed'] and not missed['acquired'] and missed['bankBefore'] == missed['bankAfter']
        assert gained['confirmed'] and gained['attempt'] == 2 and missed['attempt'] == 1
        packet = actions(rest, 'bankWithdraw')[0]
        assert tick < missed['tick'] <= packet['before']['tick'] < gained['tick'] <= end
        assert rest.index(missed) < rest.index(packet) < rest.index(gained)
        return dict(I02=dict(proof, retry=packet['before']['tick'], gained=gained['tick']))
    if mode.endswith('-restart'):
        resumed = single(rest, 'heroes-preflight-result')
        assert fault['signal'] == 'SIGTERM' and tick < resumed['tick'] <= end
        item = dict(kit=1581,oil=1582,rod=1585)[mode.split('-')[0]]
        assert pack(state)[item] == pack(live)[item] == 1
        assert not talks and not actions(rest, 'useItemOnItem') and not named(rest, 'heroes-eel-gerrant')
        return dict(R01=dict(proof, resumed=resumed['tick'], retained=item))
    if mode in ('gerrant-reissue','rod-recoat'):
        item = 1581 if mode == 'gerrant-reissue' else 1585
        lost, drop = fault['after'], fault['drop']
        assert fault['itemId'] == drop['id'] == item and drop['count'] == 1
        assert tile(lost['state']) == [drop['x'],drop['z'],0] and lost['lifeId'] == fault['lifeId']
        assert tick < lost['tick'] == lost['state']['tick'] < end
        assert pack(state) == pack(lost['state']) + Counter({item:1}) and not pack(lost['state'])[item]
        if item == 1581:
            first, second = named(events, 'heroes-eel-gerrant')
        else:
            first, second = [e for e in named(events, 'heroes-eel-recipe') if e['done'] and 1585 in e['ids']]
        assert [first['source'],second['source']] == (['gerrant','gerrant-reissue'] if item == 1581 else ['coat','recoat'])
        assert first['tick'] <= tick < lost['tick'] <= second['tick'] <= end
        return dict(I02=dict(proof, lost=lost['tick'], replacement=second['tick']))
    if mode == 'kit-dialog':
        retry = named(rest, 'quest-dialogue-click-retry')[0]
        assert retry['reason'] == fault['reason'] == 'stale_dialog' and retry['pageId'] == fault['pageId']
        choice = next(e for e in actions(rest, 'clickDialogOption') if e.get('option') == CHOICE)
        assert fault['text'] == CHOICE and rest.index(retry) < rest.index(choice)
        assert tick < choice['before']['tick'] < end
        return dict(D01=dict(proof, choice=choice['before']['tick']))
    if mode.endswith('-stale') or mode == 'kit-target':
        fresh = single(rest, 'heroes-eel-fresh')
        assert fresh['lifeId'] == fault['lifeId'] and tick < fresh['tick']
        packet = talks[0] if mode.startswith('kit-') else actions(rest,'useItemOnItem')[0]
        assert rest.index(fresh) < rest.index(packet) and fresh['tick'] <= packet['before']['tick'] < end
        proof.update(fresh=fresh['tick'], retry=packet['before']['tick'])
        if mode == 'kit-target':
            assert fault['id'] == fresh['id'] == 558 and fault['index'] in fault['hidden']
            return dict(T01=proof)
        assert fault['ageMs'] >= 2000 and not any(e['kind'] == 'action' for e in rest[:rest.index(fresh)])
        stale, entry = single(events, 'heroes-stale-probe'), single(events, 'heroes-preflight-result')
        assert stale['ageMs'] >= 2000 and stale['tick'] < entry['tick']
        assert not any(e['kind'] == 'action' for e in events[events.index(stale):events.index(entry)])
        return dict(R02=dict(proof, entry=stale))
    if mode.endswith('-target'):
        expected = (879,3221,3226,6) if mode == 'oil-target' else (307,2860,3335,8)
        assert tuple(fault[k] for k in ('id','x','z','radius')) == expected
        purchase = single(rest, 'supply-shop-purchase')
        assert purchase['itemId'] == (227 if mode == 'oil-target' else 307)
        assert purchase['acquired'] == 1 and tick < purchase['state']['tick'] <= end
        return dict(T01=dict(proof, fallback=purchase))
    assert mode.endswith(('-zero','-rejected')) and fault['success'] == mode.endswith('-zero')
    if mode.startswith('kit-'):
        assert fault['id'] == 558 and fault['option'] == 1
        retry = talks[0]
        assert named(rest, 'heroes-eel-talk')[0]['index'] == fault['index']
    else:
        missed, sent = [e for e in named(rest, 'heroes-eel-recipe') if fault['output'] in e['ids']]
        assert missed['previous'] == tick and not missed['done'] and missed['success'] == fault['success']
        assert missed['before'] == missed['after'] and sent['done']
        retry = actions(rest, 'useItemOnItem')[0]
        assert rest.index(missed) < rest.index(retry) < rest.index(sent)
    assert tick < retry['before']['tick'] < end
    return dict(A01=dict(proof, retry=retry['before']['tick']))
