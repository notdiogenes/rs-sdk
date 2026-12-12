"""Prove the Heroes' Quest crossing from the actual controller, engine and saved account."""
from collections import Counter
import json
from pathlib import Path

import entrana_probes
from entrana_cases import KIT_START, STEPS, seed
import ice_bench as ice
from ice_death import items, pack
from ice_dialog import single
import ice_gloves as gloves
from ice_lair import CAVERN, named, verify_journal
from rockslide import tile
from world import HeroesGame, saved_stage

HERE = Path(__file__).resolve().parent
DECK, SHORE = [2834, 3331, 1], [2834, 3335, 0]
PLANK = dict(x=2834, z=3333, locId=2415, optionIndex=1)
RESTRICTED = frozenset(json.loads((HERE.parents[3] / 'sdk/navgrid/obj-tables.json').read_text())['entranaBanned'])
YES = "yes, okay, i'm ready to go."


def environment(game):
    f = game.case['fixture']
    return dict(RS_HEROES_STOP='entrana', HEROES_ENTRANA_FAULT=f.get('fault', ''),
                HEROES_ENTRANA_ACTOR=game.account, HEROES_ENTRANA_DIR=str(game.directory.resolve()),
                HEROES_DEATH_COUNT=str(f.get('deaths', 0)), HEROES_DEATH_SKULL=str(int(f.get('skull', False))))


class EntranaGame(HeroesGame):
    def _spawn(self, command, cwd, env, log):
        if log == 'engine.log':
            f = self.case['fixture']
            death = f.get('fault') == 'death'
            preloads = []
            if self.case['steps'][0] == 'ice-gloves' or (death and not f['banked']):
                # Observe the original Queen and any replacement after a loss.
                # The death itself belongs to the monk probe, never to the Queen.
                preloads += ['--preload', HERE / 'gloves-engine.ts']
                env = dict(env, HEROES_GLOVE_DIR=str(self.directory.resolve()),
                           HEROES_GLOVE_ACTOR=self.account, HEROES_GLOVE_FAULT='', COMBAT_AUDIT_MESSAGES='1')
            if death:
                preloads += ['--preload', HERE / 'entrana-engine.ts']
                env = dict(env, **environment(self), COMBAT_AUDIT_MESSAGES='1')
            command = [command[0], *preloads, *command[1:]]
        return super()._spawn(command, cwd, env, log)


def create_game(case, *args):
    assert case['steps'] in STEPS and case['fixture']['group'] == 'entrana'
    game = EntranaGame(*args)
    game.case = case
    return game


def start(case, initial):
    cfg = seed(case)
    state = ice.inspect(initial, 1)
    assert state['tile'] == case['fixture']['start'] and state['questPoints'] == 55
    assert state['worn'] == sorted((r['slot'], r['id']) for r in cfg['equipment'])
    assert items(initial['inventory']) == items(cfg['inventory']) + Counter({995: cfg.get('coins', 0)})
    assert not pack(initial)[1583] and not items(cfg['bank'])[1583]
    if case['steps'][0] == 'ice-kit':
        assert state['tile'] == KIT_START and pack(initial)[1580] + items(cfg['bank'])[1580] == 1
    if case['steps'][0] == 'ice-gloves':
        assert state['tile'] == CAVERN and state['meals'] == 8 and state['pickaxe'] in ice.PICKS
        assert not pack(initial)[1580] and not items(cfg['bank'])[1580]
    return state


def frame(event, life):
    state = event['state']
    assert event['lifeId'] == life and event['tick'] == state['tick'] and state['player']['hp'] > 0
    assert state['questPoints'] == 55 and dict(state['journal'])['7363'] == 'in-progress'
    return state


def queen_proofs(events, native):
    # A Queen kill after a Port Sarim death belongs to a different life.
    # Preserve global native attempt numbers in the evidence. The single-kill
    # verifier indexes attempts locally, starting at 1 for each fresh encounter.
    results = []
    arrivals = named(events, 'heroes-ice-gloves-ready')
    assert len(native) == 3 * len(arrivals)
    assert all(a['tick'] <= b['tick'] for a, b in zip(native, native[1:]))
    assert len(named(events, 'heroes-ice-gloves-received')) == len(arrivals)
    prior = 0
    for n, ready in enumerate(arrivals):
        stop = events.index(ready) + 1
        span = events[prior:stop]
        life = ready['lifeId']
        entries = named(span, 'heroes-ice-lair-ready')
        assert entries, 'Missing verified cavern arrival'
        lair = entries[0]
        assert tile(frame(lair, life)) == CAVERN and lair['next'] == 'ice-gloves'
        assert lair['protected'] and lair['prayer'] > 0 and lair['freeSlots'] > 0 and lair['meals'] >= 8
        assert lair['mining'] >= 50 and lair['pickaxe'] in ice.PICKS and not pack(lair['state'])[1580]
        triplet = native[3*n:3*n+3]
        assert all(row['attempt'] == n+1 for row in triplet)
        proof = gloves.verify_kills(span, [dict(r, attempt=1) for r in triplet], None, life)
        proof['engine'] = triplet
        assert lair['tick'] <= proof['kills'][0]['attack'] and ready['source'] == proof['source']
        gain = single(span, 'heroes-ice-gloves-received')
        route = gloves.verify_return(span, gain, ready, None, {})
        west = frame(ready, life)
        assert ready['next'] == 'entrana' and ready['itemId'] == 1580 and ready['count'] == 1
        assert tile(west) == gloves.WEST and ready['position'] == dict(x=2837, z=3518, level=0)
        assert ready['pickaxe'] in ice.PICKS and pack(west)[ready['pickaxe']] == pack(west)[1580] == 1
        assert 'i obtained ice gloves from the ice queen' in ready['page'].lower()
        results.append(dict(tick=ready['tick'], lifeId=life, route=route, encounter=proof, observed=west))
        prior = stop
    return results


def equipped(state):
    assert not (RESTRICTED & set(pack(state))), 'Monk-restricted equipment or inventory remains'
    assert items(state['equipment'])[1580] == 1 and not items(state['inventory'])[1580]
    assert not pack(state)[1583] and len(state['inventory']) < 28


def actions(events, name):
    return [e for e in named(events, name) if e['kind'] == 'action' and e['outcome'] == 'dispatched']


def ice_handoff(case, initial, events, accepted, entrance):
    """The guild kit resolves the gloves first. A bank withdrawal changes the next source to pack."""
    span = events[events.index(accepted)+1:events.index(entrance)]
    begin = single(span, 'heroes-ice-kit')
    route = single(span, 'heroes-ice-kit-route')
    ready = single(span, 'heroes-ice-kit-ready')
    assert span.index(begin) < span.index(route) < span.index(ready)
    life = initial['player']['lifeId']
    state = frame(ready, life)
    assert begin['lifeId'] == entrance['lifeId'] == life and tile(begin['state']) == KIT_START
    assert accepted['tick'] <= begin['state']['tick'] <= ready['tick'] <= entrance['state']['tick']
    assert all(route[k] == ready[k] for k in ('next', 'source', 'tick', 'lifeId', 'itemId', 'position'))
    assert ready['next'] == 'entrana' and ready['itemId'] == 1580 and ready['position']['level'] == 0
    assert ready['position'] == dict(zip(('x', 'z', 'level'), tile(state)))
    assert not state['dialog'] and state['modal'] == -1 and ready['freeSlots'] == 28-len(state['inventory'])
    assert tile(state) == tile(entrance['state'])
    assert pack(state)[1580] == 1 and not pack(state)[1583]
    source = case['fixture']['source']
    assert ready['source'] == source
    worn = items(initial['equipment'])[1580]
    carried = items(initial['inventory'])[1580]
    assert (carried, worn) == {'pack':(1,0), 'worn':(0,1), 'bank':(0,0)}[source]
    for key in ('inventory', 'equipment'):
        assert items(begin['state'][key]) == items(initial[key])
        assert items(state[key]) == items(entrance['state'][key])
    assert items(initial['equipment']) == items(state['equipment'])
    expected = items(initial['inventory'])
    result = dict(tick=ready['tick'], lifeId=life, source=source, itemId=1580, observed=state)
    if source == 'bank':
        stock = single(span, 'heroes-ice-bank')
        packet, = actions(span, 'bankWithdraw')
        assert stock['requested'] == 1580 and items(stock['stock']) == Counter({1580:1})
        assert packet['parameters']['amount'] == 1 and span.index(stock) < span.index(packet) < span.index(ready)
        assert begin['state']['tick'] <= stock['tick'] <= packet['before']['tick'] < ready['tick']
        expected[1580] += 1
        result['withdrawal'] = dict(before=carried, after=items(state['inventory'])[1580],
                                    stock=stock['tick'], dispatch=packet['before']['tick'])
    else:
        assert not named(span, 'bankWithdraw') and not named(span, 'heroes-ice-bank')
    assert items(state['inventory']) == expected
    return result


def kit_proof(events, ready):
    """Match each transfer to its SDK packet and the resulting inventory and bank counts."""
    begin = single(events, 'heroes-entrana-kit')
    state = begin['state']
    assert begin['lifeId'] == ready['lifeId']
    assert pack(begin['state']) == pack(events[0]['state'])
    source = 'worn' if items(state['equipment'])[1580] else 'pack' if items(state['inventory'])[1580] else 'bank'
    assert source == begin['source'] == ready['source']
    assert ready['itemId'] == 1580 and ready['wornSlot'] == 9
    expected = pack(state)
    bank, deposits, transfers, gear = {}, [], [], []
    prior = events.index(begin)+1
    for index, row in enumerate(events):
        if row['name'] not in ('heroes-entrana-bank', 'heroes-entrana-gear'):
            continue
        item = row['id']
        after = row['state']
        assert row['tick'] == after['tick'] and after['questPoints'] == 55
        assert dict(after['journal'])['7363'] == 'in-progress'
        assert items(state['inventory'])[item] == row['packBefore']
        assert items(after['inventory'])[item] == row['packAfter']
        span = events[prior:index]
        if row['name'] == 'heroes-entrana-bank':
            deposit = row['direction'] == 'deposit'
            assert deposit or row['direction'] == 'withdraw'
            name = 'bankDeposit' if deposit else 'bankWithdraw'
            packet, = actions(span, name)
            count = row['count']
            assert count > 0 and min(row['bankBefore'], row['bankAfter']) >= 0
            delta = -count if deposit else count
            assert row['packAfter'] - row['packBefore'] == row['bankBefore'] - row['bankAfter'] == delta
            assert bank.get(item, row['bankBefore']) == row['bankBefore']
            bank[item] = row['bankAfter']
            if deposit:
                assert packet['item']['id'] == item and packet['parameters']['amount'] in (count, -1)
                assert item != 1580 and (item in RESTRICTED or item not in ice.PROTECTED)
                deposits.append(dict(id=item, count=count))
            else:
                # The withdrawal packet addresses a bank slot, not an inventory slot.
                assert item == 1580 and count == packet['parameters']['amount'] == 1
            expected[item] += delta
            transfers.append(dict(id=item, direction=row['direction'], count=count, before=row['bankBefore'],
                                  after=row['bankAfter'], dispatch=packet['before']['tick'], tick=row['tick']))
        else:
            if row['action'] == 'equip':
                packet, = actions(span, 'useInventoryItem')
                assert packet['item']['id'] == item == 1580 and row['slot'] == 9
                assert row['packAfter'] == row['packBefore'] - 1 and items(after['equipment'])[1580] == 1
            else:
                packet, = actions(span, 'useEquipmentItem')
                assert row['action'] == 'unequip' and item in RESTRICTED
                assert packet['parameters'] == dict(slot=row['slot'], optionIndex=1)
                assert row['packAfter'] == row['packBefore'] + 1 and not items(after['equipment'])[item]
            gear.append(dict(id=item, action=row['action'], slot=row['slot'], tick=row['tick']))
        assert state['tick'] <= packet['before']['tick'] < row['tick'] <= ready['tick']
        assert pack(after) == expected, 'Unexpected change while preparing the Entrana kit'
        state, prior = after, index+1
    assert ready['withdrawn'] == len(actions(events, 'bankWithdraw')) == int(source == 'bank')
    assert len(deposits) == len(actions(events, 'bankDeposit')) and deposits == ready['deposited']
    final = frame(ready, begin['lifeId'])
    equipped(final)
    assert ready['freeSlots'] == 28 - len(final['inventory']) and pack(final) == expected
    assert state['tick'] <= ready['tick'] and not final['dialog'] and final['modal'] == -1
    return dict(tick=ready['tick'], source=source, transfers=transfers, gear=gear, freeSlots=ready['freeSlots'])


def crossing_frame(event, life, source):
    state = frame(event, life)
    equipped(state)
    assert event['source'] == source and event['gloves'] == 1580 and event['questPoints'] == 55
    assert event['restricted'] == [] and event['freeSlots'] == 28-len(state['inventory'])
    assert event['position'] == dict(zip(('x','z','level'), tile(state)))
    return tile(state)


def voyage(events, initial_tile, life):
    """Verify mainland, deck and shore starts independently, including a real deck restart."""
    source = 'aboard' if initial_tile == DECK else 'ashore' if initial_tile == SHORE else 'mainland'
    prepared = single(events, 'heroes-entrana-prepared')
    prepared_tile = crossing_frame(prepared, life, source)
    if source != 'mainland':
        assert prepared_tile == initial_tile
    else:
        assert prepared_tile[2] == 0 and prepared_tile != SHORE
    result = dict(source=source, prepared=prepared['tick'])
    arrivals = named(events, 'heroes-entrana-boarded')
    monks = [a for a in actions(events, 'talkToNpc') if (a.get('target') or {}).get('id') == 657]
    planks = [a for a in actions(events, 'interactLoc') if a['parameters']['locId'] == 2415]
    if source == 'mainland':
        assert monks and arrivals, 'Missing monk dispatch or deck arrival'
        packet = monks[-1]
        candidates = [s for s in named(events, 'heroes-entrana-monk') if s['success'] and
                      s['tick'] == packet['before']['tick'] and s['index'] == packet['parameters']['npcIndex']]
        assert candidates, 'No matching successful monk interaction'
        sent = candidates[-1]
        x, z, plane = crossing_frame(sent, life, source)
        assert sent['command'] == 'talkToNpc' and sent['id'] == 657 and sent['optionIndex'] == 1
        assert plane == 0 and max(abs(x-3047), abs(z-3235)) <= 8 and tile(packet['before']) == [x,z,plane]
        assert prepared['tick'] <= sent['tick'] and events.index(prepared) < events.index(packet) < events.index(sent)
        options = [a for a in actions(events[events.index(sent)+1:], 'clickDialogOption')
                   if (a.get('option') or '').lower() == YES]
        assert options and sent['tick'] <= options[-1]['before']['tick'] < arrivals[0]['tick']
        result.update(monk=sent['tick'], index=sent['index'], option=options[-1]['before']['tick'])
    else:
        assert not monks and not named(events, 'heroes-entrana-monk')
    if source != 'ashore':
        aboard, = arrivals
        assert crossing_frame(aboard, life, source) == DECK and prepared['tick'] <= aboard['tick']
        assert events.index(prepared) < events.index(aboard)
        result['boarded'] = aboard['tick']
    else:
        assert not arrivals
    if not named(events, 'heroes-entrana-ready'):
        assert source == 'mainland' and not planks and not named(events, 'heroes-entrana-plank')
        return result
    ready = single(events, 'heroes-entrana-ready')
    assert crossing_frame(ready, life, source) == SHORE and ready['next'] == 'fire-feather'
    assert ready['journal'] == 'in-progress' and not ready['state']['dialog'] and ready['state']['modal'] == -1
    assert 'entranan firebird feather.' in ready['objectives'].lower()
    assert 'i obtained ice gloves from the ice queen' in ready['objectives'].lower()
    if source != 'ashore':
        assert planks, 'Missing dispatched Entrana gangplank crossing'
        packet = planks[-1]
        assert packet['parameters'] == PLANK
        candidates = [s for s in named(events, 'heroes-entrana-plank') if s['success'] and
                      s['tick'] == packet['before']['tick']]
        assert candidates, 'No matching successful gangplank interaction'
        sent = candidates[-1]
        assert (sent['id'], sent['x'], sent['z'], sent['optionIndex']) == (2415, 2834, 3333, 1)
        assert crossing_frame(sent, life, source) == tile(packet['before']) and tile(packet['before'])[2] == 1
        assert aboard['tick'] <= sent['tick'] < ready['tick']
        assert events.index(aboard) < events.index(packet) < events.index(sent) < events.index(ready)
        result['plank'] = sent['tick']
    else:
        assert not planks and not named(events, 'heroes-entrana-plank')
        sent = prepared
    journal = single(events[events.index(sent)+1:events.index(ready)], 'quest-journal-read')
    assert journal['component'] == 7363 and journal['status'] == 'in-progress' and journal['outcome'] == 'complete'
    assert pack(prepared['state']) == pack(ready['state'])
    return dict(result, landing=SHORE, tick=ready['tick'])


def shore(state):
    check = ice.inspect(state, 1)
    assert check['tile'] == SHORE and check['questPoints'] == 55 and (9, 1580) in check['worn']
    assert not state['dialog'].get('isWaiting') and not state.get('modalOpen')
    equipped(state)
    return check


def verify(case, initial, live, events, trace, native, code):
    if case['outcome'] == 'pass' and code:
        exits = named(events, 'heroes-exit')
        message = exits[-1].get('message') if exits else None
        raise AssertionError(message or 'Entrana controller exited before its checkpoint. Inspect task.log.')
    before = start(case, initial)
    after = ice.inspect(live, 1)
    f = case['fixture']
    queen_pair = case['steps'][0] == 'ice-gloves'
    kit_pair = case['steps'][0] == 'ice-kit'
    fault = f.get('fault')
    restart, deaths = fault == 'restart', f.get('deaths', 0)
    life, first_life = live['player']['lifeId'], initial['player']['lifeId']
    assert live['questJournal'] == initial['questJournal'] and after['questPoints'] == 55
    assert len(named(events, 'heroes-death')) == len(named(events, 'heroes-respawn')) == deaths
    if not deaths:
        assert first_life == life
    accepted = verify_journal(events, 1 + deaths + int(restart), initial)
    assert accepted[0]['lifeId'] == first_life and accepted[-1]['lifeId'] == life
    checks, faults, handoffs = {}, {}, []
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(start=before['tile'], end=after['tile'], journal=after['journal'], points=after['questPoints'])
    if 'I01' in case['scenarios']:
        assert before['slots'] == 28-f['slots']
        faults['I01'] = dict(start=before['slots'], final=after['slots'])
    if case['outcome'] == 'block':
        failure = single(events, 'heroes-exit')
        assert code == 1 and case['reason'] in failure['message'] and not native and not trace
        for name in ('heroes-entrana-ready', 'heroes-entrana-boarded', 'heroes-entrana-monk',
                     'heroes-entrana-plank', 'bankDeposit', 'bankWithdraw'):
            assert not named(events, name), name
        assert before['pack'] == after['pack'] and before['worn'] == after['worn']
        if f.get('protected'):
            # The bank must be visited before discovering that no carried item is expendable.
            assert named(events, 'heroes-entrana-banking') and after['tile'][2] == 0 and after['tile'] != SHORE
        else:
            assert before['tile'] == after['tile'] and not named(events, 'heroes-entrana-banking')
        return dict(outcome='block', reason=case['reason'], faults=faults,
                    checks={'blocked': dict(reason=failure['message'], preserved=after)})

    shore(live)
    ready = single(events, 'heroes-entrana-ready')
    assert ready['tick'] <= live['tick'] and pack(ready['state']) == pack(live)
    assert items(ready['state']['equipment']) == items(live['equipment'])
    for item in ice.PROTECTED:
        assert pack(initial)[item] == pack(live)[item]
    queens = queen_proofs(events, native)
    assert len(queens) == int(queen_pair) + (deaths if not f.get('banked') else 0)
    if queen_pair:
        first = queens[0]
        assert first['lifeId'] == first_life and accepted[0]['tick'] <= first['encounter']['kills'][0]['attack']
        checks['handoff-1'] = first
        handoffs.append(dict(step='ice-gloves', tick=first['tick'], evidence=first))
    if deaths and not f['banked']:
        replacement = queens[-1]
        assert replacement['lifeId'] == life != first_life
        assert accepted[-1]['tick'] <= replacement['encounter']['kills'][0]['attack']
    if fault:
        faults.update(entrana_probes.verify(case, initial, live, events, trace))
        if fault == 'stale':
            stale, entry = single(events, 'heroes-stale-probe'), single(events, 'heroes-preflight-result')
            assert stale['ageMs'] >= 2000 and stale['tick'] < entry['tick']
            assert not any(e['kind'] == 'action' for e in events[events.index(stale):events.index(entry)])
            faults['R02']['entry'] = stale
    phases = named(events, 'heroes-entrana')
    assert len(phases) == len(accepted) == len(named(events, 'heroes-entrana-kit-ready'))
    if kit_pair:
        first = ice_handoff(case, initial, events, accepted[0], phases[0])
        checks['handoff-1'] = first
        handoffs.append(dict(step='ice-kit', tick=first['tick'], evidence=first))
    kits, crossings = [], []
    for i, phase in enumerate(phases):
        last = i == len(phases)-1
        stop = len(events) if last else events.index(accepted[i+1])
        segment = events[events.index(phase):stop]
        current_life = phase['lifeId']
        assert accepted[i]['lifeId'] == current_life and accepted[i]['tick'] <= phase['state']['tick']
        if not i and not kit_pair:
            entering = queens[0]['observed'] if queen_pair else initial
            assert pack(phase['state']) == pack(entering)
            if queen_pair:
                assert queens[0]['tick'] <= phase['state']['tick'] and tile(phase['state']) == gloves.WEST
            else:
                assert tile(phase['state']) == before['tile']
        kit = single(segment, 'heroes-entrana-kit-ready')
        prepared = single(segment, 'heroes-entrana-prepared')
        assert phase['state']['tick'] <= kit['tick'] <= prepared['tick']
        assert phase['source'] == prepared['source']
        assert pack(kit['state']) == pack(prepared['state'])
        kits.append(kit_proof(segment[:segment.index(prepared)], kit))
        if kit_pair and not i:
            assert kits[0]['source'] == ('worn' if first['source'] == 'worn' else 'pack')
            assert kit['withdrawn'] == 0
        if deaths and not last:
            assert crossing_frame(prepared, current_life, 'mainland')[2] == 0
            assert not named(segment, 'heroes-entrana-boarded') and not named(segment, 'heroes-entrana-ready')
            continue
        route = voyage(segment, tile(phase['state']), current_life)
        if restart:
            assert route['source'] == ('aboard' if last else 'mainland')
        crossings.append(route)
    assert crossings[-1]['tick'] == ready['tick'] and crossings[-1]['landing'] == SHORE
    if 'I01' in faults:
        faults['I01']['freeSlots'] = kits[-1]['freeSlots']
        if queen_pair:
            deposits = actions(events[:events.index(phases[0])], 'bankDeposit')
            assert len(deposits) == int(f['slots'] == 0) and all(e['item']['id'] == 1925 for e in deposits)
        elif not f['slots']:
            assert any(t['direction'] == 'deposit' for t in kits[0]['transfers'])
    if 'supplyTarget' in case:
        source = case['supplyTarget']['source']
        assert source == f['source'] and case['supplyTarget']['id'] == 1580
        if source in ('queen', 'queen-again'):
            assert queen_pair == (source == 'queen') and kits[-1]['source'] == 'pack'
            assert not items(seed(case)['bank'])[1580]
            proof = dict(queens[-1], source=source)
        elif kit_pair:
            assert source == first['source'] and not deaths
            proof = first
        else:
            assert not queen_pair and not deaths and kits[0]['source'] == source
            assert items(seed(case)['bank'])[1580] == int(source == 'bank')
            proof = kits[0]
        checks['source-' + source] = proof
        checks['required-items'] = dict(id=1580, count=items(live['equipment'])[1580], slot=9)
        faults.setdefault('I02', {}).update(source=source, tick=proof['tick'], equipped=ready['tick'])
    evidence = dict(observed=after, next=ready['next'], kits=kits, crossings=crossings,
                    journal=ready['objectives'], recoveries=queens[int(queen_pair):])
    checks['handoff-' + str(len(case['steps']))] = evidence
    handoffs.append(dict(step='entrana', tick=ready['tick'], evidence=evidence))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def exercise(game, case, initial):
    start(case, initial)
    fault = case['fixture'].get('fault')
    preloads = [HERE / 'stale.ts'] if fault == 'stale' else []
    if fault:
        preloads.append(HERE / 'entrana-faults.ts')
    lite = game.lite
    code = game.start_script(ice.SCRIPT, env=environment(game), preload=preloads).wait()
    events = ice.records(game.directory / 'task.log')
    restart = fault == 'restart'
    if restart:
        assert len(case['steps']) == 1 and code == 143 and lite.poll() is None
        cut = single(events, 'heroes-entrana-fault')
        assert cut['fault'] == 'restart' and not named(events, 'heroes-entrana-ready')
        assert tile(single(events, 'heroes-entrana-boarded')['state']) == DECK
        code = game.start_script(ice.SCRIPT, log='resume.log', env={'RS_HEROES_STOP':'entrana'}).wait()
        resumed = ice.records(game.directory / 'resume.log')
        entry = single(resumed, 'heroes-preflight-result')
        assert entry['tick'] > cut['tick'] and tile(entry['state']) == DECK
        events += resumed
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1 + int(restart)
    lines = (game.directory / 'engine.log').read_text().splitlines()
    def records(prefix):
        return [json.loads(line[len(prefix):]) for line in lines if line.startswith(prefix)]
    result = verify(case, initial, game.state(), events, records('[heroes-entrana] '), records('[heroes-gloves] '), code)
    if restart:
        result['plannedStops'] = {'1': dict(exit=143, interrupted=cut['tick'], resumed=entry['tick'])}
    return result


def reload(game, case, live, reloaded):
    assert saved_stage(game.directory / 'checkpoint.sav') == 1
    inspect = shore if case['outcome'] == 'pass' else lambda state: ice.inspect(state, 1)
    before, saved = inspect(live), inspect(reloaded)
    assert live['questJournal'] == reloaded['questJournal'] and saved['questPoints'] == 55
    assert {k:v for k,v in saved.items() if k != 'prayer'} == {k:v for k,v in before.items() if k != 'prayer'}
    return {'saved-checkpoint': dict(saved, prayerAtExit=before['prayer'])}
