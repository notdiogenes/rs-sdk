"""Require a credited Ice Queen drop, its exact pickup and a safe J1 west return."""
from collections import Counter
import json
from pathlib import Path
import shutil
import time

import ice_bench as ice
import ice_death
import ice_lair as lair
import local_game
from heroes_seeds import make_seed
from ice_death import items, pack
from ice_dialog import single
from ice_lair import named
from rockslide import MINE, tile
from suite import write
from world import saved_stage

HERE = Path(__file__).resolve().parent
STEPS = (['ice-gloves'], ['ice-lair', 'ice-gloves'])
WEST = [2837, 3518, 0]


def seed(case):
    f = case['fixture']
    assert case['steps'] in STEPS and f['group'] == 'gloves'
    assert f['start'] == (lair.CAVERN if len(case['steps']) == 1 else lair.EAST)
    if f.get('deaths'):
        data = ice_death.ice_seed(case)
    else:
        data = make_seed(case['values']['gang'])
        data['varps'][188] = 1
        bag = [379, 385, 329, 333, 361, 373, 2140, 2142] if f.get('mixed') else [379]*8
        bag.extend([2149, 1584])
        if not f.get('noPick'):
            bag.append(1265)
        if 'slots' in f:
            bag.extend([2149 if f.get('protected') else 1925] * (28-len(bag)-f['slots']))
        data['inventory'] = ice.rows(bag)
    data['skills']['Prayer'] = f.get('prayer', 99)
    data['position'] = dict(zip(('x', 'z', 'level'), f['start']))
    return data


def engine_probe(game, command, env):
    f = game.case['fixture']
    assert f['group'] == 'gloves' and game.case['steps'] in STEPS
    return [command[0], '--preload', HERE / 'gloves-engine.ts', *command[1:]], dict(
        env, COMBAT_AUDIT_MESSAGES='1', HEROES_GLOVE_ACTOR=game.account, HEROES_GLOVE_DIR=str(game.directory.resolve()),
        HEROES_GLOVE_FAULT=f.get('fault', ''), HEROES_DEATH_COUNT=str(f.get('deaths', 0)),
        HEROES_DEATH_SKULL=str(int(f.get('skull', False))))


def start(case, initial):
    data = seed(case)
    check = ice.inspect(initial, 1)
    assert check['tile'] == case['fixture']['start'] and check['questPoints'] == 55
    assert not check['gloves'] and not check['feather'] and check['meals'] == 8 and check['mining'] == 50
    assert check['prayer'] == initial['prayers']['prayerLevel'] == data['skills']['Prayer']
    assert check['worn'] == sorted((i['slot'], i['id']) for i in data['equipment'])
    assert ice.inventory(initial['inventory']) == ice.inventory(data['inventory'])
    assert items(data['bank'])[1580] == items(data['bank'])[1583] == 0
    return check


def attacks(events):
    return [e for e in named(events, 'interactNpc') if e['kind'] == 'action' and
            (e.get('target') or {}).get('id') == 795 and e['parameters']['optionIndex'] == 2
            and e['outcome'] == 'dispatched']


def verify_kills(events, trace, mode, life):
    # Client ticks have a different epoch than engine ticks. Match them by the
    # credited index, tile, drop instance and order, never by equating clocks.
    native = [e for e in trace if e['event'] in ('credit', 'drop', 'pickup', 'rival')]
    expected = ['credit', 'drop', 'pickup']
    if mode == 'rival':
        expected = ['credit', 'drop', 'rival'] + expected
    if mode == 'loss':
        expected *= 2
    assert [e['event'] for e in native] == expected, 'Wrong number or owner of Queen drops'
    assert all(e['stage'] == 1 and e['qp'] == 55 and not e['stored'] and not e['worn'] for e in native)
    assert all(a['tick'] <= b['tick'] for a, b in zip(native, native[1:]))
    defeats = named(events, 'heroes-ice-queen-defeat')
    gains = named(events, 'heroes-ice-gloves-received')
    assert len(defeats) == len(gains) == 1 + int(mode == 'loss')
    assert len([e for e in named(events, 'heroes-ice-gloves-pickup') if e['after']]) == len(gains)
    assert not any((e.get('item') or {}).get('id') == 1580 for e in named(events, 'bankWithdraw'))
    proof = []
    prior = -1
    for i in range(0, len(native), 3):
        credit, drop, take = native[i:i+3]
        rival = mode == 'rival' and i == 0
        assert credit['attempt'] == drop['attempt'] == take['attempt'] == i//3+1
        assert credit['rival'] == drop['rival'] == rival and credit['npcId'] == 795
        assert drop['itemId'] == take['itemId'] == 1580 and drop['count'] == 1
        assert credit['tick'] == drop['tick'] < take['tick']
        assert credit['held'] == drop['held'] == take['before'] == 0 and take['after'] == 1
        assert take['held'] == int(not rival) and not take['active']
        assert credit['level'] == drop['level'] == take['level'] == 0
        x, z, index = credit['x'], credit['z'], credit['index']
        assert (x, z) == (drop['x'], drop['z']) == (take['x'], take['z'])
        if rival:
            continue
        n = len(proof)
        defeat, gain = defeats[n], gains[n]
        source = 'queen-again' if n else 'queen'
        assert defeat['npcId'] == 795 and defeat['level'] == 0 and defeat['damage'] > 0
        assert defeat['evidence'] in ('server_credit', 'zero_hitpoints')
        assert prior < defeat['attackTick'] <= defeat['killTick'] <= defeat['tick'] <= gain['tick']
        assert (defeat['x'], defeat['z'], defeat['index']) == (x, z, index)
        span = events[:events.index(defeat)]
        candidates = [a for a in named(span, 'heroes-ice-queen-attack') if a['success'] and
                      a['lifeId'] == life and a['npcId'] == 795 and a['index'] == index and
                      defeat['attackTick'] <= a['tick'] <= defeat['killTick']]
        sent = [a for a in attacks(span) if a['parameters']['npcIndex'] == index]
        attack = next(a for a in candidates if any(act['before']['tick'] == a['tick'] for act in sent))
        assert attack['protected'] and attack['prayer'] > 0 and attack['meals'] >= 8 and attack['pickaxe'] in ice.PICKS
        assert not pack(attack['state'])[1580] and not pack(defeat['state'])[1580]
        assert len(attack['state']['inventory']) < 28 and attack['state']['player']['hp'] > 0
        span = events[events.index(defeat)+1:events.index(gain)]
        dispatched = [e for e in named(span, 'pickupItem') if e['kind'] == 'action' and e['outcome'] == 'dispatched'
                      and e['parameters'] == dict(itemId=1580, x=x, z=z)]
        assert dispatched, 'Missing dispatched pickup for the credited Queen drop'
        dispatch = dispatched[-1]
        seen = named(span, 'heroes-ice-gloves-drop')[-1]
        picked = named(span, 'heroes-ice-gloves-pickup')[-1]
        assert span.index(seen) < span.index(dispatch) < span.index(picked)
        assert defeat['tick'] <= seen['tick'] <= dispatch['before']['tick'] < picked['tick'] <= gain['tick']
        assert not pack(seen['state'])[1580] and picked['after'] == gain['after'] == 1
        assert pack(picked['state'])[1580] == pack(gain['state'])[1580] == 1
        assert defeat['lifeId'] == life
        for row in (seen, picked, gain):
            assert (row['x'], row['z'], row['index']) == (x, z, index)
            assert row['itemId'] == 1580 and row['before'] == 0 and row['source'] == source and row['lifeId'] == life
        proof.append(dict(source=source, npcId=795, index=index, attack=attack['tick'], damage=defeat['damage'],
                          defeat=defeat['killTick'], evidence=defeat['evidence'], tile=[x, z, 0],
                          pickup=dispatch['before']['tick'], tick=gain['tick'], itemId=1580, before=0, after=1))
        prior = gain['tick']
    return dict(kills=proof, engine=native, source=proof[-1]['source'], tick=prior)


def verify_return(events, gain, ready, mode, faults):
    route = events[events.index(gain)+1:events.index(ready)]
    life = ready['lifeId']
    sends = named(route, 'heroes-ice-lair-ladder')
    landings = named(route, 'heroes-ice-lair-landing')
    packets = lair.clicks(route, (1759, 1755))
    if mode == 'ladder':
        probe = single(route, 'heroes-gloves-fault')
        miss, retry = sends.pop(0), single(route, 'heroes-ice-lair-retry')
        assert not probe['dispatched'] and miss['success'] and probe['fault'] == 'ladder'
        assert miss['ladder'] == retry['ladder'] == lair.BACK[-1]
        assert tile(probe['state']) == tile(miss['state']) == lair.stand(lair.BACK[-1])
        assert probe['tick'] == miss['tick'] == retry['previous'] <= retry['tick']-6
        assert retry['tick'] == sends[0]['tick'] and probe['lifeId'] == miss['lifeId'] == retry['lifeId'] == life
        faults['N02'] = dict(suppressed=miss['tick'], recovered=retry['tick'])
    assert len(sends) == len(landings) == len(packets) == 5, 'Expected all five return ladder crossings'
    prior, proof = gain['tick'], []
    for d, packet, send, end in zip(reversed(lair.BACK), packets, sends, landings):
        assert packet['outcome'] == 'dispatched' and packet['parameters'] == dict(x=d['x'], z=d['z'], locId=d['id'], optionIndex=1)
        assert send['ladder'] == end['ladder'] == d and send['returning'] and end['returning'] and send['success']
        assert send['lifeId'] == end['lifeId'] == life
        assert tile(send['state']) == tile(packet['before']) == lair.stand(d) and tile(end['state']) == lair.landing(d)
        assert prior <= send['tick'] == packet['before']['tick'] == send['state']['tick'] < end['tick'] == end['state']['tick']
        assert route.index(packet) < route.index(send) < route.index(end)
        for frame in (send['state'], end['state']):
            assert pack(frame)[1580] == pack(frame)[ready['pickaxe']] == 1 and frame['player']['hp'] > 0
            assert frame['questPoints'] == 55 and dict(frame['journal'])['7363'] == 'in-progress'
        proof.append(dict(stand=lair.stand(d), landing=lair.landing(d), send=send['tick'], landed=end['tick']))
        prior = end['tick']
    packet, = lair.clicks(route, (2634,))
    mine = single(route, 'heroes-rockslide-return')
    west, returned = single(route, 'heroes-rockslide-west'), single(route, 'heroes-ice-lair-returned')
    assert packet['parameters'] == MINE and packet['outcome'] == 'dispatched' and mine['success']
    assert tile(packet['before']) == [2840, 3517, 0] and mine['pickaxe'] == west['pickaxe'] == ready['pickaxe']
    assert tile(west['state']) == tile(returned['state']) == tile(ready['state']) == WEST
    assert mine['lifeId'] == west['lifeId'] == returned['lifeId'] == life and returned['outcome'] == 'west'
    assert prior <= mine['tick'] == packet['before']['tick'] < west['state']['tick'] <= returned['tick'] <= ready['tick']
    assert pack(west['state'])[1580] == pack(returned['state'])[1580] == 1
    # verify_journal checks the timeout, combat, life and re-dispatch for
    # every retry. Only the one successful read after crossing can count.
    west_span = route[route.index(returned)+1:]
    reads = named(west_span, 'quest-journal-read')
    assert reads and all(r['outcome'] == 'failed' for r in reads[:-1])
    if len(reads) > 1:
        clicks = [e for e in named(west_span, 'clickComponent') if e['parameters']['componentId'] == 7363]
        assert len(clicks) == len(reads) and all(returned['tick'] <= e['before']['tick'] <= ready['tick'] for e in clicks)
    journal = reads[-1]
    assert journal['component'] == 7363 and journal['status'] == 'in-progress' and journal['outcome'] == 'complete'
    if mode == 'ladder':
        faults['N01'] = dict(legs=proof, west=returned['tick'])
    return dict(legs=proof, mine=mine['tick'], west=returned['tick'])


def verify_deaths(case, initial, events, trace, life):
    f = case['fixture']
    n, banked = f['deaths'], f['banked']
    rows = [r for r in trace if r['event'] in ('death', 'zero-hp', 'respawn', 'return')]
    assert [r['event'] for r in rows] == ['death', 'zero-hp', 'respawn'] * n + ['return']
    died, revived = named(events, 'heroes-death'), named(events, 'heroes-respawn')
    probes = named(events, 'heroes-gloves-fault')
    assert len(died) == len(revived) == len(probes) == n
    bank = items(seed(case)['bank'])
    previous, proof = initial['player']['lifeId'], []
    for i, (old, new, probe) in enumerate(zip(died, revived, probes)):
        hit, zero, spawn, back = rows[i*3:i*3+4]
        assert hit['life'] == zero['life'] == spawn['life'] == i+1
        assert hit['tick'] == zero['tick'] < spawn['tick'] < back['tick']
        assert hit['hp'] > 0 and zero['hp'] == 0 and spawn['hp'] > 0 and back['hp'] > 0
        assert all(row['stage'] == 1 and row['qp'] == 55 and row['level'] == 0 for row in (hit, zero, spawn, back))
        assert max(abs(hit['x']-2866), abs(hit['z']-9954)) <= 15 and hit['prayer'] > 0
        assert abs(spawn['x']-3221) <= 2 and abs(spawn['z']-3218) <= 2
        assert hit['skulled'] == zero['skulled'] == f['skull'] and not spawn['skulled']
        assert pack(hit) == pack(zero) == Counter({1275: 1, 379: 8})
        kept = Counter() if f['skull'] else Counter({1275: 1, 379: 2})
        assert pack(spawn) == kept and not spawn['equipment'] and pack(new['state']) == kept
        assert bank == items(hit['bank']) == items(zero['bank']) == items(spawn['bank'])
        lost = pack(hit) - kept
        if banked:
            assert items(back['bank']) + lost == bank and pack(back) == pack(hit)
            bank = items(back['bank'])
        else:
            assert not bank
        assert not probe['dispatched'] and probe['fault'] == 'death' and probe['attempt'] == i+1
        assert probe['lifeId'] == old['lifeId'] == previous == new['previousLife'] != new['lifeId']
        previous = new['lifeId']
        a, b = old['state'], new['state']
        assert probe['tick'] <= a['tick'] < b['tick'] and not a['player']['hp'] and b['player']['hp'] > 0
        assert tile(b) == [spawn['x'], spawn['z'], 0]
        assert not any(e['kind'] == 'action' and e['outcome'] == 'dispatched' and
                       a['tick'] <= e['before']['tick'] < b['tick'] for e in events)
        stop = probes[i+1] if i+1 < n else named(events, 'heroes-ice-queen-attack')[0]
        span = events[events.index(new)+1:events.index(stop)]
        kit = next(e for e in named(span, 'heroes-ice-kit-ready') if e['next'] == 'rockslide')
        assert kit['lifeId'] == previous and kit['meals'] >= 8 and kit['pickaxe'] in ice.PICKS
        assert pack(back)[kit['pickaxe']] == 1 and tile(kit['state']) == lair.WEST
        assert any(e['lifeId'] == previous and e['tick'] > kit['tick'] for e in named(span, 'heroes-ice-lair-ready'))
        sources = [e for e in named(span, 'requirement-source-outcome')
                   if e.get('goal') in ('food', 'pickaxe') and e['acquired'] > 0]
        assert all(e['acquired'] == e['after']-e['before'] and (e['source'] == 'bank') == banked for e in sources)
        assert sum(e['acquired'] for e in sources if e['goal'] == 'food') >= lost[379]
        assert any(e['goal'] == 'pickaxe' and e['itemId'] == kit['pickaxe'] for e in sources) == f['skull']
        proof.append(dict(life=previous, lost=dict(lost), kept=dict(kept), resumed=b['tick'], kit=kit['tick'],
                          sources=[{k: e[k] for k in ('goal', 'source', 'itemId', 'acquired')} for e in sources]))
    assert previous == life
    return dict(C01=dict(engine=rows, controllerInvocations=1), I02=dict(banked=banked, replacements=proof))


def verify(case, initial, live, events, trace, code):
    before, after = start(case, initial), ice.inspect(live, 1)
    f = case['fixture']
    mode = f.get('fault')
    checks, faults, handoffs = {}, {}, []
    assert initial['questJournal'] == live['questJournal'] and after['questPoints'] == 55
    life = live['player']['lifeId']
    if mode != 'death':
        assert life == initial['player']['lifeId'] and not named(events, 'heroes-death') and not named(events, 'heroes-respawn')
    accepted = lair.verify_journal(events, 1 + f.get('deaths', 0) + int(mode == 'restart'), initial)
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(journal=after['journal'], points=55, start=before['tile'], end=after['tile'])
    if 'slots' in f:
        assert before['slots'] == 28-f['slots']
        removed = int(not f['slots'] and not f.get('protected'))
        deposits = named(events, 'bankDeposit')
        assert len(deposits) == removed and all(e['item']['id'] == 1925 and e['outcome'] == 'dispatched' for e in deposits)
        assert pack(initial)[1925]-pack(live)[1925] == removed
        faults['I01'] = dict(start=before['slots'], final=after['slots'], bankedBuckets=removed)
    for item in ice.PROTECTED:
        assert pack(initial)[item] == pack(live)[item]
    if case['outcome'] == 'block':
        failure = single(events, 'heroes-exit')
        assert code == 1 and case['reason'] in failure['message'] and not trace and not attacks(events)
        assert not named(events, 'heroes-ice-gloves-ready') and not named(events, 'heroes-ice-lair-ready')
        assert before['pack'] == after['pack'] and before['worn'] == after['worn'] and not after['gloves']
        return dict(outcome='block', reason=case['reason'], faults=faults,
                    checks={'blocked': dict(reason=failure['message'], preserved=after)})
    assert code == 0, 'Glove stage exited before its checkpoint. Inspect task.log.'
    ready = single(events, 'heroes-ice-gloves-ready')
    assert ready['next'] == 'entrana' and ready['itemId'] == 1580 and ready['count'] == after['gloves'] == 1
    assert ready['position'] == dict(x=2837, z=3518, level=0) and after['tile'] == WEST
    assert ready['lifeId'] == life and ready['tick'] == ready['state']['tick'] <= live['tick']
    assert ready['pickaxe'] == after['pickaxe'] and ready['pickaxe'] in ice.PICKS and not after['feather']
    assert ready['meals'] == after['meals'] and 'i obtained ice gloves from the ice queen' in ready['page'].lower()
    assert pack(ready['state']) == pack(live)
    entries = named(events, 'heroes-ice-lair-ready')
    first = entries[0]
    assert first['lifeId'] == initial['player']['lifeId'] and first['next'] == 'ice-gloves'
    assert accepted[0]['tick'] <= first['tick'] == first['state']['tick'] and tile(first['state']) == lair.CAVERN
    assert first['protected'] and first['prayer'] > 0 and first['mining'] >= 50 and first['pickaxe'] in ice.PICKS
    assert first['meals'] >= 8 and first['freeSlots'] > 0 and first['state']['player']['hp'] > initial['player']['maxHp'] * .7
    assert not pack(first['state'])[1580] and pack(first['state'])[first['pickaxe']] == 1
    if len(case['steps']) == 2:
        # Compare the five outbound crossings with the pack at the actual handoff.
        # It will differ after a kill, a consumed meal or a later death.
        snapshot = dict(player=initial['player'], inventory=first['state']['inventory'],
                        equipment=[dict(count=1, **row) for row in first['state']['equipment']])
        legs = lair.verify_ladders(dict(start=lair.EAST), events[:events.index(first)+1], snapshot, first, {})
        checks['handoff-1'] = dict(tick=first['tick'], tile=lair.CAVERN, legs=legs, prayer=first['prayer'],
                                   meals=first['meals'], pickaxe=first['pickaxe'], lifeId=first['lifeId'])
        handoffs.append(dict(step='ice-lair', tick=first['tick'], evidence=checks['handoff-1']))
    proof = verify_kills(events, trace, mode, life)
    assert first['tick'] <= proof['kills'][0]['attack'] and proof['source'] == ready['source']
    gains = named(events, 'heroes-ice-gloves-received')
    route = verify_return(events, gains[-1], ready, mode, faults)
    if mode == 'death':
        faults.update(verify_deaths(case, initial, events, trace, life))
    elif mode:
        probe = single(events, 'heroes-gloves-fault')
        assert probe['fault'] == mode and probe['lifeId'] == life
        if mode in ('zero', 'rejected'):
            suppressed = named(events, 'heroes-ice-queen-attack')[0]
            retry = attacks(events)[0]
            assert probe['success'] == suppressed['success'] == (mode == 'zero') and not probe['dispatched']
            assert probe['tick'] == suppressed['tick'] <= retry['before']['tick']-6
            assert probe['index'] == suppressed['index'] == retry['parameters']['npcIndex']
            assert not pack(probe['state'])[1580] and retry['before']['tick'] <= proof['kills'][0]['attack']
            faults['A01'] = dict(suppressed=probe['tick'], success=probe['success'], retry=retry['before']['tick'])
        elif mode == 'stale':
            stale, fresh = single(events, 'heroes-stale-probe'), single(events, 'heroes-gloves-fresh')
            assert stale['tick'] < single(events, 'heroes-preflight-result')['tick']
            assert probe['tick'] < fresh['tick'] <= route['legs'][0]['send'] and fresh['lifeId'] == life
            assert not any(e['kind'] == 'action' for e in events[events.index(probe):events.index(fresh)])
            faults['R02'] = dict(entry=stale['tick'], frozen=probe['tick'], fresh=fresh['tick'])
        elif mode == 'rival':
            returned = single(events, 'heroes-gloves-respawn')
            assert probe['absent'] and returned['id'] == 795 and returned['index'] == proof['kills'][0]['index']
            assert probe['tick'] < returned['tick'] <= proof['kills'][0]['attack'] and returned['lifeId'] == life
            assert not attacks(events[:events.index(returned)])
            faults['T01'] = dict(absent=probe['tick'], respawn=returned['tick'], rival=proof['engine'][2])
        elif mode == 'loss':
            lost = single(events, 'heroes-ice-gloves-lost')
            assert probe['drop'] == dict(x=2860, z=9919, id=1580, count=1)
            assert gains[0]['tick'] <= probe['tick'] < probe['after']['tick'] <= lost['tick'] < proof['kills'][1]['attack']
            assert pack(probe['state'])[1580] == 1 and pack(probe['after']['state'])[1580] == pack(lost['state'])[1580] == 0
            assert lost['lifeId'] == life and lost['source'] == 'queen-again'
            assert any(lost['tick'] < e['tick'] <= proof['kills'][1]['attack'] for e in entries)
            proof['loss'] = dict(dropped=probe['drop'], detected=lost['tick'], replacement=gains[1]['tick'])
    if 'supplyTarget' in case:
        source = case['supplyTarget']['source']
        assert source == proof['source'] == f['source'] and not seed(case)['bank']
        checks['source-' + source] = proof
        checks['required-items'] = dict(id=1580, count=after['gloves'])
        faults['I02'] = dict(source=source, gained=proof['tick'], west=route['west'], count=after['gloves'])
    evidence = dict(observed=after, next='entrana', tick=ready['tick'], lifeId=life, route=route,
                    encounter=proof if 'supplyTarget' not in case else proof['kills'][-1])
    checks['handoff-' + str(len(case['steps']))] = evidence
    handoffs.append(dict(step='ice-gloves', tick=ready['tick'], evidence=evidence))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def reload(game, case, live, reloaded):
    assert saved_stage(game.directory / 'checkpoint.sav') == 1
    before, saved = ice.inspect(live, 1), ice.inspect(reloaded, 1)
    assert live['questJournal'] == reloaded['questJournal'] and saved['questPoints'] == 55
    assert {k: v for k, v in before.items() if k != 'prayer'} == {k: v for k, v in saved.items() if k != 'prayer'}
    if case['outcome'] == 'pass':
        assert saved['tile'] == WEST and saved['gloves'] == 1 and saved['pickaxe'] in ice.PICKS and not saved['feather']
    else:
        assert not saved['gloves']
    return {'saved-checkpoint': dict(saved, prayerAtExit=before['prayer'])}


def run_rival(game):
    # The gloves are non-tradeable. Contest the NPC with a real second client
    # rather than trying to steal a private drop or fabricating a missing NPC.
    directory = game.directory / 'rival'
    directory.mkdir(mode=0o700)
    rival = local_game.LocalGame(game.candidate, game.engine, game.bun, directory, None, 'rp' + game.account[2:])
    rival.gateway_port = game.gateway_port
    for key in ('SERVER', 'GATEWAY_URL'):
        rival.task_env[key] = game.task_env[key]
    rival.bot_env.touch(mode=0o600, exist_ok=False)
    rival.bot_env.write_text(''.join(f'{k}={v}\n' for k, v in rival.task_env.items()))
    data = seed(dict(steps=['ice-gloves'], values={'gang': 'black-arm'}, fixture=dict(group='gloves', start=lair.CAVERN)))
    data['skills'].update(Attack=99, Strength=99, Defence=99, Hitpoints=99)
    save = game.profile_dir / (rival.account + '.sav')
    write(directory / 'seed.json', data)
    try:
        gen = rival._spawn([game.bun, local_game.TOOLS / 'seed.ts', game.candidate, save, directory / 'seed.json'],
                           game.candidate, {}, 'seed.log')
        assert gen.wait() == 0
        initial = rival.attach('lite.log')
        assert not ice.inspect(initial, 1)['gloves']
        proc = rival.start_script(ice.SCRIPT, env={'RS_HEROES_STOP': 'ice-gloves'})
        while True:
            state = rival.state()
            assert proc.poll() is None and game.lite.poll() is None and rival.lite.poll() is None
            if state:
                assert state['player']['lifeId'] == initial['player']['lifeId'] and not state['player']['isDead']
                if pack(state)[1580] == 1:
                    break
            time.sleep(.1)
        result = dict(before=0, after=1, lifeId=state['player']['lifeId'], tick=state['tick'])
        assert attacks(ice.records(directory / 'task.log'))
        return result
    finally:
        for proc in reversed(rival.processes):
            local_game.stop(proc)
        rival.bot_env.unlink(missing_ok=True)
        shutil.rmtree(directory / 'cache', ignore_errors=True)


def exercise(game, case, initial):
    start(case, initial)
    f = case['fixture']
    mode = f.get('fault')
    env = dict(RS_HEROES_STOP='ice-gloves', HEROES_GLOVE_DIR=str(game.directory.resolve()),
               HEROES_GLOVE_FAULT=mode or '', HEROES_DEATH_COUNT=str(f.get('deaths', 0)))
    preloads = [HERE / 'stale.ts'] if mode == 'stale' else []
    if mode:
        preloads.append(HERE / 'gloves-faults.ts')
    lite = game.lite
    task = None
    if mode == 'rival':
        if len(case['steps']) == 2:
            task = game.start_script(ice.SCRIPT, env=env, preload=preloads)
            while not (game.directory / 'rival-start').exists():
                assert task.poll() is None and lite.poll() is None
                time.sleep(.1)
        rival = run_rival(game)
        (game.directory / 'rival-done').touch(exist_ok=False)
    if task is None:
        task = game.start_script(ice.SCRIPT, env=env, preload=preloads)
    code = task.wait()
    events = ice.records(game.directory / 'task.log')
    if mode == 'restart':
        assert case['steps'] == ['ice-gloves'] and code == 143 and lite.poll() is None
        cut = single(events, 'heroes-gloves-fault')
        assert cut['dispatched'] and cut['signal'] == 'SIGTERM' and cut['option'] == 2
        assert attacks(events)[0]['before']['tick'] == cut['tick'] and not named(events, 'heroes-ice-gloves-received')
        code = game.start_script(ice.SCRIPT, log='resume.log', env={'RS_HEROES_STOP': 'ice-gloves'}).wait()
        resumed = ice.records(game.directory / 'resume.log')
        entry = single(resumed, 'heroes-preflight-result')
        assert entry['tick'] > cut['tick'] and single(resumed, 'heroes-accepted')['lifeId'] == cut['lifeId']
        events += resumed
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1 + int(mode == 'restart')
    prefix = '[heroes-gloves] '
    trace = [json.loads(line[len(prefix):]) for line in (game.directory / 'engine.log').read_text().splitlines()
             if line.startswith(prefix)]
    result = verify(case, initial, game.state(), events, trace, code)
    if mode == 'restart':
        proof = dict(exit=143, interrupted=cut['tick'], resumed=entry['tick'], lifeId=cut['lifeId'])
        result['plannedStops'] = {'1': proof}
        result['faults']['R01'] = proof
    if mode == 'rival':
        result['faults']['T01']['rivalClient'] = rival
    return result
