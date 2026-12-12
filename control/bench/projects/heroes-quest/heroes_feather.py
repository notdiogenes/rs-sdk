"""Cross-check the feather, journey and J1 save against the real LocalGame account."""
from collections import Counter
import json
from pathlib import Path

import feather_probes
from feather_cases import STEPS, DECK, PORT, seed
import heroes_entrana as ferry
import ice_bench as ice
from ice_death import items, pack
from ice_dialog import single
from ice_lair import named, verify_journal
from rockslide import tile
from world import HeroesGame, saved_stage

HERE = Path(__file__).resolve().parent
POSSESSION = 'entranan firebird feather - i now have one!'
PLANK = dict(locId=2413, x=3048, z=3232, optionIndex=1)
RESTARTS = ('bird-restart', 'return-restart')


def environment(game):
    f = game.case['fixture']
    stop = game.case['steps'][-1]
    return dict(RS_HEROES_STOP=stop, HEROES_FEATHER_STOP=stop, HEROES_FEATHER_ACTOR=game.account,
                HEROES_FEATHER_DIR=str(game.directory.resolve()), HEROES_FEATHER_FAULT=f.get('fault', ''),
                HEROES_DEATH_COUNT=str(f.get('deaths', 0)), HEROES_DEATH_SKULL=str(int(f.get('skull', False))))


class FeatherGame(HeroesGame):
    def _spawn(self, command, cwd, env, log):
        if log == 'engine.log':
            f = self.case['fixture']
            probes = ['--preload', HERE / 'feather-engine.ts']
            env = dict(env, **environment(self), COMBAT_AUDIT_MESSAGES='1')
            if f.get('deaths') and not f.get('banked'):
                probes += ['--preload', HERE / 'gloves-engine.ts']
                env.update(HEROES_GLOVE_ACTOR=self.account, HEROES_GLOVE_DIR=env['HEROES_FEATHER_DIR'],
                           HEROES_GLOVE_FAULT='')
            command = [command[0], *probes, *command[1:]]
        return super()._spawn(command, cwd, env, log)


def create_game(case, *args):
    assert case['steps'] in STEPS and case['fixture']['group'] == 'feather'
    game = FeatherGame(*args)
    game.case = case
    return game


def start(case, initial):
    cfg, f = seed(case), case['fixture']
    observed = ice.inspect(initial, 1)
    assert observed['tile'] == f['start'] and observed['questPoints'] == 55
    assert items(initial['inventory']) == items(cfg['inventory']) + Counter({995:cfg.get('coins', 0)})
    assert observed['worn'] == sorted((i['slot'], i['id']) for i in cfg['equipment'])
    if case['steps'][0] != 'sarim-return':
        assert not pack(initial)[1583] and not items(cfg['bank'])[1583]
    return observed


def entrances(events):
    """Verify an actual preceding Entrana crossing, including any repeated after death."""
    starts, endings = named(events, 'heroes-entrana'), named(events, 'heroes-entrana-ready')
    assert len(starts) == len(endings)
    results = []
    for start_event, end in zip(starts, endings):
        span = events[events.index(start_event):events.index(end)+1]
        kit, prepared = single(span, 'heroes-entrana-kit-ready'), single(span, 'heroes-entrana-prepared')
        assert kit['lifeId'] == start_event['lifeId'] == end['lifeId']
        assert start_event['state']['tick'] <= kit['tick'] <= prepared['tick']
        assert pack(kit['state']) == pack(prepared['state'])
        gear = ferry.kit_proof(span[:span.index(prepared)], kit)
        route = ferry.voyage(span, tile(start_event['state']), end['lifeId'])
        assert route['source'] == 'mainland' and route['landing'] == ferry.SHORE
        results.append(dict(tick=end['tick'], lifeId=end['lifeId'], kit=gear, crossing=route, observed=end['state']))
    return results


def bird_state(event, life, feather):
    state = ferry.frame(event, life)
    assert items(state['equipment'])[1580] == 1 and not items(state['inventory'])[1580]
    assert items(state['inventory'])[1583] == feather and not items(state['equipment'])[1583]
    x, z, plane = tile(state)
    assert plane == 0 and 2800 <= x <= 2864 and 3320 <= z <= 3403
    assert event['gloves'] == 1580 and event['freeSlots'] == 28-len(state['inventory'])
    assert not (ferry.RESTRICTED & set(pack(state)))
    return state


def bird_proof(events, native, mode, life, offset=0):
    """Compare by attempt, owner, tile and order. Engine and Lite ticks use different clocks."""
    replacement = mode == 'replace-feather'
    expected = ['pickup', 'expired', 'pickup'] if replacement else ['pickup']
    assert [e['event'] for e in native] == [e for effect in expected for e in ('credit', 'drop', effect)]
    assert all(r['qp'] == 55 and r['stage'] == 1 and r['worn'] == 1 and not r['stored'] for r in native)
    assert all(a['tick'] <= b['tick'] for a, b in zip(native, native[1:]))
    defeats = named(events, 'heroes-fire-bird-defeat')
    gains = named(events, 'heroes-fire-feather-received')
    assert len(defeats) == len(expected) and len(gains) == 1 + int(replacement)
    assert len([r for r in named(events, 'heroes-fire-feather-pickup') if r['after']]) == len(gains)
    assert len(named(events, 'heroes-fire-feather-missing')) == int(replacement)
    assert len(named(events, 'heroes-fire-feather-lost')) == int(replacement)
    receipts = []
    prior, since = -1, 0
    for i, defeat in enumerate(defeats):
        credit, drop, take = native[3*i:3*i+3]
        assert credit['attempt'] == drop['attempt'] == take['attempt'] == offset+i+1
        assert credit['npcId'] == 139 and credit['tick'] == drop['tick'] < take['tick']
        assert not credit['held'] and not drop['held'] and drop['itemId'] == take['itemId'] == 1583
        assert drop['count'] == 1 and not take['active']
        index, x, z = credit['index'], credit['x'], credit['z']
        assert all((r['x'], r['z'], r['level']) == (x, z, 0) for r in (credit, drop, take))
        assert (defeat['npcId'], defeat['index'], defeat['x'], defeat['z'], defeat['level']) == (139, index, x, z, 0)
        assert defeat['damage'] > 0 and defeat['evidence'] in ('server_credit', 'zero_hitpoints')
        assert prior < defeat['attackTick'] <= defeat['killTick'] <= defeat['tick']
        bird_state(defeat, life, 0)
        stop = events.index(defeat)
        attacks = events[since:stop]
        sends = [p for p in ferry.actions(attacks, 'interactNpc') if (p.get('target') or {}).get('id') == 139
                 and p['parameters'] == dict(npcIndex=index, optionIndex=2)]
        observed = [a for a in named(attacks, 'heroes-fire-bird-attack') if a['success'] and a['index'] == index
                    and a['npcId'] == 139 and defeat['attackTick'] <= a['tick'] <= defeat['killTick']
                    and any(p['before']['tick'] == a['tick'] and attacks.index(p) < attacks.index(a) for p in sends)]
        assert observed, 'No matching Fire Bird attack dispatch'
        attack = observed[0]
        assert len(bird_state(attack, life, 0)['inventory']) < 28 and attack['gloves'] == 1580
        end = events.index(defeats[i+1]) if i+1 < len(defeats) else len(events)
        span = events[stop+1:end]
        result = dict(attempt=credit['attempt'], index=index, tile=[x,z,0], attack=attack['tick'], defeat=defeat['killTick'],
                      damage=defeat['damage'], evidence=defeat['evidence'])
        if take['event'] == 'expired':
            assert not take['held'] and not named(span, 'heroes-fire-feather-received')
            last = single(span, 'heroes-fire-feather-missing')
            assert last['source'] == 'replace-feather' and last['itemId'] == 1583 and not last['before']
            assert (last['index'], last['x'], last['z']) == (index, x, z)
            bird_state(last, life, 0)
            result['missing'] = last['tick']
        else:
            assert take['before'] == 0 and take['after'] == take['held'] == 1
            last = single(span, 'heroes-fire-feather-received')
            acquisition = span[:span.index(last)]
            packets = [e for e in ferry.actions(acquisition, 'pickupItem')
                       if e['parameters'] == dict(itemId=1583, x=x, z=z)]
            assert packets, 'Missing dispatch for the credited Fire feather'
            packet = packets[-1]
            scans = named(acquisition, 'heroes-fire-feather-drop')
            pickups = named(acquisition, 'heroes-fire-feather-pickup')
            assert scans and pickups, 'Missing Fire feather observation'
            seen, picked = scans[-1], pickups[-1]
            assert acquisition.index(seen) < acquisition.index(packet) < acquisition.index(picked)
            assert defeat['tick'] <= seen['tick'] <= packet['before']['tick'] < picked['tick'] <= last['tick']
            assert picked['after'] == last['after'] == 1
            for row in (seen, picked, last):
                assert (row['index'], row['x'], row['z'], row['itemId'], row['before']) == (index,x,z,1583,0)
                assert row['source'] == ('replace-feather' if i else 'fire-bird')
                bird_state(row, life, int(row is not seen))
            result.update(source=last['source'], dispatch=packet['before']['tick'], gained=last['tick'])
            if replacement and not i:
                lost = single(span, 'heroes-fire-feather-lost')
                assert last['tick'] < lost['tick'] and lost['source'] == 'replace-feather'
                assert (lost['itemId'], lost['before'], lost['after']) == (1583, 1, 0)
                bird_state(lost, life, 0)
                result['lost'] = lost['tick']
                last = lost
        assert defeat['tick'] <= last['tick']
        prior, since = last['tick'], events.index(last)+1
        receipts.append(result)
    ready = single(events, 'heroes-fire-feather-ready')
    state = bird_state(ready, life, 1)
    assert ready['tick'] >= prior and ready['itemId'] == 1583 and ready['count'] == 1 and ready['gloves'] == 1580
    assert ready['next'] == 'sarim-return' and ready['freeSlots'] == 28-len(state['inventory'])
    assert ready['source'] == ('held' if mode == 'bird-restart' else gains[-1]['source'])
    assert POSSESSION in ready['page'].lower() and not state['dialog'] and state['modal'] == -1
    assert ready['position'] == dict(zip(('x','z','level'), tile(state)))
    journal = named(events[since:events.index(ready)], 'quest-journal-read')
    assert journal and journal[-1]['component'] == 7363 and journal[-1]['status'] == 'in-progress'
    assert journal[-1]['outcome'] == 'complete'
    return dict(tick=ready['tick'], source=ready['source'], lifeId=life, observed=state, itemId=1583,
                count=1, kills=receipts, engine=native, page=ready['page'])


def bird_history(events, trace, mode, accepts, count):
    """A second death at monk 658 can require a new kill after each loss."""
    native = [r for r in trace if r['event'] in ('credit', 'drop', 'pickup', 'expired')]
    ready = named(events, 'heroes-fire-feather-ready')
    assert len(ready) == count and len(native) == count*3 + (6 if mode == 'replace-feather' else 0)
    assert all(a['tick'] <= b['tick'] for a, b in zip(native, native[1:]))
    results = []
    prior = 0
    for i, end in enumerate(ready):
        stop = events.index(end)+1
        life = end['lifeId']
        span = events[prior:stop]
        local = native if count == 1 else native[i*3:i*3+3]
        proof = bird_proof(span, local, mode, life, i)
        active = [e for e in accepts if e['lifeId'] == life]
        assert active and active[0]['tick'] <= proof['kills'][0]['attack']
        assert named(span, 'heroes-fire-feather'), 'No actual Fire feather phase'
        if mode == 'bird-restart':
            assert proof['kills'][-1]['gained'] < active[-1]['tick'] <= proof['tick']
        if results:
            assert results[-1]['lifeId'] != life and results[-1]['tick'] < proof['kills'][0]['attack']
        results.append(proof)
        prior = stop
    return results


def bank_recovery(events, life):
    """A glove is not a feather. Check selected bank stock, dispatch and actual pack change."""
    stock = single(events, 'heroes-ice-bank')
    ready = single(events, 'heroes-ice-kit-ready')
    packet, = ferry.actions(events, 'bankWithdraw')
    assert stock['requested'] == 1583 and items(stock['stock'])[1583] == 1
    assert packet['parameters']['amount'] == 1 and stock['tick'] <= packet['before']['tick'] < ready['tick']
    assert events.index(stock) < events.index(packet) < events.index(ready)
    assert ready['next'] == 'eel-kit' and ready['source'] == 'bank' and ready['itemId'] == 1583
    assert items(ferry.frame(ready, life)['inventory'])[1583] == 1
    assert not items(single(events, 'heroes-ice-kit')['state']['inventory'])[1583]
    return dict(source='bank', itemId=1583, before=0, after=1, stock=stock['tick'],
                dispatch=packet['before']['tick'], tick=ready['tick'])


def return_frame(row, life, source):
    state = ferry.frame(row, life)
    assert row['source'] == source and row['questPoints'] == 55 and row['itemId'] == 1583
    assert row['count'] == items(state['inventory'])[1583] == 1
    assert row['position'] == dict(zip(('x','z','level'), tile(state)))
    return tile(state)


def return_proof(events, life, restarted=False):
    """Keep inbound boardings distinct from a deck resume or a mainland bank recovery."""
    entry = single(events, 'heroes-sarim-return')
    source = entry['source']
    origin = return_frame(entry, life, source)
    result = dict(source=source, start=origin, entered=entry['tick'])
    monks = [p for p in ferry.actions(events, 'talkToNpc') if (p.get('target') or {}).get('id') == 658]
    planks = [p for p in ferry.actions(events, 'interactLoc') if p['parameters']['locId'] == 2413]
    boards = named(events, 'heroes-sarim-boarded')
    if source == 'entrana':
        assert origin[2] == 0 and 2800 <= origin[0] <= 2864 and 3320 <= origin[1] <= 3403
        assert monks and boards, 'Missing return monk dispatch or boarding'
        packet = monks[-1]
        sends = [e for e in named(events, 'heroes-sarim-monk') if e['success'] and
                 e['tick'] == packet['before']['tick'] and e['index'] == packet['parameters']['npcIndex']]
        assert sends, 'No matching successful interaction with monk 658'
        sent = sends[-1]
        assert sent['command'] == 'talkToNpc' and sent['id'] == 658 and sent['optionIndex'] == 1
        x, z, level = return_frame(sent, life, source)
        assert tile(packet['before']) == [x,z,level] and level == 0 and max(abs(x-2834), abs(z-3336)) <= 8
        assert events.index(entry) < events.index(packet) < events.index(sent) < events.index(boards[0])
        options = [a for a in ferry.actions(events[events.index(sent)+1:events.index(boards[0])], 'clickDialogOption')
                   if (a.get('option') or '').lower() == "yes, i'm ready to go."]
        assert options and entry['tick'] <= sent['tick'] <= options[-1]['before']['tick'] < boards[0]['tick']
        result.update(monk=sent['tick'], index=sent['index'], option=options[-1]['before']['tick'])
    else:
        assert not monks and not named(events, 'heroes-sarim-monk')
        assert (source, origin) in (('aboard', DECK), ('mainland', PORT))
    if source != 'mainland':
        aboard, = boards
        assert return_frame(aboard, life, source) == DECK and entry['tick'] <= aboard['tick']
        result['boarded'] = aboard['tick']
    else:
        assert not boards
    if restarted:
        assert source == 'entrana' and not planks and not named(events, 'heroes-sarim-ready')
        return result
    ready = single(events, 'heroes-sarim-ready')
    assert return_frame(ready, life, source) == PORT and ready['next'] == 'eel-kit'
    assert ready['journal'] == 'in-progress' and POSSESSION in ready['objectives'].lower()
    assert not ready['state']['dialog'] and ready['state']['modal'] == -1
    assert pack(entry['state']) == pack(ready['state']), 'Kit changed on the voyage'
    if source != 'mainland':
        assert planks and planks[-1]['parameters'] == PLANK, 'Missing Port Sarim gangplank dispatch'
        packet = planks[-1]
        sends = [e for e in named(events, 'heroes-sarim-plank') if e['success'] and e['tick'] == packet['before']['tick']]
        assert sends, 'No matching Port Sarim gangplank interaction'
        sent = sends[-1]
        assert (sent['id'], sent['x'], sent['z'], sent['optionIndex']) == (2413,3048,3232,1)
        assert return_frame(sent, life, source) == tile(packet['before']) and tile(packet['before'])[2] == 1
        assert aboard['tick'] <= sent['tick'] < ready['tick']
        assert events.index(aboard) < events.index(packet) < events.index(sent) < events.index(ready)
        result['plank'] = sent['tick']
    else:
        assert not planks and not named(events, 'heroes-sarim-plank')
        sent = entry
    journal = single(events[events.index(sent)+1:events.index(ready)], 'quest-journal-read')
    assert journal['component'] == 7363 and journal['status'] == 'in-progress' and journal['outcome'] == 'complete'
    return dict(result, landing=PORT, tick=ready['tick'], lifeId=life, page=ready['objectives'], observed=ready['state'])


def final_state(case, state):
    observed = ice.inspect(state, 1)
    assert observed['questPoints'] == 55 and not state.get('modalOpen') and not state['dialog'].get('isWaiting')
    if case['outcome'] == 'pass':
        assert items(state['inventory'])[1583] == 1 and not items(state['equipment'])[1583]
        if case['steps'][-1] == 'sarim-return':
            assert observed['tile'] == PORT
        else:
            x, z, plane = observed['tile']
            assert plane == 0 and 2800 <= x <= 2864 and 3320 <= z <= 3403 and (9,1580) in observed['worn']
    return observed


def verify(case, initial, live, events, trace, native, code):
    if code and case['outcome'] == 'pass':
        errors = named(events, 'heroes-exit')
        raise AssertionError(errors[-1]['message'] if errors else f'Controller exit {code}. Inspect task.log.')
    before, after = start(case, initial), final_state(case, live)
    f, steps = case['fixture'], case['steps']
    mode, deaths = f.get('fault'), f.get('deaths', 0)
    restart = mode in RESTARTS
    first_life, life = initial['player']['lifeId'], live['player']['lifeId']
    assert live['questJournal'] == initial['questJournal']
    assert len(named(events, 'heroes-death')) == len(named(events, 'heroes-respawn')) == deaths
    if not deaths:
        assert first_life == life
    accepts = verify_journal(events, 1 + deaths + int(restart), initial)
    assert accepts[0]['lifeId'] == first_life and accepts[-1]['lifeId'] == life
    checks, faults, handoffs = {}, {}, []
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(start=before['tile'], end=after['tile'], journal=after['journal'], points=55)
    if 'I01' in case['scenarios']:
        assert before['slots'] == 28 - f['slots']
        faults['I01'] = dict(start=before['slots'], final=after['slots'])
    if case['outcome'] == 'block':
        failure = single(events, 'heroes-exit')
        assert code == 1 and case['reason'] in failure['message'] and not native and not trace
        for name in ('heroes-fire-feather-ready', 'heroes-sarim-ready', 'heroes-fire-bird-attack',
                     'heroes-sarim-monk', 'heroes-sarim-plank', 'pickupItem'):
            assert not named(events, name), name
        assert all(before[k] == after[k] for k in ('pack','worn','tile'))
        return dict(outcome='block', reason=case['reason'], faults=faults,
                    checks={'blocked': dict(reason=failure['message'], preserved=after)})
    if mode:
        faults.update(feather_probes.verify(case, initial, live, events, trace))
    if 'R02' in case['scenarios']:
        stale, entry = single(events, 'heroes-stale-probe'), single(events, 'heroes-preflight-result')
        assert stale['ageMs'] >= 2000 and stale['tick'] < entry['tick']
        assert not any(e['kind'] == 'action' for e in events[events.index(stale):events.index(entry)])
        faults['R02']['entry'] = stale
    for item in ice.PROTECTED:
        assert pack(initial)[item] == pack(live)[item]
    recoveries = ferry.queen_proofs(events, native)
    assert len(recoveries) == (deaths if not f.get('banked') else 0)
    crossings = entrances(events)
    bank = f.get('bankItem') == 1583
    assert len(crossings) == int(steps[0] == 'entrana') + (0 if bank else deaths)
    evidence = {}
    if steps[0] == 'entrana':
        first = crossings[0]
        landing = named(events, 'heroes-entrana-ready')[0]
        bird = named(events, 'heroes-fire-feather')[0]
        assert first['lifeId'] == first_life == bird['lifeId'] and first['tick'] <= bird['tick']
        assert events.index(landing) < events.index(bird) and pack(first['observed']) == pack(bird['state'])
        assert tile(bird['state']) == ferry.SHORE
        evidence['entrana'] = first
    if recoveries:
        assert recoveries[-1]['lifeId'] == life and recoveries[-1]['tick'] <= crossings[-1]['tick']
    needs_bird = 'fire-feather' in steps or mode == 'return-loss' or (deaths and not bank)
    count = deaths if mode == 'return-death' and not bank else int(bool(needs_bird))
    birds = bird_history(events, trace, mode, accepts, count)
    if needs_bird:
        bird = birds[-1]
        assert bird['lifeId'] == life
        for receipt in birds:
            entries = [e for e in crossings if e['lifeId'] == receipt['lifeId']]
            if entries:
                assert entries[-1]['tick'] <= receipt['kills'][0]['attack']
        evidence['fire-feather'] = bird
    else:
        assert not named(events, 'heroes-fire-bird-defeat')
    if steps[-1] == 'sarim-return':
        phases = named(events, 'heroes-sarim-return')
        assert phases, 'Missing Port Sarim phase'
        last = phases[-1]
        route = return_proof(events[events.index(last):], life)
        if needs_bird:
            assert bird['tick'] <= last['tick'] and pack(bird['observed']) == pack(last['state'])
            assert route['source'] == 'entrana' and events.index(named(events, 'heroes-fire-feather-ready')[-1]) < events.index(last)
            route['bird'] = bird if steps[0] != 'fire-feather' else bird['tick']
        elif bank:
            take = bank_recovery(events[events.index(accepts[-1]):events.index(last)], life)
            assert take['tick'] <= last['tick'] and route['source'] == 'mainland'
            route['withdrawal'] = take
        elif mode == 'return-restart':
            assert len(phases) == 2 and route['source'] == 'aboard'
            route['first'] = return_proof(events[events.index(phases[0]):events.index(last)], life, restarted=True)
        else:
            assert len(phases) == 1 and tile(last['state']) == before['tile'] and pack(initial) == pack(last['state'])
        evidence['sarim-return'] = route
    else:
        assert not named(events, 'heroes-sarim-ready')
    end = evidence[steps[-1]]
    assert end['tick'] <= live['tick'] and tile(end['observed']) == after['tile']
    assert pack(end['observed']) == pack(live) and items(end['observed']['equipment']) == items(live['equipment'])
    if 'supplyTarget' in case:
        source = case['supplyTarget']['source']
        assert source == f['source'] and case['supplyTarget']['id'] == 1583
        if source == 'bank':
            proof = route['withdrawal']
        elif source == 'held':
            assert items(initial['inventory'])[1583] == 1 and not needs_bird and not bank
            proof = dict(source=source, tick=last['tick'], before=1, after=1)
        else:
            assert needs_bird and source == bird['source'] and not items(seed(case)['bank'])[1583]
            proof = bird
        checks['source-'+source] = proof
        checks['required-items'] = dict(id=1583, count=items(live['inventory'])[1583])
        faults.setdefault('I02', {}).update(source=source, tick=proof['tick'], complete=end['tick'])
    if deaths:
        end['recovery'] = dict(queens=recoveries, crossings=crossings[int(steps[0]=='entrana'):], birds=birds[:-1])
    for i, step in enumerate(steps, 1):
        checks['handoff-'+str(i)] = evidence[step]
        handoffs.append(dict(step=step, tick=evidence[step]['tick'], evidence=evidence[step]))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def exercise(game, case, initial):
    start(case, initial)
    mode = case['fixture'].get('fault')
    preloads = [HERE / 'stale.ts'] if 'R02' in case['scenarios'] else []
    if mode:
        preloads.append(HERE / 'feather-faults.ts')
    lite = game.lite
    code = game.start_script(ice.SCRIPT, env=environment(game), preload=preloads).wait()
    events = ice.records(game.directory / 'task.log')
    restart = mode in RESTARTS
    if restart:
        assert len(case['steps']) == 1 and code == 143 and lite.poll() is None
        cut = single(events, 'heroes-feather-fault')
        assert cut['signal'] == 'SIGTERM' and cut['fault'] == mode
        code = game.start_script(ice.SCRIPT, log='resume.log', env={'RS_HEROES_STOP':case['steps'][-1]}).wait()
        resumed = ice.records(game.directory / 'resume.log')
        entry = single(resumed, 'heroes-preflight-result')
        assert entry['tick'] > cut['tick']
        events += resumed
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1 + int(restart)
    lines = (game.directory / 'engine.log').read_text().splitlines()
    def records(prefix):
        return [json.loads(line[len(prefix):]) for line in lines if line.startswith(prefix)]
    result = verify(case, initial, game.state(), events, records('[heroes-feather] '), records('[heroes-gloves] '), code)
    if restart:
        result['plannedStops'] = {'1':dict(exit=143, interrupted=cut['tick'], resumed=entry['tick'])}
    return result


def reload(game, case, live, reloaded):
    assert saved_stage(game.directory / 'checkpoint.sav') == 1, 'Missing J1 on disk'
    before, saved = final_state(case, live), final_state(case, reloaded)
    assert live['questJournal'] == reloaded['questJournal']
    assert {k:v for k,v in before.items() if k != 'prayer'} == {k:v for k,v in saved.items() if k != 'prayer'}
    return {'saved-checkpoint':dict(saved, prayerAtExit=before['prayer'])}
