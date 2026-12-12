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
    if case['steps'] not in STEPS or case['outcome'] != 'pass' or 'supplyTarget' in case:
        raise ValueError('Pending Grip fixture ' + case['id'])
    step = case['steps'][-1]
    variants = {'clean': ([],{}), 'delayed-partner': (['C01'],{}),
                'quick-look-retry': (['D01'],dict(fault='choice',actor='cupboard' if key=='cupboard' else 'keyring')),
                'ring-room-1': (['I01'],dict(free=1)), 'ring-room-2': (['I01'],dict(free=2))}
    for mode,code in (('target','T01'),('zero','A01'),('rejected','A01'),('stale','R02')):
        variants[step+'-'+mode] = ([code],dict(fault=mode,actor=step))
    if key == 'cupboard':
        variants['mansion-door'] = (['N01','N02'],dict(start=[2774,3187,0],fault='door',actor=step))
    else:
        variants['phoenix-full'] = (['I01'],dict(free=1,full=True))
        if key == 'side-room--grip':
            variants['side-door'] = (['N01','N02'],dict(fault='door',actor=step))
    if case['id'] not in variants:
        raise ValueError('Pending Grip fixture ' + case['id'])
    scenarios, fields = variants[case['id']]
    if case['scenarios'] != scenarios or case['fixture'] != dict(fixture(key),**fields):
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
    if 'free' in f:
        for cfg,free in ((black,f['free']), (bird,0 if f.get('full') else None)):
            if free is not None:
                cfg['inventory'].extend(dict(id=1511,count=1) for _ in range(28-free-len(cfg['inventory'])))
                assert len(cfg['inventory']) == 28-free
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
    proof = dict(lure=lure, arm=arm_name, phoenix=phoenix_name, request=initial_request, choice=initial_choice, lures=lures)
    markers = named(arm_events,'heroes-grip-fault') + named(phoenix_events,'heroes-grip-fault')
    if not markers:
        return proof
    fault, = markers
    black = fault in arm_events
    stream, ready = (arm_events,a) if black else (phoenix_events,p)
    actor, peer = (arm_name,phoenix_name) if black else (phoenix_name,arm_name)
    mode, tick, state = fault['fault'], fault['tick'], fault['state']
    assert (fault['actor'],fault['peer']) == (actor,peer) and not fault['dispatched']
    assert fault['lifeId'] == ready['lifeId'] and tick == state['tick'] and state['player']['hp'] > 0
    assert state['questPoints'] == 55 and dict(state['journal'])['7363'] == 'in-progress'
    stock = items(state['inventory'])
    assert stock[1583] == stock[2149] == 1 and stock[1586] == int(not black) and not stock[1588]
    assert stock == items(ready['state']['inventory']) and state['equipment'] == ready['state']['equipment']
    probe = proof['probe'] = dict(fault=fault)
    if mode == 'door':
        loc, start, landing = ((2627,[2774,3187,0],[2774,3188,0]) if black else (2622,[2781,3196,0],[2781,3197,0]))
        x,z = (2774,3187) if black else (2781,3197)
        assert (fault['id'],fault['x'],fault['z']) == (loc,x,z) and fault['success'] and tile(state) == start
        prefix = stream[:stream.index(ready)]
        label = 'heroes-black-arm' if black else 'heroes-phoenix'
        calls = [e for e in named(prefix,label+('-loc' if black else '-cross')) if e['id']==loc]
        missed, actual = calls
        arrived, = [e for e in named(prefix,label+'-crossed') if e['id']==loc]
        if black:
            assert fault['option']==1
            packet, = arm.dispatch(prefix,'interactLoc',locId=loc,x=x,z=z,optionIndex=1)
            arm.crossed(prefix,loc,*landing[:2])
        else:
            packet, = arm.dispatch(prefix,'useItemOnLoc',locId=loc,x=x,z=z,itemSlot=fault['slot'])
            retry, = [e for e in named(prefix,'heroes-phoenix-cross-retry') if e['id']==loc]
            assert retry['previous']==tick and tick+6 <= retry['tick'] <= actual['tick']
        assert all(e['success'] and tile(e['state'])==start and items(e['state']['inventory'])==stock for e in calls)
        assert all(e['lifeId']==ready['lifeId'] for e in (*calls,arrived))
        assert prefix.index(fault) < prefix.index(missed) < prefix.index(packet) < prefix.index(actual) < prefix.index(arrived)
        assert tick == missed['tick'] and tick+6 <= actual['tick'] <= packet['before']['tick'] < arrived['tick'] <= ready['tick']
        assert tile(packet['before']) == start and tile(arrived['state']) == landing and arrived['entering']
        probe.update(retry=packet['before']['tick'],landing=arrived)
        return proof

    # Grip may miss the first trip to the window. Bind a probe to its
    # immediate retry even if a later Search finally produces the lure.
    requests = arm.dispatch(stream[stream.index(ready)+1:],'interactLoc',x=2775,z=3196,optionIndex=1) if black else []
    request = requests[0] if black else arm.dispatch(stream,'spellOnNpc')[0]
    assert stream.index(ready) < stream.index(fault) and ready['tick'] <= tick and tile(state) == (CUPBOARD if black else WINDOW)
    if mode == 'choice':
        assert black and fault['text'] == initial_choice['option'] and fault['reason']=='stale_dialog'
        assert stream.index(request) < stream.index(fault)
        chosen = arm.dispatch(stream[stream.index(fault)+1:],'clickDialogOption')[0]
        assert chosen['option']==fault['text'] and stream.index(chosen) <= stream.index(initial_choice)
        gap = stream[stream.index(fault)+1:stream.index(chosen)]
        retry = single(gap,'quest-dialogue-click-retry')
        assert retry['pageId'] == fault['pageId'] and retry['reason'] == fault['reason']
        offered = single(gap,'quest-dialogue-choice')
        assert gap.index(retry) < gap.index(offered) and fault['text'] in offered['offered']
        assert not arm.dispatch(gap,'clickDialogOption') and tick < chosen['before']['tick']
        assert chosen['parameters']['optionIndex'] == fault['option']
        probe.update(retry=chosen['before']['tick'],choice=chosen['option'])
        return proof
    assert stream.index(fault) < stream.index(request) and tick < request['before']['tick']
    gap = stream[stream.index(fault)+1:stream.index(request)]
    assert not any(e.get('kind') == 'action' and e['outcome']=='dispatched' for e in gap)
    if black:
        assert fault['id'] == request['parameters']['locId'] in (2635,2636) and (fault['x'],fault['z']) == (2775,3196)
    else:
        assert fault['id'] == request['target']['id'] == 792 and fault['index'] == lure['index']
        window(fault)
    probe.update(retry=request['before']['tick'])
    if mode in ('target','stale'):
        fresh = single(gap,'heroes-grip-refresh')
        assert all(fresh[k] == fault[k] for k in ('actor','peer','fault','lifeId','id','dispatched'))
        assert tick < fresh['tick'] == fresh['state']['tick'] <= request['before']['tick']
        assert tile(fresh['state']) == tile(state) and items(fresh['state']['inventory']) == stock
        if black:
            assert all(fresh[k] == fault[k] for k in ('x','z','radius')) and fresh['radius'] == 6
        else:
            window(fresh)
            assert fresh['index'] == fault['index']
            sight = named(gap[gap.index(fresh):],'heroes-grip-watch')[0]
            assert sight['index']==fresh['index'] and sight['inSight'] and sight['attack']
            if mode == 'target':
                assert not named(stream[:stream.index(fresh)],'heroes-grip-watch')[-1]['inSight']
        if mode == 'stale':
            entry = single(stream,'heroes-stale-probe')
            assert entry['ageMs'] >= 2000 and fault['ageMs'] >= 2000
            assert entry['tick'] < single(stream,'heroes-preflight-result')['tick'] <= tick
            probe.update(entry=entry)
        probe.update(refresh=fresh)
        return proof
    assert mode in ('zero','rejected') and fault['success'] == (mode=='zero')
    missed = single(gap,'heroes-black-arm-loc' if black else 'heroes-grip-cast')
    assert missed['success']==fault['success'] and missed['lifeId']==fault['lifeId']
    assert items(missed['state']['inventory'])==stock and tile(missed['state'])==tile(state)
    if black:
        assert missed['tick']==tick and all(missed[k]==fault[k] for k in ('id','x','z'))
        assert missed['optionIndex']==fault['option']==1 and tick+12 <= request['before']['tick']
    else:
        assert missed['previous']==tick and tick+6 <= missed['tick'] <= request['before']['tick']
        assert missed['npc']==792 and missed['index']==fault['index'] and fault['component']==1152
        assert missed['before']==missed['after'] and missed['before']['air']==stock[556] and missed['before']['mind']==stock[558]
    probe.update(missed=missed)
    return proof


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
    missed = proof.get('probe',{}).get('missed')
    if missed and missed['name']=='heroes-grip-cast':
        # The pre-dispatch suppression was verified separately, including
        # zero spend. Every real cast still requires exactly one packet.
        assert casts[0] is missed
        casts = casts[1:]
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
    f = case['fixture']
    delayed = heroes_partner.run_pair(game, case['steps'][-1], f['peerStep'], delay='C01' in case['scenarios'])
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
    faults = {}
    if f.get('fault'):
        probe = encounter['probe']
        assert probe['fault']['fault'] == f['fault']
        assert probe['fault']['actor'] == (bird if f['actor']=='grip' else black)
        faults.update({code:probe for code in case['scenarios']})
    else:
        assert 'probe' not in encounter
    if 'C01' in case['scenarios']:
        signal = 'cupboard-ready' if lure_only else 'phoenix-ready'
        partner = bird if lure_only else black
        position = CUPBOARD if lure_only else WINDOW
        verified, = [e for e in named(main,'heroes-partner-verified') if e['signal']==signal]
        wait = named(main,'heroes-partner-wait')[0]
        assert wait['partner'] == verified['partner'] == partner and wait['signal']==delayed['signal']==signal
        assert wait['tick'] == delayed['wait'] and wait['tick']+4 <= delayed['released'] <= verified['local']['tick']
        assert wait['lifeId'] == initial['player']['lifeId'] == verified['local']['lifeId']
        assert [wait[k] for k in ('x','z','level')] == delayed['position'] == position
        assert delayed['itemId']==1588 and not wait['ring'] and wait['key']==int(not lure_only)
        assert main.index(wait) < main.index(verified)
        assert not any(e.get('kind')=='action' and e['outcome']=='dispatched'
                       for e in main[main.index(wait):main.index(verified)])
        faults['C01'] = dict(delayed, partner=partner, confirmed=verified)
    if 'I01' in case['scenarios']:
        start, finish = (len(s['inventory']) for s in (a0,a1))
        assert start == 28-f['free'] and finish == start+int(not lure_only)
        assert items(a0['inventory'])[1511] == items(a1['inventory'])[1511] > 0
        assert items(a1['inventory'])[1588] == int(not lure_only)
        if f.get('full'):
            assert len(p0['inventory']) == 28 and items(p0['inventory'])[1511] == items(p1['inventory'])[1511] > 0
        assert not any(arm.dispatch(stream,name) for stream in (a,p) for name in ('bankDeposit','bankWithdraw','dropItem'))
        faults['I01'] = dict(blackBefore=start, blackAfter=finish, phoenixBefore=len(p0['inventory']),
                             phoenixAfter=len(p1['inventory']), retained=sorted(items(a1['inventory']).items()))
    assert set(faults) == set(case['scenarios'])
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
    return dict(outcome='pass', faults=faults,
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
