"""Verify Black Arm milestones against SDK actions, journal pages and both clients at Grip."""
from collections import Counter
import secrets

import ice_bench as ice
from black_arm_cases import ARMOUR, STAGES, STEPS, TRAVEL, seed
from gang_cases import make_gang_seed
from ice_death import items
from ice_dialog import single
from ice_lair import named
from world import saved_stage

PAGES = {
    1: 'Katrine (the leader of the Black Arm Gang',
    7: "I spoke to Katrine about the master thief's armband",
    8: 'I used the Black Arm password to enter',
    9: 'Trobert, the Brimhaven Black Arm leader',
    10: 'I managed to pass myself off as Hartigen the Black',
    11: 'I presented myself to Grip',
    12: 'With the help of a Phoenix Gang member who killed Grip',
    13: "I gave Scarface Pete's candlestick to Katrine",
}
DOORS = {2626:(2811,3170), 2627:(2774,3187), 2621:(2764,3197)}


def create_game(case, *args):
    if case['fixture'].get('group') == 'grip-pair':
        import heroes_partner
        peer = make_gang_seed(case, 'phoenix')
        if case['fixture'].get('source') == 'retry':
            # Two complete Wind Strike loads let Phoenix stay at the window
            # for both encounters, with every rune accounted for below.
            for stack in peer['inventory']:
                if stack['id'] in (556,558):
                    stack['count'] = case['fixture']['runes']
        return heroes_partner.create_game(case, *args, peer_config=peer)
    import world
    return world.create_game(case, *args)


def tile(s):
    return [s['player'][k] for k in ('worldX','worldZ','level')]


def worn(s):
    return {i['slot']: i['id'] for i in s['equipment']}


def account(s):
    p = s['player']
    assert s['inGame'] and p['hp'] > 0 and not p['isDead'] and p['level'] == 0
    assert s['questPoints'] == 55 and s['questJournal']['7363'] == 'in-progress'
    assert not s['dialog']['isOpen'] and not s['dialog'].get('isWaiting') and s['modalInterface'] == -1
    assert not s.get('modalOpen') and not s.get('trade',{}).get('isOpen')
    assert items(s['inventory'])[1583] == items(s['inventory'])[2149] == 1
    return dict(name=p['name'], tile=tile(s), worn=sorted(worn(s).items()),
                pack=sorted(items(s['inventory']).items()), points=s['questPoints'])


def start(cfg, initial):
    account(initial)
    assert tile(initial) == [cfg['position'][k] for k in ('x','z','level')]
    assert items(initial['inventory']) == items(cfg['inventory']) + Counter({995:cfg['coins']})
    assert worn(initial) == {item['slot']:item['id'] for item in cfg['equipment']}
    if cfg['varps'].get(116) == 15:
        assert initial['questJournal']['7376'] == 'complete'


def dispatch(events, name, **params):
    return [e for e in named(events, name) if e.get('kind') == 'action' and e.get('outcome') == 'dispatched'
            and all(e['parameters'].get(k) == v for k,v in params.items())]


def timeline(events, step, initial, live, stage):
    begin, end = (single(events, 'heroes-' + step + suffix) for suffix in ('','-ready'))
    span = events[events.index(begin):events.index(end)+1]
    journals = named(span, 'heroes-gang-journal')
    expected = STAGES[step][3]
    life = live['player']['lifeId']
    assert len(journals) >= 2 and len(dispatch(span,'clickComponent',componentId=7363)) >= 2
    assert journals[0]['stage'] == stage and journals[-1]['stage'] == end['stage'] == expected
    assert journals[-1]['page'] == end['page'] and end['next'] == STAGES[step][2]
    assert initial['tick'] <= begin['tick'] <= journals[0]['tick'] <= journals[-1]['tick'] <= end['tick'] <= live['tick']
    for event in (begin,*journals,end):
        state = event['state']
        assert event['lifeId'] == life and state['tick'] == event['tick'] and state['questPoints'] == 55
        assert not state['dialog'] and state['modal'] == -1 and state['player']['hp'] > 0
        if 'page' in event:
            assert PAGES[event['stage']].lower() in event['page'].lower()
    assert begin['partner'] == end['partner'] != live['player']['name'].casefold()
    return span, end


def talked(span, npc):
    assert any(e['success'] and e['id'] == npc and dispatch(span, 'talkToNpc', npcIndex=e['index'])
               for e in named(span, 'heroes-black-arm-talk'))


def crossed(span, door, x, z, entering=True):
    proof, = [e for e in named(span,'heroes-black-arm-crossed') if e['id'] == door and e['entering'] is entering]
    assert (proof['x'], proof['z']) == (x,z)
    assert (proof['state']['player']['x'],proof['state']['player']['z'],proof['state']['player']['plane']) == (x,z,0)
    dx,dz = DOORS[door]
    if door == 2621 and entering:
        assert any(e['item']['id'] == 1588 for e in dispatch(span,'useItemOnLoc',x=dx,z=dz,locId=door))
    elif door == 2626:
        origin = 2810 if entering else 2811
        assert (x,z) == (2811 if entering else 2810,3170)
        packets = dispatch(span,'interactLoc',x=dx,z=dz,locId=door,optionIndex=1)
        assert packets and span.index(packets[-1]) < span.index(proof)
        for packet in packets:
            frame = packet['before']
            p = frame['player']
            assert (p['x'],p['z'],p['plane']) == (origin,3170,0)
            assert not frame['dialog'] and frame['tick'] < proof['tick']
    else:
        assert dispatch(span,'interactLoc',x=dx,z=dz,locId=door,optionIndex=1)


def solo_effect(step, f, span, before, live, end):
    stage = f['stage']
    expected, after = items(before['inventory']), items(live['inventory'])
    source = end['source']
    assert tile(live) == [end['position'][k] for k in ('x','z','level')]
    if step != 'disguise':
        assert worn(before) == worn(live)
    if step == 'black-arm' and stage == 1:
        talked(span,642)
    elif step == 'disguise':
        assert worn(live) == {slot:item for item,slot in ARMOUR.items()}
        pieces = named(span,'heroes-disguise-piece')
        assert len(pieces) == 3 and {p['id']:p['slot'] for p in pieces} == ARMOUR
        assert end['pieces'] == [{k:p[k] for k in ('id','slot','source')} for p in pieces]
        if f.get('itemId') == 995 and f['source'] == 'bank':
            assert not expected[995]
            expected[995] += f['price'] + f['fares']
        for p in pieces:
            assert p['lifeId'] == end['lifeId'] and items(p['state']['equipment'])[p['id']] == 1
            equipped = [e for e in dispatch(span,'useInventoryItem') if e.get('item',{}).get('id') == p['id']]
            if p['source'] == 'worn':
                assert worn(before).get(p['slot']) == p['id'] and not equipped
            else:
                assert worn(before).get(p['slot']) != p['id'] and len(equipped) == 1
                assert span.index(equipped[0]) < span.index(p)
            if p['source'] == 'held':
                assert expected[p['id']] == 1
                expected[p['id']] -= 1
            elif p['source'] in ('valaine','horvik','louie'):
                buy, = [e for e in named(span,'supply-shop-purchase') if e['itemId'] == p['id']]
                assert buy['source'] == p['source'] and buy['coinsSpent'] > 0 and buy['acquired'] == 1
                assert span.index(buy) < span.index(equipped[0])
                expected[995] -= buy['coinsSpent']
        assert after[995] >= 60 and len(live['inventory']) <= 25
    elif step == 'grubor':
        crossed(span,2626,2811,3170)
        choices = [e for e in dispatch(span,'clickDialogOption') if e.get('option') == 'Four leaved clover.']
        if stage == 7:
            choice, = choices
            packets = dispatch(span,'interactLoc',locId=2626,x=2811,z=3170,optionIndex=1)
            assert span.index(packets[0]) < span.index(choice) < span.index(packets[-1])
        else:
            assert stage == 8 and not choices
    elif step == 'papers':
        if not expected[1584]:
            talked(span,790)
        expected[1584] = 1
    elif step == 'garv':
        if stage == 9:
            assert worn(live) == {slot:item for item,slot in ARMOUR.items()}
            talked(span,788)
            crossed(span,2626,2810,3170,False)
        crossed(span,2627,2774,3188)
        assert after[1584] == 1
    elif step == 'present-papers' and stage == 10:
        talked(span,792)
        expected[1584] -= 1
        assert not after[1584]
    elif step == 'misc-key':
        if not expected[1586]:
            talked(span,792)
        expected[1586] = 1
    elif step == 'keyring':
        expected[1588] = 1
    elif step == 'treasure':
        if not f.get('resumed'):
            crossed(span,2621,2764,3197)
        assert after[1588] == 1
    elif step == 'chest':
        if source == 'bank':
            assert stage == 12 and f.get('source') == 'bank' and not expected[1577]
            assert not named(span,'heroes-chest-received') and not dispatch(span,'interactLoc',locId=2633)
        elif not expected[1577]:
            assert dispatch(span,'interactLoc',locId=2633,x=2766,z=3199,optionIndex=1)
            chest = single(span,'heroes-chest-received')
            assert (chest['itemId'],chest['before'],chest['after']) == (1577,0,2)
        else:
            assert expected[1577] == 2 and source == 'held'
        expected[1577] = 2
    elif step == 'katrine':
        if source in ('exchange','spare'):
            talked(span,642)
        if stage == 12 and expected[1577]:
            expected[1577] -= 1
        expected[1579] = 1
    assert after == expected, (expected, after)
    assert items(end['state']['inventory']) == after and items(end['state']['equipment']) == items(live['equipment'])
    for name,item in [('papers',1584),('miscKey',1586),('ring',1588),('candles',1577),('armband',1579),('coins',995)]:
        assert end[name] == after[item]


def source_proof(case, events, end, live):
    f, target = case['fixture'], case['supplyTarget']
    item, source = target['id'], target['source']
    assert (item,source) == (f['itemId'],f['source'])
    if case['steps'] == ['disguise']:
        if item in ARMOUR and source in ('held','worn','bank'):
            assert not dispatch(events,'shopBuy')
            if source == 'bank':
                packet, = dispatch(events,'bankWithdraw')
                assert packet['parameters'] == dict(slot=0,amount=1)
            else:
                assert not dispatch(events,'bankWithdraw')
                assert all(items(live['inventory'])[i] == 1 for i in f.get('lookalikes',[]))
        else:
            gear = f.get('purchase',item)
            shop,npc,slot = {1165:('valaine',536,1),1125:('horvik',549,8),1077:('louie',542,3)}[gear]
            piece, = [p for p in end['pieces'] if p['id'] == gear]
            assert piece['source'] == shop and worn(live).get(ARMOUR[gear]) == gear
            stock = single(events,'supply-shop-stock')
            buy = single(events,'supply-shop-purchase')
            packet, = dispatch(events,'shopBuy')
            assert packet['parameters'] == dict(slot=slot,amount=1)
            trades = [e for e in dispatch(events,'interactNpc',optionIndex=3) if e.get('target',{}).get('id') == npc]
            assert trades and events.index(trades[-1]) < events.index(stock) < events.index(packet) < events.index(buy)
            assert all((e['source'],e['itemId'],e['requested']) == (shop,gear,1) for e in (buy,stock))
            assert stock['rowPresent'] and stock['stock'] > 0 and buy['coinsSpent'] == stock['price'] > 0
            assert buy['before'] == 0 and buy['quantity'] == buy['acquired'] == 1
            assert stock['coins'] - buy['coinsSpent'] == items(live['inventory'])[995] == end['coins'] >= 60
            if shop == 'valaine':
                exit = single(events,'heroes-disguise-exit')
                stairs = dispatch(events,'interactLoc',locId=1723,x=3188,z=3355,optionIndex=1)
                assert stairs and events.index(buy) < events.index(stairs[-1]) < events.index(exit)
                assert exit['lifeId'] == end['lifeId'] and exit['before']['player']['plane'] == 1
                assert all(items(exit[k]['inventory'])[995] == end['coins'] for k in ('before','state'))
                p = exit['state']['player']
                assert (p['x'],p['z'],p['plane']) == (3191,3364,0) and tile(live) == [3191,3364,0]
            if item == 995:
                assert stock['price'] == target['count'] == f['price'] and end['coins'] == f['fares']
                budget = f['price'] + f['fares']
                proof = dict(target,tick=end['tick'],stock=stock,purchase=buy,retained=end['coins'])
                if source == 'bank':
                    need = single(events,'heroes-disguise-shortfall')
                    assert (need['shop'],need['itemId'],need['coins'],need['price'],need['fares']) == (shop,gear,0,f['price'],f['fares'])
                    assert need['stock'] > 0 and need['lifeId'] == end['lifeId']
                    withdrawn, = dispatch(events,'bankWithdraw')
                    assert withdrawn['parameters'] == dict(slot=0,amount=budget)
                    balance, = [e for e in named(events,'requirement-source-outcome') if e.get('itemId') == 995]
                    assert balance['source'] == 'bank' and balance['outcome'] == 'complete'
                    assert balance['before'] == balance['remaining'] == 0
                    assert balance['requested'] == balance['acquired'] == balance['after'] == budget
                    assert events.index(need) < events.index(withdrawn) < events.index(balance) < events.index(trades[-1])
                    proof.update(shortfall=need,withdrawal=withdrawn,balance=balance)
                else:
                    assert source == 'inventory' and not dispatch(events,'bankWithdraw')
                    assert not named(events,'heroes-disguise-shortfall')
                    assert items(single(events,'heroes-disguise')['state']['inventory'])[995] == budget
                return proof
    if source == 'reissue' and case['steps'] == ['misc-key']:
        assert item == 1586 and target['count'] == 1 and end['source'] == 'reissue'
        begin = single(events,'heroes-misc-key')
        dropped = single(events,'heroes-misc-key-drop')
        lost = single(events,'heroes-misc-key-lost')
        first, empty, last = named(events[events.index(begin):events.index(end)],'heroes-gang-journal')
        assert all(e['stage'] == 11 for e in (first,empty,last))
        assert (lost['itemId'],lost['source']) == (1586,'grip')
        assert not dispatch(events,'pickupItem',itemId=item) and not dispatch(events,'bankWithdraw')
        base = items(begin['state']['inventory'])
        assert not base[item] and base[1583] == base[2149] == 1
        full = base + Counter({item:1})
        assert items(live['inventory']) == full
        issued = lost['before']
        assert items(dropped['before']['inventory']) == full
        p = dropped['before']['player']
        assert dropped['drop'] == dict(x=p['x'],z=p['z'],id=item,count=1)
        assert issued['tick'] <= dropped['before']['tick'] < dropped['tick']
        for event in (begin,first,issued,dropped,empty,lost,last,end):
            assert event['lifeId'] == end['lifeId'] and event['tick'] == event['state']['tick']
            assert items(event['state']['inventory']) == (full if event in (issued,last,end) else base)
        order = [events.index(row) for row in (begin,first,dropped,empty,lost,last,end)]
        assert order == sorted(set(order))
        assert first['tick'] <= issued['tick'] < dropped['tick'] <= empty['tick'] <= lost['tick'] < last['tick'] <= end['tick']
        # Require a second real conversation. A pickup or a ready label
        # alone cannot demonstrate Grip's replacement dialogue.
        requests = []
        for start,finish in ((first,dropped),(lost,last)):
            span = events[events.index(start):events.index(finish)]
            talk = single(span,'heroes-black-arm-talk')
            assert talk['id'] == 792 and talk['success'] and talk['lifeId'] == end['lifeId']
            assert items(talk['state']['inventory']) == base
            packet, = dispatch(span,'talkToNpc',npcIndex=talk['index'])
            choices = [row for row in dispatch(span,'clickDialogOption') if row.get('option') != 'Click here to continue']
            assert [row.get('option') for row in choices] == ['So what do my duties involve?', 'Anything I can do now?']
            assert span.index(packet) < span.index(choices[0])
            requests.append(dict(index=talk['index'],tick=talk['tick'],choices=[row['option'] for row in choices]))
        return dict(target,tick=end['tick'],requests=requests,drop=dropped,loss=lost)
    if source == 'bank' and case['steps'] == ['chest']:
        assert item == 1577 and target['count'] == 2 and end['source'] == 'bank'
        # The fixture has a single bank slot. SDK slot labels can refer to
        # the backpack, so match the packet and both measured balances.
        packets, gains = dispatch(events,'bankWithdraw'), named(events,'heroes-trade-spare')
        assert len(packets) == len(gains) == 1
        packet, gain = packets[0], gains[0]
        assert (packet['parameters']['slot'],packet['parameters']['amount']) == (0,2)
        assert (gain['itemId'],gain['before'],gain['after'],gain['take']) == (1577,2,0,2)
        assert events.index(packet) < events.index(gain)
        assert packet['before']['tick'] < gain['state']['tick'] <= end['tick']
        assert items(gain['state']['inventory'])[item] == items(live['inventory'])[item] == 2
        return dict(target, tick=gain['state']['tick'], dispatch=packet, gain=gain)
    if source == 'bank':
        withdrawn, = [e for e in named(events,'heroes-eel-withdraw') if e['id'] == item and e['confirmed']]
        assert withdrawn['bankBefore'] - withdrawn['bankAfter'] == withdrawn['acquired'] == 1
        assert dispatch(events,'bankWithdraw')
    if item in ARMOUR:
        p, = [entry for entry in end['pieces'] if entry['id'] == item]
        assert p['source'] == source and p['slot'] == ARMOUR[item]
        count = int(worn(live).get(ARMOUR[item]) == item)
    elif item == 1577 and case['steps'] == ['katrine']:
        assert end['source'] == 'exchange' and end['armband'] == 1
        count = 1  # consumed by the verified exchange
    else:
        assert end['source'] == source
        count = items(live['inventory'])[item]
    assert count == target['count']
    return dict(id=item,count=count,source=source,tick=end['tick'])


def verify(case, initial, live, events, code, *, peer=None):
    from ice_dialog import verify_journal
    start(seed(case), initial)
    account(live)
    step = case['steps'][-1]
    if step in TRAVEL:
        from gang_solo import verify_travel
        return verify_travel(case, initial, live, events, code)
    assert code == 0 and not named(events,'heroes-exit') and not named(events,'heroes-death')
    assert initial['questJournal'] == live['questJournal'] and initial['player']['name'] == live['player']['name']
    assert initial['player']['lifeId'] == live['player']['lifeId']
    verify_journal(events, 1, initial)
    f = case['fixture']
    assert (peer is not None) == (f['group'] == 'grip-pair')
    checks, faults, handoffs = {}, {}, []
    for n, current in enumerate(case['steps'], 1):
        span, end = timeline(events, current, initial, live, f['stage'])
        proof = dict(tick=end['tick'], lifeId=end['lifeId'], next=end['next'], stage=end['stage'],
                     position=end['position'], source=end['source'], observed=end['state'], page=end['page'],
                     actions=named(span,'heroes-black-arm-loc') + named(span,'heroes-black-arm-talk'),
                     crossings=named(span,'heroes-black-arm-crossed'))
        if current == step:
            solo_effect(current, f, span, initial, live, end)
        if peer:
            assert end['partner'] == peer['account']
            proof['grip'] = peer
        if handoffs:
            assert handoffs[-1]['tick'] < end['tick'] and handoffs[-1]['evidence']['next'] == current
        handoffs.append(dict(step=current, tick=end['tick'], evidence=proof))
        checks['handoff-' + str(n)] = proof
    if 'Q01' in case['scenarios']:
        assert f['resumed']
        faults['Q01'] = dict(initial=f['stage'], stage=end['stage'], start=tile(initial), end=tile(live))
    if 'I01' in case['scenarios']:
        assert len(initial['inventory']) == 28 - f['slots'] and len(live['inventory']) == 28
        faults['I01'] = dict(start=f['slots'], end=0)
    if 'supplyTarget' in case:
        supply = source_proof(case, events, end, live)
        checks['source-' + supply['source']] = faults['I02'] = supply
        checks['required-items'] = dict(id=supply['id'], count=supply['count'])
    assert set(faults) == set(case['scenarios'])
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def verify_grip(game, initial, entries):
    from ice_dialog import verify_journal
    import local_game
    peer, before, live = game.peer, game.peer_initial, game.peer_live
    start(game.peer_config, before)
    account(live)
    events = ice.records(peer.directory / 'task.log')
    assert not named(events, 'heroes-death') and not named(events,'heroes-exit')
    verify_journal(events,1,before)
    assert before['player']['name'].casefold() == live['player']['name'].casefold() == peer.account
    assert initial['player']['name'].casefold() == game.account != peer.account
    ready = single(events,'heroes-grip-ready')
    assert ready['partner'] == game.account and ready['stage'] == 5 and ready['next'] == 'receive-candle'
    assert ready['lifeId'] == live['player']['lifeId'] == before['player']['lifeId']
    assert tile(live) == [2780,3198,0] and ready['key'] == 1 and not ready['candles'] and not ready['armband']
    reads = named(events, 'heroes-gang-journal')
    assert reads[0]['stage'] == 4 and reads[-1]['stage'] == 5
    assert 'killed Grip and got the Treasure Room key for them' in reads[-1]['page']
    assert len(dispatch(events,'clickComponent',componentId=7363)) >= 2
    retry = game.case['fixture'].get('source') == 'retry'
    defeats = named(events,'heroes-grip-defeat')
    assert len(defeats) == (2 if retry else 1)
    spells = named(events,'heroes-grip-cast')
    expected = items(before['inventory'])
    offset = 0
    for defeat in defeats:
        span = events[offset:events.index(defeat)]
        offset += len(span) + 1
        assert defeat['damage'] > 0 and defeat['itemId'] == 1588 and defeat['spent'] > 0
        assert defeat['lifeId'] == ready['lifeId'] and defeat['hitTick'] <= defeat['defeat'] <= ready['tick']
        casts = named(span,'heroes-grip-cast')
        assert casts and dispatch(span,'spellOnNpc',npcIndex=defeat['index'])
        assert all(e['npc'] == 792 and e['index'] == defeat['index'] and e['lifeId'] == ready['lifeId'] for e in casts)
        for rune, name in ((556,'air'),(558,'mind')):
            spent = sum(e['before'][name] - e['after'][name] for e in casts)
            assert spent == defeat['spent'] and casts[0]['before'][name] == expected[rune]
            expected[rune] -= spent
            assert casts[-1]['after'][name] == expected[rune]
    assert not named(events[offset:],'heroes-grip-cast')
    assert expected[556] == ready['air'] and expected[558] == ready['mind']
    assert expected == items(live['inventory']) and worn(before) == worn(live)
    signals = [('cupboard-ready','phoenix-ready')]
    if retry:
        signals.extend([('retry-lure','grip-defeated'),('cupboard-ready','phoenix-ready')])
    signals.append(('keyring-ready','grip-defeated'))
    for stream, other, pairs in ((entries,peer.account,signals), (events,game.account,[(b,a) for a,b in signals])):
        checks = named(stream,'heroes-partner-verified')
        assert [(e['signal'],e['peer']) for e in checks] == pairs
        assert all(e['partner'] == other for e in checks)
    assert not dispatch(entries,'spellOnNpc') and not dispatch(entries,'interactNpc',optionIndex=2)
    assert not dispatch(events,'pickupItem',itemId=1588)
    pickup = single(entries,'heroes-keyring-received')
    assert pickup['itemId'] == 1588 and pickup['before'] == 0 and pickup['after'] == 1
    assert pickup['source'] == ('retry' if retry else 'drop') and pickup['scanTick'] <= pickup['tick']
    spans = [entries[:entries.index(pickup)]]
    extra = {}
    if retry:
        first, second = defeats
        assert first['defeat'] < second['hitTick']
        assert any(e['stage'] == 5 and first['defeat'] <= e['tick'] < second['hitTick'] for e in reads)
        expiry = single(entries,'heroes-keyring-expiry')
        failed, = [e for e in named(entries,'heroes-keyring-pickup') if not e['success']]
        assert expiry['dispatched'] is False and failed['source'] == 'drop'
        for e in (expiry,failed):
            assert (e['x'],e['z'],e['itemId']) == (first['x'],first['z'],1588)
        for e in (failed,expiry['before'],expiry):
            assert e['lifeId'] == initial['player']['lifeId'] and e['tick'] == e['state']['tick']
            assert items(e['state']['inventory']) == items(initial['inventory'])
        assert expiry['respawn'] == dict(id=792,index=second['index'])
        assert failed['tick'] <= expiry['before']['tick'] <= expiry['lastSeen'] < expiry['absent'] < expiry['tick']
        assert expiry['tick'] < pickup['scanTick'] and entries.index(expiry) < entries.index(failed) < entries.index(pickup)
        spans = [entries[:entries.index(expiry)],entries[entries.index(failed)+1:entries.index(pickup)]]
        assert not dispatch(spans[0],'pickupItem',itemId=1588)
        extra['retry'] = dict(defeat=first,expiry=expiry,missed=failed)
    for span, result in zip(spans,defeats,strict=True):
        assert any(e['index'] == result['index'] and e['npcId'] == 792 and
                   dispatch(span,'interactLoc',locId=e['cupboard'],x=2775,z=3196,optionIndex=1)
                   for e in named(span,'heroes-grip-lured'))
    final = defeats[-1]
    assert dispatch(spans[-1],'pickupItem',x=final['x'],z=final['z'],itemId=1588)
    assert any(e['success'] and e['source'] == pickup['source'] and (e['x'],e['z']) == (final['x'],final['z'])
               for e in named(spans[-1],'heroes-keyring-pickup'))
    return dict(account=peer.account, stage=5, next=ready['next'], tick=ready['tick'], defeat=final, **extra,
                casts=len(spells), pickup=pickup, sdkCalls=game.peer_calls, exit=game.peer_exit,
                initialSaveSha256=local_game.digest(peer.directory / 'initial.sav'))


def exercise(game, case, initial):
    start(seed(case), initial)
    if case['fixture']['group'] == 'grip-pair':
        from heroes_partner import run_pair
        start(game.peer_config, game.peer_initial)
        run_pair(game,'keyring','grip')
        events = ice.records(game.directory / 'task.log')
        peer = verify_grip(game, initial, events)
        return verify(case,initial,game.state(),events,0,peer=peer)
    env = dict(RS_HEROES_STOP=case['steps'][-1], RS_ACTIVITY_HEROES_PARTNER='peerfixture',
               RS_ACTIVITY_HEROES_RUN=secrets.token_hex(16))
    preloads = []
    if case['steps'] == ['misc-key'] and case['fixture'].get('source') == 'reissue':
        env['HEROES_KEY_ACTOR'] = game.account
        preloads.append(ice.HERE / 'misc-key-loss.ts')
    lite = game.lite
    code = game.start_script(ice.SCRIPT,env=env,preload=preloads).wait()
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1
    return verify(case,initial,game.state(),ice.records(game.directory / 'task.log'),code)


def reload(game, case, live, reloaded):
    def saved(client, stage, before, after):
        import local_game
        path = client.directory / 'checkpoint.sav'
        assert saved_stage(path) == stage and before['questJournal'] == after['questJournal']
        proof = account(after)
        assert proof == account(before)
        return dict(proof, stage=stage, checkpointSaveSha256=local_game.digest(path))
    result = saved(game,STAGES[case['steps'][-1]][3],live,reloaded)
    if case['fixture']['group'] == 'grip-pair':
        result['peer'] = saved(game.peer,5,game.peer_live,game.peer_reloaded)
    return {'saved-checkpoint':result}
