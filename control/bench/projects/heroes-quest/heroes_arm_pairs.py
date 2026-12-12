"""Two adjacent Black Arm effects in one real invocation with a saved final checkpoint."""
from collections import Counter
import secrets

from arm_pairs import STEPS, seed
import black_arm_cases as arm
import black_arm_solo as solo
import ice_bench as ice
from ice_death import items
from ice_dialog import single, verify_journal
from ice_lair import named
from rockslide import tile


def create_game(case, *args):
    if case['steps'][0] == 'keyring':
        import heroes_partner
        return heroes_partner.create_game(case, *args, peer_config=seed(case, peer=True))
    import world
    return world.create_game(case, *args)


def travel_span(events, step, life):
    begin = single(events, 'heroes-' + step)
    end = single(events, 'heroes-gang-travel-ready')
    span = events[events.index(begin):events.index(end)+1]
    stage, _, successor, final_stage = arm.STAGES[step]
    assert end['step'] == begin['step'] == step and begin['stage'] == stage
    assert end['stage'] == final_stage and end['next'] == successor and end['lifeId'] == life
    reads = named(span, 'heroes-gang-journal')
    assert len(reads) >= 2 and len(solo.dispatch(span,'clickComponent',componentId=7363)) >= 2
    for row in reads:
        assert row['lifeId'] == life and row['stage'] == stage
        assert arm_page(stage, row['page']) and begin['state']['tick'] <= row['tick'] <= end['tick']
    assert reads[-1]['page'] == end['page']
    return span, end


def arm_page(stage, page):
    return solo.PAGES[stage].lower() in page.lower()


def transition(step, span, end, peer=None):
    first, last = span[0]['state'], end['state']
    before = items(first['inventory'])
    expected, gear = before.copy(), items(first['equipment'])
    proof = dict(step=step, tick=end['tick'], lifeId=end['lifeId'], stage=end['stage'], next=end['next'],
                 start=tile(first), end=tile(last), page=end['page'], observed=last)
    if step in arm.TRAVEL:
        from heroes_phoenix_pairs import verify_sailing
        if step == 'black-arm-outbound':
            from gang_solo import grubor_arrival
            grubor_arrival(span,end,proof,first,last)
        if step == 'black-arm-outbound' and end['route'] == 'ashore':
            from heroes_phoenix_pairs import check_span
            check_span(span,end,proof,first,last,7,7)
        else:
            verify_sailing(step,'black-arm',span,end,proof,first,last)
            expected[995] -= 30
    else:
        assert end['partner'] and proof['end'] == [end['position'][k] for k in ('x','z','level')]
        proof.update(source=end['source'], partner=end['partner'], talks=named(span,'heroes-black-arm-talk'),
                     objects=named(span,'heroes-black-arm-loc'), crossings=named(span,'heroes-black-arm-crossed'))
    if step == 'black-arm':
        solo.talked(span,642)
        assert any(e.get('option') == 'Is there any way I can get the rank of master thief?'
                   for e in solo.dispatch(span,'clickDialogOption'))
    elif step == 'disguise':
        pieces = named(span,'heroes-disguise-piece')
        assert len(pieces) == 3 and {p['id']:p['slot'] for p in pieces} == arm.ARMOUR
        for piece in pieces:
            item = piece['id']
            assert before[item] == 1 and piece['source'] == 'held' and piece['lifeId'] == end['lifeId']
            assert items(piece['state']['equipment'])[item] == 1
            assert any(e.get('item',{}).get('id') == item for e in solo.dispatch(span,'useInventoryItem'))
            expected[item] -= 1
            gear[item] += 1
        assert expected[995] >= 60
        proof.update(pieces=end['pieces'])
    elif step == 'grubor':
        assert proof['start'] == arm.STAGES['grubor'][1] and proof['end'] == arm.STAGES['papers'][1]
        clicks = solo.dispatch(span,'interactLoc',x=2811,z=3170,locId=2626,optionIndex=1)
        choice, = [e for e in solo.dispatch(span,'clickDialogOption') if e.get('option') == 'Four leaved clover.']
        assert len(clicks) >= 2 and all(tile(e['before']) == proof['start'] for e in clicks)
        assert span.index(clicks[0]) < span.index(choice) < span.index(clicks[-1])
        solo.crossed(span,2626,2811,3170)
    elif step == 'papers':
        solo.talked(span,790)
        assert not before[1584] and end['source'] == 'trobert'
        expected[1584] += 1
    elif step == 'garv':
        assert before[1584] == 1 and gear == Counter(arm.ARMOUR.keys())
        solo.crossed(span,2626,2810,3170,False)
        solo.talked(span,788)
        solo.crossed(span,2627,2774,3188)
    elif step == 'present-papers':
        assert before[1584] == 1
        solo.talked(span,792)
        expected[1584] -= 1
    elif step == 'misc-key':
        assert not before[1584] and not before[1586] and end['source'] == 'grip'
        solo.talked(span,792)
        expected[1586] += 1
    elif step == 'keyring':
        assert peer and end['partner'] == peer['account'] and not before[1588]
        assert peer['stage'] == 5 and end['source'] == 'drop'
        assert peer['pickup'] == single(span,'heroes-keyring-received')
        expected[1588] += 1
        proof.update(peer=peer)
    elif step == 'treasure':
        assert before[1588] == 1
        solo.crossed(span,2621,2764,3197)
    elif step == 'chest':
        assert before[1588] == 1 and not before[1577]
        assert solo.dispatch(span,'interactLoc',x=2766,z=3199,locId=2633,optionIndex=1)
        chest = single(span,'heroes-chest-received')
        assert (chest['itemId'],chest['before'],chest['after']) == (1577,0,2)
        expected[1577] += 2
    elif step == 'katrine':
        assert before[1577] == 1 and not before[1579] and end['source'] == 'exchange'
        solo.talked(span,642)
        expected[1577] -= 1
        expected[1579] += 1
    elif step not in arm.TRAVEL:
        raise ValueError('Unknown Black Arm handoff '+step)
    assert items(last['inventory']) == expected and items(last['equipment']) == gear
    assert last['tick'] == end['tick'] and last['questPoints'] == 55
    assert last['player']['hp'] > 0 and not last['dialog'] and last['modal'] == -1
    assert dict(last['journal'])['7363'] == 'in-progress'
    return proof


def verify(case, initial, live, events, code, *, peer=None):
    cfg = seed(case)
    solo.start(cfg,initial)
    solo.account(live)
    assert code == 0 and not named(events,'heroes-exit') and not named(events,'heroes-death')
    assert initial['player']['name'] == live['player']['name'] and initial['questJournal'] == live['questJournal']
    life = initial['player']['lifeId']
    assert life == live['player']['lifeId'] and (peer is not None) == (case['steps'][0] == 'keyring')
    verify_journal(events,1,initial)
    decisions = named(events,'heroes-gang-route')
    assert [e['step'] for e in decisions] == case['steps']
    checks, handoffs = {}, []
    previous, position = initial, solo.tile(initial)
    cursor = -1
    stage = case['fixture']['stage']
    for n,(step,decision) in enumerate(zip(case['steps'],decisions,strict=True),1):
        assert decision['lifeId'] == life and arm.STAGES[step][0] == stage
        span, end = (travel_span(events,step,life) if step in arm.TRAVEL else
                     solo.timeline(events,step,initial,live,stage))
        assert cursor < events.index(decision) < events.index(span[0]) < events.index(end)
        cursor = events.index(end)
        first = span[0]['state']
        for s in (decision['state'],first):
            assert tile(s) == position and items(s['inventory']) == items(previous['inventory'])
            assert items(s['equipment']) == items(previous['equipment'])
        assert previous['tick'] <= first['tick'] < end['tick'] <= live['tick']
        if handoffs:
            assert handoffs[-1]['evidence']['next'] == step
        proof = transition(step,span,end,peer)
        checks['handoff-'+str(n)] = proof
        handoffs.append(dict(step=step,tick=end['tick'],evidence=proof))
        previous, position, stage = end['state'], proof['end'], end['stage']
    assert position == solo.tile(live) and items(live['inventory']) == items(previous['inventory'])
    assert items(live['equipment']) == items(previous['equipment'])
    faults = {}
    if case['fixture'].get('ashore'):
        arrival = checks['handoff-1']
        assert arrival['sailing'] == 'ashore' and solo.worn(initial) == solo.worn(live)
        faults['Q01'] = dict(start=arrival['start'], end=arrival['end'], tick=arrival['tick'],
                             coins=arrival['shore']['coins'], stage=arrival['stage'], next=arrival['next'])
    else:
        assert solo.worn(live) == {slot:item for item,slot in arm.ARMOUR.items()}
    if 'supplyTarget' in case:
        target = case['supplyTarget']
        item, method = target['id'], target['source']
        first, last = checks['handoff-1'], checks['handoff-2']
        original = items(initial['inventory'])
        carried = items(first['observed']['inventory'])
        final = items(live['inventory'])
        assert not cfg['bank'] and not any(solo.dispatch(events, action) for action in
                                         ('bankWithdraw','bankDeposit','shopBuy','pickupItem'))
        if item in arm.ARMOUR:
            assert original[item] == carried[item] == 1 and not final[item]
            assert all(original[i] == carried[i] == final[i] == 1 for i in case['fixture']['lookalikes'])
            piece, = [e for e in named(span,'heroes-disguise-piece') if e['id'] == item]
            packet, = [e for e in solo.dispatch(span,'useInventoryItem') if e.get('item',{}).get('id') == item]
            assert piece['source'] == method == 'held' and piece['slot'] == arm.ARMOUR[item]
            assert span.index(packet) < span.index(piece) and packet['before']['tick'] < piece['tick']
            assert items(piece['state']['equipment'])[item] == 1 and not items(piece['state']['inventory'])[item]
            receipt = dict(target, tick=piece['tick'], dispatch=packet, equipped=piece)
        elif item == 995:
            fare = last['fare']
            assert method == 'inventory' and original[item] == carried[item] == fare['before'] == 60
            assert final[item] == 30 and last['deck']['cost'] == 30
            receipt = dict(target, tick=fare['tick'], fare=fare, remaining=final[item])
        elif method == 'search':
            gain = single(span,'heroes-chest-received')
            packet = solo.dispatch(span,'interactLoc',x=2766,z=3199,locId=2633,optionIndex=1)[-1]
            assert not original[item] and not carried[item] and final[item] == 2
            assert gain['lifeId'] == life and items(gain['state']['inventory']) == final
            assert span.index(packet) < span.index(gain) and packet['before']['tick'] < gain['tick']
            assert last['source'] == method
            receipt = dict(target, tick=gain['tick'], dispatch=packet, gain=gain)
        else:
            npc = {'papers':790,'misc-key':792,'katrine':642}[last['step']]
            talk = [e for e in last['talks'] if e['id'] == npc and e['success']][-1]
            packet = solo.dispatch(span,'talkToNpc',npcIndex=talk['index'])[-1]
            assert packet['target']['id'] == npc and span.index(packet) < span.index(talk)
            assert first['tick'] <= talk['tick'] <= packet['before']['tick'] < last['tick']
            assert talk['lifeId'] == life and items(talk['state']['inventory']) == carried
            if method == 'held':
                assert item == 1577 and original[item] == carried[item] == 1 and not final[item]
                assert not carried[1579] and final[1579] == 1 and last['source'] == 'exchange'
                receipt = dict(target, tick=talk['tick'], dispatch=packet, exchanged=last['tick'])
            else:
                assert not original[item] and not carried[item] and final[item] == 1 and last['source'] == method
                receipt = dict(target, tick=last['tick'], dispatch=packet, talk=talk)
        assert first['tick'] <= receipt['tick'] <= last['tick']
        checks['source-'+method] = faults['I02'] = receipt
        checks['required-items'] = dict(id=item, count=target['count'], tick=receipt['tick'])
    assert set(faults) == set(case['scenarios'])
    return dict(outcome='pass',checks=checks,handoffs=handoffs,faults=faults)


def exercise(game, case, initial):
    solo.start(seed(case),initial)
    stop = case['steps'][-1]
    if case['steps'][0] == 'keyring':
        from heroes_partner import run_pair
        solo.start(game.peer_config,game.peer_initial)
        run_pair(game,stop,'grip')
        events = ice.records(game.directory / 'task.log')
        evidence = solo.verify_grip(game,initial,events)
        return verify(case,initial,game.state(),events,0,peer=evidence)
    lite = game.lite
    env = dict(RS_HEROES_STOP=stop, RS_ACTIVITY_HEROES_PARTNER='peerfixture',
               RS_ACTIVITY_HEROES_RUN=secrets.token_hex(16))
    code = game.start_script(ice.SCRIPT,env=env).wait()
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1
    return verify(case,initial,game.state(),ice.records(game.directory / 'task.log'),code)


def reload(game, case, live, reloaded):
    # Use the same persisted J-stage and two-account checks as the solo runner.
    return solo.reload(game,dict(case,fixture=arm.fixture(case['steps'][0])),live,reloaded)
