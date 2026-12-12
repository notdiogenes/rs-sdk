"""J1 Ice Queen approach. Reconcile every ladder packet with its actual landing."""
from pathlib import Path
import ice_bench as ice
import ice_death
import rockslide
from heroes_seeds import make_seed
from ice_dialog import single
from world import saved_stage

HERE = Path(__file__).resolve().parent
STEPS = (['ice-lair'], ['rockslide', 'ice-lair'])
EAST, WEST = rockslide.EAST, rockslide.WEST
CAVERN = [2866, 9954, 0]
MELEE = 14
FALADOR = {555: 1, 556: 3, 563: 1}


def ladder(x, z, loc, next_step):
    down = loc == 1759
    return dict(x=x, z=z, id=loc, option='climb-down' if down else 'climb-up',
                landing=dict(x=x+1, z=z+(6400 if down else -6400)), next=next_step)


# ladders.rs2 offsets the player's tile. Require an east-face approach to every loc.
OUT = [ladder(2848, 3513, 1759, 1), ladder(2824, 9907, 1755, 2), ladder(2827, 3510, 1759, 3),
       ladder(2857, 9917, 1755, 4), ladder(2859, 3519, 1759, 5)]
BACK = [ladder(d['x'], d['landing']['z'], 1755 if d['id'] == 1759 else 1759, i) for i, d in enumerate(OUT)]
BRANCH = [ladder(2845, 9916, 1755, 0), ladder(2848, 9919, 1755, 0), ladder(2823, 9913, 1755, 2)]


def stand(d):
    return [d['x']+1, d['z'], 0]


def landing(d):
    return [d['landing']['x'], d['landing']['z'], 0]


def route(f):
    start = f['start']
    if start in (WEST, EAST) or f.get('source') == 'teleport-bank':
        return OUT
    for branch in BRANCH:
        if start == stand(branch):
            return [branch] + OUT[branch['next']:]
    index = [landing(d) for d in OUT].index(start) + 1
    return BACK[:index][::-1] + OUT if f.get('slots') == 0 else OUT[index:]


def seed(case):
    assert case['steps'] in STEPS
    f = case['fixture']
    if case['steps'][0] == 'rockslide':
        assert f['start'] == WEST
    if f['group'] == 'death':
        data = ice_death.ice_seed(case)
    else:
        assert f['group'] == 'lair'
        data = make_seed(case['values']['gang'])
        data['varps'][188] = 1
        source, fault = f.get('source'), f.get('fault')
        if fault == 'low':
            data['skills']['Mining'] = 49
        if fault == 'prayer':
            data['skills']['Prayer'] = 42
        pack = ice.rows([379]*8 + [2149, 1584])
        if source == 'worn':
            data['equipment'] = [dict(id=f['pick'], slot=3, count=1)]
        elif source in ('bank', 'teleport-bank'):
            data['bank'] = ice.rows([f['pick']])
            if source == 'teleport-bank':
                pack += [dict(id=i, count=n) for i, n in FALADOR.items()]
        elif f['pick'] is not None:
            pack += ice.rows([f['pick']])
        if 'slots' in f:
            pack += ice.rows([2149 if fault == 'protected' else 1925] * (28-len(pack)-f['slots']))
        data['inventory'] = pack
    data['position'] = dict(zip(('x', 'z', 'level'), f['start']))
    return data


def start(case, initial):
    data = seed(case)
    before = ice.inspect(initial, 1)
    assert before['tile'] == case['fixture']['start'] and before['questPoints'] == 55
    assert before['prayer'] == initial['prayers']['prayerLevel'] == data['skills']['Prayer']
    assert before['mining'] == data['skills']['Mining'] and before['meals'] == 8
    assert before['worn'] == sorted((i['slot'], i['id']) for i in data['equipment'])
    assert ice.inventory(initial['inventory']) == ice.inventory(data['inventory'])
    return before


def named(events, name):
    return [e for e in events if e['name'] == name]


def clicks(events, ids):
    return [e for e in events if e['kind'] == 'action' and e['name'] == 'interactLoc'
            and e['parameters']['locId'] in ids and 2816 <= e['parameters']['x'] <= 2864
            and (3456 <= e['parameters']['z'] < 3520 or 9856 <= e['parameters']['z'] < 9984)]


def verify_journal(events, count, initial):
    # Journal contents can be identical across lives. Walk through the stream in order.
    active, read, receipts = None, False, []
    for e in events:
        if e['name'] == 'heroes-preflight-result':
            assert active is None and e['step'] == 'resume' and e['journal'] == 'in-progress'
            assert e['tick'] >= initial['tick'] and e['questPoints'] == 55
            active, read = e, False
        elif e['name'] == 'quest-journal-read':
            assert e['component'] == 7363 and e['status'] == 'in-progress' and e['outcome'] == 'complete'
            read = True
        elif e['name'] == 'heroes-accepted':
            assert active and read and e['tick'] >= active['tick'] and e['journal'] == 'in-progress'
            receipts.append(e)
            active = None
    assert active is None and len(receipts) == count
    return receipts


def verify_ladders(f, events, live, ready, faults):
    expected = route(f)
    packets = clicks(events, (1759, 1755))
    sends = named(events, 'heroes-ice-lair-ladder')
    ends = named(events, 'heroes-ice-lair-landing')
    fault = f.get('fault')
    if fault in ('zero', 'rejected'):
        missed = sends.pop(0)
        retry = single(events, 'heroes-ice-lair-retry')
        probe = single(events, 'heroes-lair-fault')
        assert missed['ladder'] == retry['ladder'] == OUT[0] and not probe['dispatched']
        assert rockslide.tile(missed['state']) == rockslide.tile(probe['state']) == stand(OUT[0])
        assert missed['success'] == probe['success'] == (fault == 'zero')
        assert missed['tick'] == probe['tick'] == retry['previous'] <= retry['tick']-6
        assert retry['tick'] == sends[0]['tick'] and retry['lifeId'] == ready['lifeId']
        faults['A01'] = dict(success=missed['success'], missed=missed['tick'], retry=retry['tick'], tile=stand(OUT[0]))
        if fault == 'zero':
            faults['N02'] = dict(faults['A01'], landed=landing(OUT[0]))
    if fault == 'restart':
        # The third dispatch reached the engine. SIGTERM preceded both of the
        # helper's own observations. Independent live and resumed checks cover it.
        cut = single(events, 'heroes-lair-fault')
        assert cut['dispatched'] and cut['signal'] == 'SIGTERM' and cut['fault'] == 'restart'
        assert cut['id'] == 1759 and [cut['x'], cut['z'], cut['option']] == [2827, 3510, 1]
        sends.insert(2, cut)
        ends.insert(2, cut['after'])
    assert len(packets) == len(sends) == len(ends) == len(expected), 'Missing or duplicate ladder operation'
    proof = []
    pos = {id(e): i for i, e in enumerate(events)}
    for i, (d, packet, send, end) in enumerate(zip(expected, packets, sends, ends)):
        assert packet['outcome'] == 'dispatched'
        assert packet['parameters'] == dict(x=d['x'], z=d['z'], locId=d['id'], optionIndex=1)
        assert rockslide.tile(packet['before']) == rockslide.tile(send['state']) == stand(d)
        assert packet['before']['tick'] == send['tick'] == send['state']['tick'] < end['tick'] <= ready['tick']
        assert send['lifeId'] == end['lifeId'] == ready['lifeId']
        assert rockslide.tile(end['state']) == landing(d) and end['state']['tick'] == end['tick']
        assert i == 0 or proof[-1]['arrived'] <= send['tick']
        if d in BACK:
            for e, tile in ((send, stand(d)), (end, landing(d))):
                assert e['state']['questPoints'] == 55 and dict(e['state']['journal'])['7363'] == 'in-progress'
                assert rockslide.tile(e['state']) == tile and ice_death.items(e['state']['inventory'])[1925] == 17
        else:
            rockslide.verify_frame(send['state'], stand(d), live)
            rockslide.verify_frame(end['state'], landing(d), live)
        if not (fault == 'restart' and i == 2):
            assert send['ladder'] == end['ladder'] == d and send['optionIndex'] == 1 and send['success']
            assert send['stand'] == dict(x=d['x']+1, z=d['z'])
            assert send['returning'] == end['returning'] == (d in BACK)
            assert pos[id(packet)] < pos[id(send)] < pos[id(end)] < pos[id(ready)]
            if i+1 < len(packets):
                assert pos[id(end)] < pos[id(packets[i+1])]
        if d == OUT[-1]:
            toggles = named(events[:pos[id(packet)]], 'heroes-ice-lair-protection')
            assert toggles and toggles[-1]['protect'] and toggles[-1]['protected'] and toggles[-1]['prayer'] > 0
        proof.append(dict(**packet['parameters'], returning=d in BACK, stand=stand(d), landing=landing(d),
                          dispatched=send['tick'], arrived=end['tick']))
    return proof


def verify_slide(f, events, live, ready):
    """A resumed tunnel must not trigger an unnecessary second crossing."""
    returning = f.get('slots') == 0 and f['start'] != WEST
    forwards = f.get('deaths', 0) + int(returning or f['start'] == WEST or f.get('source') == 'teleport-bank')
    packets = clicks(events, (2634,))
    assert len(packets) == forwards + int(returning)
    assert all(p['outcome'] == 'dispatched' and p['parameters'] == rockslide.MINE for p in packets)
    if returning:
        back = packets.pop(0)
        release = single(events, 'heroes-rockslide-return')
        west = single(events, 'heroes-rockslide-west')
        result = single(events, 'heroes-ice-lair-returned')
        assert rockslide.tile(back['before']) == [2840, 3517, 0]
        assert rockslide.tile(west['state']) == rockslide.tile(result['state']) == [2837, 3518, 0]
        assert back['before']['tick'] == release['tick'] < west['state']['tick'] <= result['tick']
        assert release['success'] and release['pickaxe'] == west['pickaxe'] == ready['pickaxe']
        assert west['lifeId'] == result['lifeId'] == ready['lifeId'] and result['outcome'] == 'west'
    kits = named(events, 'heroes-ice-kit-ready')
    sends = named(events, 'heroes-rockslide-mine')
    slides = named(events, 'heroes-rockslide-ready')
    assert len(slides) == len(sends) == len(kits) == forwards
    for kit, packet, send, slide in zip(kits, packets, sends, slides):
        assert kit['next'] == 'rockslide' and slide['next'] == 'ice-lair' and slide['source'] == 'mine'
        assert kit['lifeId'] == send['lifeId'] == slide['lifeId']
        assert rockslide.tile(kit['state']) == rockslide.tile(packet['before']) == rockslide.tile(send['state']) == WEST
        assert kit['tick'] <= packet['before']['tick'] == send['tick'] < slide['tick'] < ready['tick']
        assert send['success'] and rockslide.tile(slide['state']) == EAST
        assert kit['pickaxe'] == send['pickaxe'] == slide['pickaxe'] and slide['meals'] >= 8
        assert slide['prayer'] >= 43 and slide['freeSlots'] >= 1
        assert ice_death.pack(kit['state']) == ice_death.pack(slide['state'])
    if not forwards:
        return None
    final = slides[-1]
    assert final['lifeId'] == ready['lifeId'] and final['pickaxe'] == ready['pickaxe']
    rockslide.verify_frame(final['state'], EAST, live)
    return dict(next=final['next'], lifeId=final['lifeId'], tick=final['tick'], position=final['position'],
                pickaxe=final['pickaxe'], meals=final['meals'], prayer=final['prayer'], mineTick=sends[-1]['tick'])


def verify_source(case, initial, events, ready, setup):
    f = case['fixture']
    source = f['source']
    assert ready['pickaxe'] == f['pick'] == 1275
    pack, worn = ice.inventory(initial['inventory']), ice.inventory(initial['equipment'])
    assert (pack[1275], worn[1275]) == (int(source in ('pack', 'ground')), int(source == 'worn'))
    result = dict(source=source, itemId=1275, tick=initial['tick'])
    if source in ('pack', 'worn'):
        assert not named(events, 'bankWithdraw') and not named(events, 'pickupItem')
        result.update(carried=pack[1275], worn=worn[1275])
    elif source == 'ground':
        assert setup['drop'] == dict(id=1275, x=EAST[0], z=EAST[1], reachable=True)
        taken = single(events, 'pickupItem')
        found = single(events, 'heroes-ice-lair-ground')
        assert found['received'] == found['id'] == taken['parameters']['itemId'] == 1275
        assert [taken['parameters'][k] for k in ('x', 'z')] == EAST[:2] and taken['outcome'] == 'dispatched'
        assert setup['after']['tick'] <= taken['before']['tick'] < ready['tick']
        assert not named(events, 'bankWithdraw')
        result.update(tick=taken['before']['tick'], drop=setup['drop'], droppedAt=setup['after']['tick'])
    else:
        assert source in ('bank', 'teleport-bank')
        gain, = [e for e in named(events, 'requirement-source-outcome') if e.get('goal') == 'pickaxe']
        assert gain['source'] == 'bank' and gain['itemId'] == 1275
        assert gain['before'] == gain['remaining'] == 0 and gain['after'] == gain['acquired'] == 1
        withdrawal = single(events, 'bankWithdraw')
        assert withdrawal['outcome'] == 'dispatched' and withdrawal['parameters']['amount'] == 1
        result.update(tick=gain['resultState']['tick'], withdrawn=1, withdrawal=withdrawal['parameters'])
        assert withdrawal['before']['tick'] <= result['tick'] <= ready['tick']
        if source == 'teleport-bank':
            scan = single(events, 'heroes-lair-ground-scan')
            cast = single(events, 'heroes-lair-teleport')
            escape = single(events, 'heroes-ice-lair-escape')
            packet, = [e for e in named(events, 'clickComponent') if e['parameters']['componentId'] == 1170]
            assert not scan['reachable'] and packet['outcome'] == 'dispatched' and cast['id'] == 1170
            pre, post = cast['before'], cast['after']
            assert scan['tick'] <= pre['tick'] == packet['before']['tick'] < post['tick'] <= escape['state']['tick']
            assert pre['lifeId'] == post['lifeId'] == ready['lifeId'] and escape['state']['tick'] <= result['tick']
            assert ice_death.pack(pre['state']) - ice_death.pack(post['state']) == FALADOR
            x, z, plane = rockslide.tile(post['state'])
            assert plane == 0 and max(abs(x - 2965), abs(z - 3378)) <= 2
            assert rockslide.tile(escape['state']) == WEST and escape['success']
            result.update(teleport=dict(component=1170, runes=FALADOR, cast=pre['tick'], landing=[x, z, plane],
                                        arrived=post['tick'], west=escape['state']['tick']))
    return result


def movement_faults(case, events, route_proof, ready, faults):
    f = case['fixture']
    mode = f.get('fault')
    if mode in ('hidden', 'stale', 'late', 'movement', 'zero', 'rejected'):
        fault = single(events, 'heroes-lair-fault')
        assert fault['fault'] == mode and fault['lifeId'] == ready['lifeId']
        first = route_proof[0]
        if mode == 'movement':
            walk = named(events, 'heroes-ice-lair-walk')[0]
            # The controller records the full waypoint, including the path surface.
            # The suppressed walkTo call sees only its two destination coordinates.
            assert not fault['dispatched'] and walk['success']
            assert fault['target'] == {axis: walk['target'][axis] for axis in ('x', 'z')}
            start, end = events.index(fault), events.index(walk)
            assert start < end and not any(e['kind'] == 'action' for e in events[start:end])
            assert rockslide.tile(fault['state']) == rockslide.tile(walk['state']) == EAST
            assert fault['tick'] <= walk['state']['tick'] < first['dispatched']
            faults['N02'] = dict(fromTile=EAST, suppressed=fault['target'], recovered=first['stand'])
        elif mode in ('hidden', 'stale'):
            assert not fault['dispatched'] and rockslide.tile(fault['state']) == first['stand']
            released = single(events, 'heroes-lair-visible' if mode == 'hidden' else 'heroes-lair-fresh')
            assert fault['tick'] < released['tick'] <= first['dispatched'] and released['lifeId'] == fault['lifeId']
            span = events[events.index(fault):events.index(released)]
            assert not any(e['kind'] == 'action' for e in span)
            proof = dict(missing=fault['tick'], fresh=released['tick'], ladderTick=first['dispatched'])
            if mode == 'hidden':
                assert any(e['ladder'] == OUT[0] for e in named(span, 'heroes-ice-lair-rescan'))
                faults['T01'] = proof
            else:
                stale = single(events, 'heroes-stale-probe')
                assert stale['tick'] < single(events, 'heroes-preflight-result')['tick']
                faults['R02'] = dict(proof, entry=stale)
        elif mode == 'late':
            assert fault['dispatched'] and fault['tick'] == first['dispatched']
            assert rockslide.tile(fault['after']['state']) == rockslide.tile(fault['released']['state']) == first['landing']
            assert fault['tick'] < fault['after']['tick'] <= fault['released']['tick']-7
            assert fault['released']['tick'] <= first['arrived'] and not named(events, 'heroes-ice-lair-retry')
            faults['Q01'].update(effect=fault['after']['tick'], released=fault['released']['tick'])
    if 'N01' in case['scenarios']:
        faults['N01'] = dict(start=f['start'], route=route_proof, confirmed=CAVERN)


def verify(case, initial, live, events, code, setup=None):
    f = case['fixture']
    before = start(case, initial)
    after = ice.inspect(live, 1)
    assert after['questPoints'] == 55 and initial['questJournal'] == live['questJournal']
    assert not after['feather'] and not after['gloves']
    n = f.get('deaths', 0)
    if not n:
        assert live['player']['lifeId'] == initial['player']['lifeId']
        assert not named(events, 'heroes-death') and not named(events, 'heroes-respawn')
    accepted = verify_journal(events, 1 + n + int(f.get('fault') == 'restart'), initial)
    checks, faults, handoffs = {}, {}, []
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(journal=after['journal'], questPoints=55, start=before['tile'], end=after['tile'])
    if 'I01' in case['scenarios']:
        assert before['slots'] == 28-f['slots']
        removed = int(f['slots'] == 0 and f.get('fault') != 'protected')
        assert after['slots'] == before['slots']-removed
        deposited = named(events, 'bankDeposit')
        assert len(deposited) == removed
        if removed:
            assert deposited[0]['outcome'] == 'dispatched' and deposited[0]['item']['id'] == 1925
        faults['I01'] = dict(initial=before['slots'], final=after['slots'], bankedBuckets=removed)
    if case['outcome'] == 'block':
        assert code == 1 and not clicks(events, (1755, 1759, 2634)) and not named(events, 'heroes-ice-lair-ready')
        failure = single(events, 'heroes-exit')
        assert case['reason'] in failure['message']
        assert after['pack'] == before['pack'] and after['worn'] == before['worn']
        if f['fault'] != 'protected':
            assert after == before
        if f['fault'] == 'no-pick':
            scan = single(events, 'heroes-lair-ground-scan')
            assert not scan['reachable'] and not before['pickaxe'] and not seed(case)['bank']
            assert not named(events, 'bankWithdraw') and not named(events, 'heroes-ice-lair-escape')
            faults['I02'] = dict(held=False, reachable=scan['reachable'], scan=scan['tick'], refusal=failure['message'])
        checks['blocked'] = dict(reason=failure['message'], preserved=after)
        return dict(outcome='block', reason=case['reason'], checks=checks, faults=faults)
    assert code == 0, 'Ice lair did not finish. Inspect the controller log.'
    ready = single(events, 'heroes-ice-lair-ready')
    assert ready['lifeId'] == live['player']['lifeId'] and ready['next'] == 'ice-gloves'
    assert accepted[-1]['tick'] <= ready['tick'] == ready['state']['tick'] <= live['tick']
    assert after['tile'] == CAVERN and ready['position'] == dict(x=CAVERN[0], z=CAVERN[1], level=0)
    assert ready['pickaxe'] == after['pickaxe'] and ready['pickaxe'] in ice.PICKS
    assert ready['meals'] == after['meals'] >= 8 and ready['mining'] == after['mining'] >= 50
    assert ready['freeSlots'] == 28-after['slots'] >= 1 and live['player']['hp'] > live['player']['maxHp'] * 0.7
    assert live['prayers']['prayerLevel'] >= 43 and ready['prayer'] >= after['prayer'] > 0
    assert ready['protected'] and live['prayers']['activePrayers'][MELEE]
    assert any(e['outcome'] == 'dispatched' and e['parameters']['prayerIndex'] == MELEE
               for e in named(events, 'togglePrayer'))
    rockslide.verify_frame(ready['state'], CAVERN, live)
    if not n:
        expected = ice.inventory(initial['inventory']) + ice.inventory(seed(case)['bank'])
        if f.get('source') == 'teleport-bank':
            # This fixture funds exactly one cast. Remove the spent entries
            # entirely so Counter equality also works on Python 3.9.
            for rune, count in FALADOR.items():
                assert expected[rune] == count
                del expected[rune]
        if 'I01' in faults:
            expected[1925] -= faults['I01']['bankedBuckets']
        assert expected == ice.inventory(live['inventory']) and before['worn'] == after['worn']
    slide = verify_slide(f, events, live, ready)
    legs = verify_ladders(f, events, live, ready, faults)
    if slide:
        outbound = next(leg for leg in legs if not leg['returning'])
        assert slide['tick'] <= outbound['dispatched']
        assert all(leg['arrived'] < slide['tick'] for leg in legs if leg['returning'])
    if case['steps'][0] == 'rockslide':
        assert slide
        checks['handoff-1'] = slide
        handoffs.append(dict(step='rockslide', tick=slide['tick'], evidence=slide))
    if 'supplyTarget' in case:
        origin = verify_source(case, initial, events, ready, setup)
        checks['source-' + origin['source']] = origin
        checks['required-items'] = dict(id=1275, count=1)
        faults['I02'] = dict(origin, retained=after['pickaxe'], at=after['tile'])
    movement_faults(case, events, legs, ready, faults)
    proof = {k: v for k, v in ready.items() if k not in ('kind', 'name', 'state')}
    proof.update(observed=after, ladders=legs)
    checks['handoff-' + str(len(case['steps']))] = proof
    handoffs.append(dict(step='ice-lair', tick=ready['tick'], evidence=proof))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def exercise(game, case, initial):
    start(case, initial)
    f = case['fixture']
    mode = 'death' if f['group'] == 'death' else f.get('fault') or f.get('source')
    env = {'RS_HEROES_STOP': 'ice-lair'}
    preloads, setup = [], None
    probe = HERE / 'lair-faults.ts'
    lite = game.lite
    if mode == 'ground':
        code = game.start_script(probe, log='drop.log', env=dict(env, RS_HEROES_LAIR_FAULT='ground')).wait()
        assert code == 0 and lite.poll() is None
        setup = single(ice.records(game.directory / 'drop.log'), 'heroes-lair-drop')
        current = game.state()
        assert current['player']['lifeId'] == setup['before']['lifeId'] == setup['after']['lifeId'] == initial['player']['lifeId']
        assert initial['tick'] <= setup['before']['tick'] <= setup['after']['tick'] <= current['tick']
        assert ice.inspect(current, 1)['tile'] == EAST and not ice.inspect(current, 1)['pickaxe']
        assert ice_death.pack(initial) - ice_death.pack(current) == {1275: 1}
    if mode in ('zero', 'rejected', 'hidden', 'late', 'stale', 'restart', 'death', 'movement', 'teleport-bank', 'no-pick'):
        env['RS_HEROES_LAIR_FAULT'] = mode
        if mode == 'stale':
            preloads.append(HERE / 'stale.ts')
        if mode == 'death':
            env['RS_HEROES_LAIR_DEATHS'] = str(f['deaths'])
        preloads.append(probe)
    code = game.start_script(ice.SCRIPT, env=env, preload=preloads).wait()
    events = ice.records(game.directory / 'task.log')
    if mode == 'restart':
        assert case['steps'] == ['ice-lair'] and code == 143 and lite.poll() is None
        cut = single(events, 'heroes-lair-fault')
        assert not named(events, 'heroes-ice-lair-ready') and len(named(events, 'heroes-ice-lair-landing')) == 2
        committed = game.state()
        assert ice.inspect(committed, 1)['tile'] == landing(OUT[2]) and committed['player']['lifeId'] == cut['lifeId']
        code = game.start_script(ice.SCRIPT, log='resume.log', env={'RS_HEROES_STOP': 'ice-lair'}).wait()
        resumed = ice.records(game.directory / 'resume.log')
        entry = single(resumed, 'heroes-preflight-result')
        assert rockslide.tile(entry['state']) == landing(OUT[2]) and entry['tick'] > cut['after']['tick']
        assert not named(resumed, 'heroes-rockslide-ready') and not named(resumed, 'heroes-ice-kit-ready')
        events += resumed
    assert game.lite is lite and lite.poll() is None
    live = game.state()
    result = verify(case, initial, live, events, code, setup)
    if mode == 'restart':
        assert ice_death.pack(committed) == ice_death.pack(live)
        proof = dict(exit=143, lifeId=cut['lifeId'], committed=cut['after']['tick'], resumed=entry['tick'],
                     tile=landing(OUT[2]), repeatedLadders=0)
        result['plannedStops'] = {'1': proof}
        result['faults']['R01'] = proof
    if mode == 'death':
        deaths = named(events, 'heroes-death')
        probes = named(events, 'heroes-lair-fault')
        assert len(deaths) == len(probes) == f['deaths']
        for i, (a, b) in enumerate(zip(probes, deaths), 1):
            assert a['attempt'] == i and a['lifeId'] == b['lifeId'] and not a['dispatched']
            assert rockslide.tile(a['state']) == stand(OUT[0]) and a['tick'] <= b['state']['tick']
        result['faults'].update(ice_death.verify_ice_death(game, case, initial, events, live))
    return result


def reload(game, case, live, reloaded):
    assert saved_stage(game.directory / 'checkpoint.sav') == 1
    assert live['questJournal'] == reloaded['questJournal'], 'Quest journal changed on lair reload'
    at_exit, saved = ice.inspect(live, 1), ice.inspect(reloaded, 1)
    # Protect from Melee drains points until logout. Verify the remaining reserve
    # separately while demanding the identical saved journal, tile and kit.
    assert {k: v for k, v in at_exit.items() if k != 'prayer'} == {k: v for k, v in saved.items() if k != 'prayer'}
    if case['outcome'] == 'pass':
        assert saved['tile'] == CAVERN and at_exit['prayer'] >= saved['prayer'] > 0
        assert reloaded['player']['hp'] > reloaded['player']['maxHp'] * 0.7
    else:
        assert saved['prayer'] == at_exit['prayer']
    return {'saved-checkpoint': dict(saved, prayerAtExit=at_exit['prayer'],
                                     method='world-restart' if case['outcome'] == 'pass' else 'logout',
                                     protectedOnReload=reloaded['prayers']['activePrayers'][MELEE])}
