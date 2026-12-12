"""Match the two clients' cupboard, window and public keyring observations."""
import black_arm_solo as arm
import gang_solo as phoenix
import heroes_partner
import local_game
from gang_cases import make_gang_seed
from grip_cases import CUPBOARD, STEPS, WINDOW, fixture
from ice_bench import records
from ice_death import items
from ice_dialog import single, verify_journal
from ice_lair import named
from rockslide import tile
from world import saved_stage


def configs(case):
    key = '--'.join(case['steps'])
    if (case['steps'] not in STEPS or case['scenarios'] or case['id'] != 'clean' or
            case['outcome'] != 'pass' or case['fixture'] != fixture(key) or 'supplyTarget' in case):
        raise ValueError('Pending Grip fixture ' + case['id'])
    main_arm = key == 'cupboard'
    assert case['values']['gang'] == ('black-arm' if main_arm else 'phoenix')
    f = case['fixture']
    # Reuse the existing clean two-player stock. Only the start tiles differ.
    a, p = (f['start'], f['peerStart']) if main_arm else (f['peerStart'], f['start'])
    shared = dict(case, fixture=dict(group='grip-pair', stage=11, start=a))
    black = make_gang_seed(shared, 'black-arm')
    bird = make_gang_seed(shared, 'phoenix')
    bird['position'] = dict(zip(('x','z','level'), p, strict=True))
    return (black, bird) if main_arm else (bird, black)


def seed(case):
    return configs(case)[0]


def create_game(case, *args):
    return heroes_partner.create_game(case, *args, peer_config=configs(case)[1])


def matched(events, partner, signal, other):
    check, = [e for e in named(events, 'heroes-partner-verified') if e['signal'] == signal]
    milestone = single(events, 'heroes-sync-' + signal)
    assert check['partner'] == milestone['partner'] == partner
    assert check['peer'] == milestone['peer'] == other
    assert events.index(check) < events.index(milestone)
    assert check['local']['lifeId'] == milestone['lifeId']
    assert check['local']['tick'] <= milestone['tick']
    return milestone


def window(npc):
    assert 2776 <= npc['x'] <= 2779 and npc['z'] == 3198


def _lure(arm_events, phoenix_events, arm_name, phoenix_name):
    assert arm_name != phoenix_name
    a = matched(arm_events, phoenix_name, 'cupboard-ready', 'phoenix-ready')
    p = matched(phoenix_events, arm_name, 'phoenix-ready', 'cupboard-ready')
    assert tile(a['state']) == CUPBOARD and tile(p['state']) == WINDOW
    assert p['key'] == 1 and not a['ring'] and not a['key']
    # Grip can move out of sight between casts. Each return needs a new
    # dispatched choice on the same life and NPC, never a recycled page.
    lures = named(arm_events, 'heroes-grip-lured')
    assert lures, 'Missing cupboard lure'
    lure = lures[0]
    previous = a
    for current in lures:
        assert current['npcId'] == 792 and current['cupboard'] in (2635, 2636)
        assert current['lifeId'] == a['lifeId'] and tile(current['state']) == CUPBOARD
        assert current['index'] == lure['index']
        window(current)
        span = arm_events[arm_events.index(previous)+1:arm_events.index(current)]
        requests = arm.dispatch(span, 'interactLoc', x=2775, z=3196, optionIndex=1)
        assert requests and requests[-1]['parameters']['locId'] == current['cupboard']
        request = requests[-1]
        assert tile(request['before']) == CUPBOARD
        choices = arm.dispatch(span[span.index(request)+1:], 'clickDialogOption')
        selected = [e for e in choices if e.get('option') == "He won't notice me having a quick look."]
        assert len(selected) == 1, 'Missing or duplicated cupboard choice'
        choice = selected[0]
        assert previous['tick'] <= request['before']['tick'] <= choice['before']['tick'] <= current['tick']
        if current is lure:
            initial_request, initial_choice = request, choice
        previous = current
    assert not arm.dispatch(arm_events, 'spellOnNpc') and not arm.dispatch(arm_events, 'interactNpc', optionIndex=2)
    assert not arm.dispatch(phoenix_events, 'pickupItem', itemId=1588)
    return dict(lure=lure, arm=arm_name, phoenix=phoenix_name, request=initial_request, choice=initial_choice, lures=lures)


def verify_lure(arm_events, phoenix_events, arm_name, phoenix_name):
    proof = _lure(arm_events, phoenix_events, arm_name, phoenix_name)
    seen = single(phoenix_events, 'heroes-cupboard-observed')
    window(seen)
    assert seen['stage'] == 4 and seen['next'] == 'grip' and seen['npcId'] == 792
    assert seen['index'] == proof['lure']['index'] and tile(seen['state']) == WINDOW
    ready = single(phoenix_events, 'heroes-sync-phoenix-ready')
    assert ready['tick'] <= seen['tick'] and ready['lifeId'] == seen['lifeId']
    assert not arm.dispatch(phoenix_events, 'spellOnNpc') and not named(phoenix_events, 'heroes-grip-defeat')
    assert not arm.dispatch(arm_events, 'pickupItem', itemId=1588) and not named(arm_events, 'heroes-keyring-received')
    return dict(proof, observation=seen)


def verify_fight(arm_events, phoenix_events, arm_name, phoenix_name):
    proof = _lure(arm_events, phoenix_events, arm_name, phoenix_name)
    a = matched(arm_events, phoenix_name, 'keyring-ready', 'grip-defeated')
    p = matched(phoenix_events, arm_name, 'grip-defeated', 'keyring-ready')
    defeat = single(phoenix_events, 'heroes-grip-defeat')
    def follow(event):
        # Independently checked against m43_49 by check-grip-window.ts.
        reachable = {3197: range(2774, 2778), 3198: range(2774, 2780), 3199: range(2777, 2779)}
        assert event['x'] in reachable.get(event['z'], ()), 'Unreachable Grip tile'
    follow(defeat)
    index = defeat['index']
    assert index == proof['lure']['index'] and defeat['damage'] > 0 and defeat['itemId'] == 1588
    ready = single(phoenix_events, 'heroes-grip-ready')
    assert p['tick'] <= ready['tick'] and p['lifeId'] == defeat['lifeId'] == ready['lifeId']
    assert ready['stage'] == 5 and ready['next'] == 'receive-candle' and ready['key'] == 1
    assert ready['partner'] == arm_name
    first = single(phoenix_events, 'heroes-sync-phoenix-ready')
    span = phoenix_events[phoenix_events.index(first)+1:phoenix_events.index(p)]
    assert first['tick'] <= defeat['hitTick'] <= defeat['defeat'] <= p['tick']
    journals = named(span, 'heroes-gang-journal')
    assert journals
    journal = journals[-1]
    assert phoenix.page_number(journal['page']) == journal['stage'] == 5
    assert defeat['defeat'] <= journal['tick'] <= p['tick']
    packets = arm.dispatch(span, 'spellOnNpc', npcIndex=index, spellComponent=1152)
    casts = named(span, 'heroes-grip-cast')
    assert packets and len(packets) == len(casts)
    assert len(arm.dispatch(phoenix_events, 'spellOnNpc')) == len(packets)
    spent = 0
    for packet, cast in zip(packets, casts, strict=True):
        assert packet['target']['id'] == cast['npc'] == 792 and cast['index'] == index
        (follow if spent else window)(cast)
        assert tile(packet['before']) == tile(cast['state']) == WINDOW
        assert cast['success'] and cast['lifeId'] == p['lifeId']
        assert cast['previous'] <= packet['before']['tick'] <= cast['tick']
        air, mind = (cast['before'][r] - cast['after'][r] for r in ('air', 'mind'))
        assert air == mind and air in (0, 1)
        spent += air
    assert spent == defeat['spent'] > 0
    pickup = single(arm_events, 'heroes-keyring-received')
    assert pickup['lifeId'] == proof['lure']['lifeId'] == a['lifeId']
    assert pickup['itemId'] == 1588 and pickup['source'] == 'drop' and a['ring'] == 1
    assert (pickup['before'], pickup['after']) == (0, 1)
    assert proof['lure']['tick'] <= pickup['scanTick'] <= pickup['tick'] <= a['tick']
    segment = arm_events[arm_events.index(proof['lure'])+1:arm_events.index(pickup)]
    assert any(e['before']['tick'] >= pickup['scanTick'] for e in arm.dispatch(
        segment, 'pickupItem', x=defeat['x'], z=defeat['z'], itemId=1588))
    assert any(e['success'] and e['itemId'] == 1588 and e['tick'] == pickup['scanTick'] and
               (e['x'],e['z']) == (defeat['x'],defeat['z']) for e in named(segment, 'heroes-keyring-pickup'))
    return dict(proof, defeat=defeat, casts=casts, pickup=pickup)


def _check_player(client, config, before, live, stream):
    arm.start(config, before)
    arm.account(live)
    assert before['player']['name'].casefold() == live['player']['name'].casefold() == client.account
    assert before['player']['lifeId'] == live['player']['lifeId']
    assert not named(stream, 'heroes-death') and not named(stream, 'heroes-exit')
    assert before['questJournal'] == live['questJournal'] and arm.worn(before) == arm.worn(live)
    verify_journal(stream, 1, before)


def _side_room(events, initial, end, partner):
    crossing = single(events, 'heroes-side-room-ready')
    assert events.index(crossing) < events.index(single(events, 'heroes-grip')) < events.index(end)
    assert crossing['stage'] == 4 and crossing['next'] == 'grip' and crossing['partner'] == partner
    assert crossing['lifeId'] == end['lifeId'] and initial['tick'] <= crossing['tick'] < end['tick']
    assert tile(crossing['state']) == WINDOW and crossing['key'] == 1
    assert items(crossing['state']['inventory']) == items(initial['inventory'])
    proof = dict(tick=crossing['tick'], lifeId=end['lifeId'], stage=4, next='grip', observed=crossing['state'])
    phoenix.crossings(events[:events.index(crossing)], [2628,2629,2622], proof)
    return proof


def exercise(game, case, initial):
    primary, secondary = configs(case)
    assert game.peer_config == secondary
    arm.start(primary, initial)
    arm.start(secondary, game.peer_initial)
    heroes_partner.run_pair(game, case['steps'][-1], case['fixture']['peerStep'])
    main = records(game.directory / 'task.log')
    other = records(game.peer.directory / 'task.log')
    live = game.state()
    _check_player(game, primary, initial, live, main)
    _check_player(game.peer, secondary, game.peer_initial, game.peer_live, other)
    lure_only = case['steps'] == ['cupboard']
    if lure_only:
        a, p = main, other
        black, bird = game.account, game.peer.account
        a0, a1, p0, p1 = initial, live, game.peer_initial, game.peer_live
        encounter = verify_lure(a, p, black, bird)
    else:
        a, p = other, main
        black, bird = game.peer.account, game.account
        a0, a1, p0, p1 = game.peer_initial, game.peer_live, initial, live
        encounter = verify_fight(a, p, black, bird)
    # Validate both clients, even when the requested stop is a solo checkpoint.
    step = 'cupboard' if lure_only else 'keyring'
    _, black_end = arm.timeline(a, step, a0, a1, 11)
    assert black_end['partner'] == bird
    arm.solo_effect(step, dict(stage=11), a, a0, a1, black_end)
    if lure_only:
        assert all(black_end['lure'][k] == encounter['lure'][k]
                   for k in ('tick','lifeId','npcId','index','x','z','cupboard','state'))
        assert arm.tile(a1) == CUPBOARD
    else:
        assert black_end['source'] == 'drop' and black_end['ring'] == 1
    assert arm.tile(p1) == WINDOW
    label = 'heroes-cupboard-observed' if lure_only else 'heroes-grip-ready'
    phoenix_case = dict(case, fixture=dict(stage=4, start=arm.tile(p0)))
    ready, proof = phoenix.verify_common(phoenix_case, p0, p1, p, 0, 4 if lure_only else 5, label)
    expect = items(p0['inventory'])
    if not lure_only:
        for rune, key in ((556, 'air'), (558, 'mind')):
            expect[rune] -= encounter['defeat']['spent']
            assert expect[rune] == ready[key]
    assert items(p1['inventory']) == expect
    peer = dict(account=game.peer.account, exit=game.peer_exit, sdkCalls=game.peer_calls,
                initialSaveSha256=local_game.digest(game.peer.directory / 'initial.sav'))
    if lure_only:
        proof = dict(tick=black_end['tick'], lifeId=black_end['lifeId'], stage=11,
                     next='keyring', observed=black_end['state'], page=black_end['page'], observer=proof)
    else:
        proof['keyring'] = black_end
    proof.update(partner=peer, encounter=encounter)
    evidence = [proof]
    if len(case['steps']) == 2:
        evidence.insert(0, _side_room(p, p0, ready, black))
    return dict(outcome='pass', faults={},
                checks={'handoff-' + str(i+1):entry for i,entry in enumerate(evidence)},
                handoffs=[dict(step=step, tick=entry['tick'], evidence=entry)
                          for step,entry in zip(case['steps'], evidence, strict=True)])


def reload(game, case, live, reloaded):
    def check(client, stage, before, after):
        path = client.directory / 'checkpoint.sav'
        assert saved_stage(path) == stage
        assert before['questJournal'] == after['questJournal']
        observed = arm.account(after)
        assert arm.account(before) == observed and observed['name'].casefold() == client.account
        return dict(observed, stage=stage, checkpointSaveSha256=local_game.digest(path))
    main, peer = (11,4) if case['steps'] == ['cupboard'] else (5,11)
    return {'saved-checkpoint': dict(primary=check(game, main, live, reloaded),
                                     partner=check(game.peer, peer, game.peer_live, game.peer_reloaded))}
