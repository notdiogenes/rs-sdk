"""Join each local interruption to its observed effect, new attempt and handoff."""
from collections import Counter

from entrana_death_check import active
from feather_cases import DECK, PORT, seed
from ice_death import items, pack
from ice_dialog import single
from ice_lair import named
from rockslide import tile


def packets(events, name):
    return [e for e in named(events, name) if e['kind'] == 'action' and e['outcome'] == 'dispatched']


def approaches(events, npc):
    name = 'interactNpc' if npc == 139 else 'talkToNpc'
    return [e for e in packets(events, name) if (e.get('target') or {}).get('id') == npc
            and (npc == 658 or e['parameters']['optionIndex'] == 2)]


def interruption(probe, mode, life):
    assert probe['fault'] == mode and probe['dispatched'] is False and probe['lifeId'] == life
    state = probe['state']
    active(state)
    assert state['tick'] == probe['tick'] and state['player']['hp'] > 0
    assert items(state['equipment'])[1580] == 1


def approach(row, probe, npc):
    # The engine polls the fixture marker after the client samples its position.
    # An in-flight walk can advance even when the fixture suppresses the interaction.
    assert row['hp'] > 0 and row['npcId'] == npc and row['index'] == probe['index']
    assert row['worn'] == 1 and row['held'] == int(npc == 658)
    assert pack(row) == pack(probe['state']), 'Inventory changed between the client and native approach samples'
    x, z, level = tile(probe['state'])
    assert level == row['level'] == 0
    assert max(abs(x-row['npcX']), abs(z-row['npcZ'])) <= 16, 'Client sample is outside the native target approach'
    assert max(abs(row['x']-row['npcX']), abs(row['z']-row['npcZ'])) <= 16
    assert [(i['slot'], i['id'], i['count']) for i in row['equipment']] == [(9, 1580, 1)]


def replacement(span, life, spawn, back, npc, stock):
    # The adapter cross-checks the actual withdrawals, Queen drops and voyages.
    # Bind those proofs to the life that lost its gloves or feather.
    accepted = single(span, 'heroes-accepted')
    assert accepted['lifeId'] == life and accepted['journal'] == 'in-progress'
    assert not pack(accepted['state'])[1580] and not pack(accepted['state'])[1583]
    if stock == 1583:
        take = single(span, 'heroes-ice-kit-ready')
        assert take['source'] == 'bank' and take['itemId'] == 1583 and take['lifeId'] == life
        assert items(spawn['bank'])[1583] == items(take['state']['inventory'])[1583] == 1
        assert not named(span, 'heroes-entrana-ready') and not approaches(span, 658)
        return dict(source='bank', itemId=1583, acquired=1, tick=take['tick'])
    kit, shore = single(span, 'heroes-entrana-kit-ready'), single(span, 'heroes-entrana-ready')
    assert kit['lifeId'] == shore['lifeId'] == life and kit['itemId'] == 1580
    assert accepted['tick'] <= kit['tick'] <= shore['tick']
    assert items(shore['state']['equipment'])[1580] == 1 and not pack(shore['state'])[1583]
    assert items(spawn['bank'])[1580] == items(back['bank'])[1580] + int(bool(stock))
    if stock:
        assert stock == 1580 and not named(span, 'heroes-ice-gloves-ready')
        assert kit['source'] == 'bank' and kit['withdrawn'] == 1
        source = 'bank'
    else:
        ready = single(span, 'heroes-ice-gloves-ready')
        assert ready['lifeId'] == life and ready['source'] == 'queen' and kit['source'] == 'pack'
        assert accepted['tick'] <= ready['tick'] <= kit['tick']
        source = 'queen-again'
    result = dict(source=source, itemId=1580, acquired=1, tick=kit['tick'], landing=shore['tick'])
    if npc == 658:
        gained = single(span, 'heroes-fire-feather-ready')
        assert gained['lifeId'] == life and gained['source'] == 'fire-bird'
        assert shore['tick'] <= gained['tick'] and pack(gained['state'])[1583] == 1
        result['feather'] = gained['tick']
    return result


def deaths(case, initial, live, events, trace):
    f = case['fixture']
    n, stock, skull = f['deaths'], f['bankItem'], f['skull']
    npc = 139 if f['fault'] == 'bird-death' else 658
    assert n in (1, 2) and f['banked'] == bool(stock)
    assert stock != 1583 or (npc == 658 and n == 1)
    rows = [r for r in trace if r['event'] in ('death', 'zero-hp', 'respawn', 'return')]
    assert [r['event'] for r in rows] == ['death', 'zero-hp', 'respawn'] * n + ([] if stock == 1583 else ['return'])
    assert all(r['stage'] == 1 and r['qp'] == 55 and r['level'] == 0 for r in rows)
    probes, died, revived = (named(events, name) for name in ('heroes-feather-fault', 'heroes-death', 'heroes-respawn'))
    assert len(probes) == len(died) == len(revived) == n
    if stock == 1583:
        sent = single(events, 'heroes-sarim-ready')
        assert tile(sent['state']) == PORT and not approaches(events, 658) and not named(events, 'heroes-sarim-plank')
    else:
        sent = next(e for e in named(events, 'heroes-fire-bird-attack' if npc == 139 else 'heroes-sarim-monk')
                    if e['success'])
        assert rows[-1]['life'] == n + 1 and not rows[-1]['skulled']
        approach(rows[-1], sent, npc)
    assert sent['lifeId'] == live['player']['lifeId']
    assert items(rows[0]['bank']) == items(seed(case)['bank'])
    lives, proof = [initial['player']['lifeId']], []
    for i, (probe, old, new) in enumerate(zip(probes, died, revived)):
        interruption(probe, f['fault'], lives[-1])
        hit, zero, spawn = rows[3*i:3*i+3]
        back = rows[3*i+3] if stock != 1583 else None
        assert hit['life'] == zero['life'] == spawn['life'] == probe['attempt'] == i + 1
        assert hit['tick'] == zero['tick'] < spawn['tick'] and (not back or spawn['tick'] < back['tick'])
        assert hit['skulled'] == zero['skulled'] == probe['skull'] == skull and not spawn['skulled']
        assert probe['id'] == npc and probe['option'] == (2 if npc == 139 else 1)
        approach(hit, probe, npc)
        assert zero['hp'] == 0 and spawn['hp'] > 0 and not spawn['equipment']
        assert all(hit[key] == zero[key] for key in ('x', 'z', 'inventory', 'equipment'))
        assert hit['bank'] == zero['bank'] == spawn['bank']
        kept, lost = pack(spawn), pack(hit) - pack(spawn)
        assert kept == (Counter() if skull else Counter({379: 3}))
        assert kept + lost == pack(hit) and lost[1580] == 1 and lost[1583] == int(npc == 658)
        assert max(abs(spawn['x']-3221), abs(spawn['z']-3218)) <= 2

        assert old['lifeId'] == new['previousLife'] == lives[-1] and new['lifeId'] not in lives
        lives.append(new['lifeId'])
        a, b = old['state'], new['state']
        active(a)
        active(b)
        assert a['player']['hp'] == 0 and b['player']['hp'] > 0
        assert tile(b) == [spawn['x'], spawn['z'], 0] and pack(b) == kept and not b['equipment']
        stop = probes[i+1] if i+1 < n else sent
        assert events.index(probe) < events.index(old) < events.index(new) < events.index(stop)
        assert probe['tick'] <= a['tick'] < b['tick'] <= stop['tick']
        assert not any(e['kind'] == 'action' and e['outcome'] == 'dispatched' and
                       a['tick'] <= e['before']['tick'] < b['tick'] for e in events)
        span = events[events.index(new)+1:events.index(stop)]
        recovery = replacement(span, new['lifeId'], spawn, back, npc, stock)
        assert b['tick'] <= recovery['tick'] <= stop['tick']
        proof.append(dict(lifeId=new['lifeId'], previousLife=old['lifeId'], lost=dict(lost), kept=dict(kept),
                          clientTile=tile(probe['state']), nativeTile=[hit['x'], hit['z'], hit['level']],
                          fault=probe['tick'], died=a['tick'], respawn=b['tick'], returned=stop['tick'], **recovery))
    assert lives[-1] == live['player']['lifeId'] and items(live['inventory'])[1583] == 1
    return dict(C01=dict(engine=rows, controllerInvocations=1, lives=lives), I02=dict(banked=bool(stock), replacements=proof))


def verify(case, initial, live, events, trace):
    mode = case['fixture']['fault']
    if mode.endswith('-death'):
        return deaths(case, initial, live, events, trace)
    fault = single(events, 'heroes-feather-fault')
    life = initial['player']['lifeId']
    assert live['player']['lifeId'] == life
    interruption(fault, mode, life)
    rest = events[events.index(fault)+1:]
    ready = single(rest, 'heroes-fire-feather-ready' if case['steps'][-1] == 'fire-feather' else 'heroes-sarim-ready')
    tick = fault['tick']
    assert ready['tick'] > tick and ready['lifeId'] == life
    proof = dict(fault=fault, completed=ready['tick'])
    if mode.endswith(('-zero', '-rejected', '-target', '-absent')):
        npc = 139 if mode.startswith('bird') else 658
        assert fault['id'] == npc
        packet = approaches(rest, npc)[0]
        retry = packet['before']['tick']
        assert tick < retry < ready['tick']
        proof.update(retry=retry, index=packet['parameters']['npcIndex'])
        if mode in ('bird-absent', 'return-target'):
            restored = single(rest, 'heroes-feather-restored')
            assert restored['id'] == npc and restored['lifeId'] == life
            assert tick < restored['tick'] <= retry and rest.index(restored) < rest.index(packet)
            proof.update(restored=restored['tick'])
            if mode == 'return-target':
                assert fault['index'] in fault['hidden']
                return dict(T01=proof)
            absent, back, kill = [r for r in trace if r['event'] in ('absent', 'respawned', 'credit')]
            assert [r['event'] for r in (absent, back, kill)] == ['absent', 'respawned', 'credit']
            assert fault['absent'] and absent['duration'] == 70 and absent['tick'] < back['tick'] <= kill['tick']
            assert all(r['npcId'] == 139 and r['index'] == proof['index'] == restored['index'] and
                       r['stage'] == 1 and r['qp'] == 55 and r['worn'] == 1 and not r['held'] and not r['stored']
                       for r in (absent, back, kill))
            return dict(T01=dict(proof, absent=absent, respawned=back), I02=dict(credit=kill, retry=retry))
        missed = named(rest, 'heroes-fire-bird-attack' if npc == 139 else 'heroes-sarim-monk')[0]
        assert fault['attempt'] == 1 and fault['option'] == (2 if npc == 139 else 1)
        assert missed['tick'] == tick and missed['index'] == fault['index'] and missed['lifeId'] == life
        assert rest.index(missed) < rest.index(packet)
        assert fault['success'] == missed['success'] == mode.endswith('-zero')
        return dict(A01=proof)

    if mode.endswith('-dialog'):
        retry = named(rest, 'quest-dialogue-click-retry')[0]
        assert retry['reason'] == fault['reason'] == 'stale_dialog' and retry['pageId'] == fault['pageId']
        assert fault['text'] == ("Yes, I'm ready to go." if mode == 'return-dialog' else "Yes, okay, I'm ready to go.")
        choice = next(e for e in packets(rest, 'clickDialogOption') if e.get('option') == fault['text'])
        assert rest.index(retry) < rest.index(choice) and tick < choice['before']['tick'] < ready['tick']
        return dict(D01=dict(proof, choice=choice['before']['tick']))

    if mode == 'bird-walk':
        assert (fault['x'], fault['z'], fault['tolerance'], fault['success']) == (2847, 3386, 2, True)
        missed, *moves = named(rest, 'heroes-fire-feather-walk')
        assert missed['success'] and tile(missed['state']) == tile(fault['state'])
        action = packets(rest, 'walkTo')[0]
        x, z, plane = tile(moves[-1]['state'])
        assert rest.index(missed) < rest.index(action) < rest.index(moves[-1])
        assert plane == 0 and max(abs(x-2847), abs(z-3386)) <= 2
        assert tick < action['before']['tick'] <= moves[-1]['tick'] < ready['tick']
        return dict(N01=dict(proof, retry=action['before']['tick']),
                    N02=dict(stationary=missed['tick'], arrival=moves[-1]['tick'], tile=[x,z,plane]))

    if mode in ('replace-feather', 'return-loss'):
        after, drop = fault['after'], fault['drop']
        active(after['state'])
        assert after['lifeId'] == life and tick < after['tick'] == after['state']['tick']
        assert fault['itemId'] == 1583 and 0 <= fault['slot'] < 28 and drop['id'] == 1583 and drop['count'] == 1
        assert tile(after['state']) == [drop['x'], drop['z'], 0]
        assert pack(fault['state']) == pack(after['state']) + Counter({1583:1}) and not pack(after['state'])[1583]
        gain = single(rest, 'heroes-fire-feather-received')
        bird = single(rest, 'heroes-fire-feather-ready')
        assert after['tick'] <= approaches(rest, 139)[0]['before']['tick'] < gain['tick'] <= bird['tick']
        assert pack(gain['state'])[1583] == pack(bird['state'])[1583] == 1
        proof.update(lost=after['tick'], replacement=gain['tick'])
        if mode == 'return-loss':
            assert fault['id'] == 658 and fault['option'] == 1 and bird['source'] == 'fire-bird'
            assert bird['tick'] <= approaches(rest, 658)[0]['before']['tick'] < ready['tick']
            return dict(I02=proof)
        assert fault['component'] == 7363 and bird['source'] == 'replace-feather'
        first = single(events[:events.index(fault)], 'heroes-fire-feather-received')
        lost = single(rest, 'heroes-fire-feather-lost')
        expiry = single(rest, 'heroes-feather-expiry')
        missing = single(rest, 'heroes-fire-feather-missing')
        native, = [r for r in trace if r['event'] == 'expired']
        assert native['attempt'] == 2 and not native['active'] and not expiry['dispatched']
        assert first['tick'] <= tick < after['tick'] <= lost['tick'] <= expiry['before']['tick']
        assert expiry['before']['tick'] < expiry['tick'] <= missing['tick'] < gain['tick']
        assert expiry['lifeId'] == expiry['before']['lifeId'] == life and not pack(expiry['state'])[1583]
        assert all(r['itemId'] == 1583 and r['x'] == native['x'] and r['z'] == native['z']
                   for r in (expiry, missing, native))
        assert not packets(rest[:rest.index(missing)], 'pickupItem')
        return dict(I02=dict(proof, first=first['tick'], expired=expiry['tick'], observed=missing['tick']))

    if mode == 'bird-restart':
        gain = single(events[:events.index(fault)], 'heroes-fire-feather-received')
        resumed = single(rest, 'heroes-preflight-result')
        assert fault['signal'] == 'SIGTERM' and fault['component'] == 7363 and fault['itemId'] == 1583
        assert gain['tick'] <= tick < resumed['tick'] <= ready['tick'] and ready['source'] == 'held'
        assert not approaches(rest, 139) and not packets(rest, 'pickupItem')
        assert pack(fault['state']) == pack(ready['state']) and pack(fault['state'])[1583] == 1
        return dict(R01=dict(proof, gained=gain['tick'], resumed=resumed['tick']))

    if mode == 'bird-stale':
        assert fault['id'] == 1583
        action = packets(rest, 'pickupItem')[0]
        assert action['parameters'] == dict(x=fault['x'], z=fault['z'], itemId=1583)
    else:
        assert (fault['x'], fault['z'], fault['id'], fault['option']) == (3048, 3232, 2413, 1)
        assert tile(fault['state']) == DECK and pack(fault['state'])[1583] == 1
        action, = [e for e in packets(rest, 'interactLoc')
                   if e['parameters'] == dict(x=3048, z=3232, locId=2413, optionIndex=1)]
        assert tile(ready['state']) == PORT
    retry = action['before']['tick']
    assert tick < retry < ready['tick']
    proof.update(retry=retry)
    if mode.endswith('-stale'):
        fresh = single(rest, 'heroes-feather-fresh')
        assert fresh['lifeId'] == life and fault['ageMs'] >= 2000
        assert all(fresh[k] == fault[k] for k in ('id', 'x', 'z'))
        assert tick < fresh['tick'] <= retry and rest.index(fresh) < rest.index(action)
        assert not any(e['kind'] == 'action' for e in rest[:rest.index(fresh)])
        return dict(R02=dict(proof, fresh=fresh['tick']))
    if mode == 'return-restart':
        resumed = single(rest, 'heroes-preflight-result')
        assert fault['signal'] == 'SIGTERM' and tick < resumed['tick'] <= retry and not approaches(rest, 658)
        return dict(R01=dict(proof, resumed=resumed['tick']))
    assert mode == 'return-plank' and fault['success']
    missed, sent = named(rest, 'heroes-sarim-plank')
    assert missed['tick'] == tick and missed['success'] and sent['tick'] == retry
    assert rest.index(missed) < rest.index(action) < rest.index(sent)
    assert tile(missed['state']) == tile(sent['state']) == DECK
    return dict(N01=proof, N02=dict(stationary=tick, crossing=retry, landed=ready['tick']))
