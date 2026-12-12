"""Verify two adjacent checkpoints including one real, two-account item exchange."""
from collections import Counter

import black_arm_solo as arm
from gang_cases import PEER
import heroes_partner as partner
from ice_bench import records
from ice_death import items
from ice_dialog import single, verify_journal
from ice_lair import named
from local_game import digest
from rockslide import tile
from suite import write
from transfer_cases import STEPS, seed, trade_step
from world import saved_stage


def create_game(case, *args):
    return partner.create_game(case, *args, peer_config=seed(case, peer=True))


def paths(case):
    steps, f = case['steps'], case['fixture']
    if steps[0] == 'grip':
        peer = ['keyring', 'treasure', 'chest', 'share-candle']
    elif steps[-1] == 'cupboard':
        peer = ['side-key', 'side-room', 'grip']
    else:
        peer = [PEER[trade_step(steps)]]

    def entry(route, start):
        # J5 at the window first confirms the partner has advanced to the
        # candle meeting. It is never credited as a fresh defeat.
        if route[0] == 'receive-candle' and start == [2780,3198,0]:
            return ['grip', *route]
        return route

    return entry(steps, f['start']), entry(peer, f['peerStart'])


def frame(s):
    point = arm.tile(s) if 'worldX' in s['player'] else tile(s)
    return point, items(s['inventory']), items(s['equipment'])


def transfer(span, account, other, step, life):
    stage, _, item, before, after, _, destination = partner.STEPS[step]
    begin, ready = span[0], span[-1]
    start, end = begin['state'], ready['state']
    assert begin['partner'] == other and begin['itemId'] == item
    assert ready['lifeId'] == life and tile(end) == destination
    expected = items(start['inventory'])
    assert expected[item] == before
    expected[item] = after
    assert items(end['inventory']) == expected and items(start['equipment']) == items(end['equipment'])
    assert items(single(span, 'heroes-trade-balance')['state']['inventory']) == expected
    assert len(arm.dispatch(span, 'clickComponent', componentId=7363)) >= 2
    for page in named(span, 'heroes-gang-journal'):
        assert page['lifeId'] == life and page['stage'] == stage
    proof = partner.verify_trade_events(account, other, step, dict(lifeId=life, tick=start['tick'], position=tile(start)),
        dict(lifeId=life, tick=end['tick'], fare=expected[995]), span)
    return dict(proof, start=tile(start), observed=end)


def grip(step, span, stage, proof, other):
    before, ready = span[0]['state'], span[-1]
    after = ready['state']
    expected = items(before['inventory'])
    assert tile(after) == [2780,3198,0] and expected[1586] == 1 and not expected[1577]
    if ready['name'] == 'heroes-cupboard-observed':
        assert step == 'grip' and stage == ready['stage'] == 4 and ready['npcId'] == 792
        assert ready['next'] == 'grip' and not arm.dispatch(span, 'spellOnNpc')
    else:
        assert ready['partner'] == other and ready['stage'] == 5 and ready['next'] == 'receive-candle'
        if stage == 5:
            resumed = single(span, 'heroes-resume-candle-meeting')
            assert resumed['partner'] == other and resumed['peer'] == 'share-candle'
            assert not named(span, 'heroes-grip-defeat') and not arm.dispatch(span, 'spellOnNpc')
            proof['resume'] = resumed
        else:
            assert stage == 4
            defeat = single(span, 'heroes-grip-defeat')
            assert defeat['spent'] > 0 and defeat['lifeId'] == proof['lifeId']
            for rune in (556,558):
                expected[rune] -= defeat['spent']
            proof['defeat'] = defeat
    assert items(after['inventory']) == expected
    return proof


def transition(step, stage, span, life, account, other):
    begin, ready = span[0]['state'], span[-1]
    end = ready['state']
    assert ready['lifeId'] == life and ready['kind'] == 'milestone'
    assert begin['tick'] < ready['tick'] == end['tick']
    assert items(begin['equipment']) == items(end['equipment'])
    pages = named(span, 'heroes-gang-journal')
    assert pages and pages[0]['stage'] == stage
    assert all(e['lifeId'] == life and begin['tick'] <= e['tick'] <= end['tick'] for e in pages)
    if step in PEER:
        assert partner.STEPS[step][0] == stage
        return transfer(span, account, other, step, life)
    assert pages[-1]['stage'] == ready['stage']
    proof = dict(tick=ready['tick'], lifeId=life, stage=ready['stage'], next=ready['next'],
                 start=tile(begin), observed=end)
    if step in ('charlie','side-room'):
        from heroes_phoenix_pairs import verify_phoenix
        return verify_phoenix(step, span, ready, proof, begin, end, other)
    if step.endswith('-return'):
        from heroes_phoenix_pairs import verify_sailing
        return verify_sailing(step, step.removesuffix('-return'), span, ready, proof, begin, end)
    if step == 'grip':
        return grip(step, span, stage, proof, other)
    assert ready['partner'] == other
    if step == 'cupboard':
        assert stage == ready['stage'] == 11 and ready['next'] == 'keyring'
        assert tile(end) == [2775,3197,0] and items(begin['inventory']) == items(end['inventory'])
        assert ready['lure'] == single(span, 'heroes-grip-lured') or ready['lure'] == {
            k:v for k,v in single(span, 'heroes-grip-lured').items() if k not in ('name','kind')}
        arm.crossed(span, 2627, 2774, 3188)
        return proof
    if step == 'keyring':
        assert ready['stage'] == 11 and ready['source'] == 'drop' and ready['next'] == 'treasure'
        assert not items(begin['inventory'])[1588]
        assert items(end['inventory']) == items(begin['inventory']) + Counter({1588:1})
        proof['pickup'] = single(span, 'heroes-keyring-received')
        return proof
    from heroes_arm_pairs import transition as black_arm_transition
    return black_arm_transition(step, span, ready)


def route(route_steps, account, other, cfg, initial, live, events, *, observer=False):
    arm.start(cfg, initial)
    arm.account(live)
    assert initial['player']['name'].casefold() == live['player']['name'].casefold() == account != other
    assert initial['questJournal'] == live['questJournal'] and arm.worn(initial) == arm.worn(live)
    life = initial['player']['lifeId']
    assert live['player']['lifeId'] == life
    verify_journal(events, 1, initial)
    for name in ('heroes-exit', 'heroes-death', 'heroes-respawn', 'heroes-trade-decline'):
        assert not named(events, name)
    decisions = named(events, 'heroes-gang-route')
    assert [e['step'] for e in decisions] == route_steps
    cursor, previous, stage = -1, initial, cfg['varps'][188]
    proofs = {}
    for step, decision in zip(route_steps, decisions, strict=True):
        observe = observer and step == 'grip'
        first = decision if observe else single(events, 'heroes-' + step)
        label = 'heroes-cupboard-observed' if observe else (
            'heroes-gang-travel-ready' if step.endswith('-return') else 'heroes-' + step + '-ready')
        ready = single(events, label)
        assert cursor < events.index(decision) <= events.index(first) < events.index(ready)
        assert decision['lifeId'] == life
        cursor = events.index(ready)
        span = events[events.index(first):cursor+1]
        assert frame(decision['state']) == frame(first['state']) == frame(previous)
        assert previous['tick'] <= first['state']['tick'] < ready['tick'] <= live['tick']
        for state in (first['state'],ready['state']):
            assert state['player']['hp'] > 0 and not state['dialog'] and state['modal'] == -1
            assert state['questPoints'] == 55 and dict(state['journal'])['7363'] == 'in-progress'
        if step in ('misc-key','chest','treasure','cupboard','keyring'):
            arm.timeline(events, step, initial, live, stage)
        if proofs:
            assert last['next'] == step
        last = proofs[step] = transition(step, stage, span, life, account, other)
        previous, stage = ready['state'], last['stage']
    assert frame(live) == frame(previous)
    return proofs


def verify(case, account, other, initial, live, events, peer_initial, peer_live, peer_events, delay=None):
    primary_path, peer_path = paths(case)
    main = route(primary_path, account, other, seed(case), initial, live, events)
    peer = route(peer_path, other, account, seed(case,peer=True), peer_initial, peer_live, peer_events,
                 observer=case['steps'][-1] == 'cupboard')
    if case['steps'][0] == 'grip':
        from heroes_grip import verify_fight
        main['grip']['joint'] = verify_fight(peer_events,events,other,account)
    if case['steps'][-1] == 'cupboard':
        from heroes_grip import verify_lure
        main['cupboard']['joint'] = verify_lure(events,peer_events,account,other)
    step = trade_step(case['steps'])
    mine, theirs = main[step], peer[PEER[step]]
    assert mine['itemId'] == theirs['itemId']
    assert mine['before'] + theirs['before'] == mine['after'] + theirs['after']
    checks = {'both-balances':dict(primary=mine, partner=theirs)}
    handoffs, faults = [], {}
    for index, name in enumerate(case['steps'],1):
        evidence = main[name]
        checks['handoff-' + str(index)] = evidence
        handoffs.append(dict(step=name, tick=evidence['tick'], evidence=evidence))
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(start=arm.tile(initial), peerStart=arm.tile(peer_initial),
                             stage=case['fixture']['stage'], tick=handoffs[0]['tick'])
    if 'I02' in case['scenarios']:
        target = case['supplyTarget']
        source = target['source']
        if source == 'partner':
            assert delay and delay['itemId'] == mine['itemId'] == 1586 and delay['signal'] == 'side-key'
            assert delay['wait'] >= handoffs[0]['tick'] and delay['wait']+4 <= delay['released'] <= mine['request']
            assert mine['before'] == 0 and mine['after'] == theirs['before'] == 1 and theirs['after'] == 0
            supply = dict(delay, id=1586, count=1, source=source, tick=mine['balanced'])
        else:
            fare = handoffs[-1]['evidence']['fare']
            assert source == 'inventory' and not items(seed(case)['bank'])[995]
            assert mine['fare'] == fare['before'] == 30 and not items(live['inventory'])[995]
            supply = dict(id=995, count=30, tick=fare['tick'], source=source)
        checks['source-'+source] = faults['I02'] = supply
        checks['required-items'] = dict(id=supply['id'], count=supply['count'])
    assert set(faults) == set(case['scenarios'])
    return dict(outcome='pass', checks=checks, handoffs=handoffs, faults=faults, partnerRoute=peer)


def exercise(game, case, initial):
    arm.start(seed(case), initial)
    arm.start(game.peer_config, game.peer_initial)
    delay = partner.run_pair(game, case['steps'][-1], case['fixture']['peerStep'],
                             delay=case.get('supplyTarget', {}).get('source') == 'partner')
    result = verify(case, game.account, game.peer.account, initial, game.state(), records(game.directory/'task.log'),
                    game.peer_initial, game.peer_live, records(game.peer.directory/'task.log'), delay)
    result.update(partnerRun=dict(account=game.peer.account, exit=game.peer_exit, sdkCalls=game.peer_calls,
                                 initialSaveSha256=digest(game.peer.directory/'initial.sav')))
    write(game.peer.directory/'transfer.json', result['checks']['both-balances'])
    return result


def reload(game, case, live, reloaded):
    def saved(client, stage, before, after):
        path = client.directory/'checkpoint.sav'
        assert saved_stage(path) == stage and before['questJournal'] == after['questJournal']
        proof = arm.account(after)
        assert proof == arm.account(before) and proof['name'].casefold() == client.account
        return dict(proof, stage=stage, checkpointSaveSha256=digest(path))
    step = trade_step(case['steps'])
    main = saved(game,partner.STEPS[step][0],live,reloaded)
    peer = saved(game.peer,partner.STEPS[PEER[step]][0],game.peer_live,game.peer_reloaded)
    return {'saved-checkpoint':dict(primary=main,partner=peer)}
