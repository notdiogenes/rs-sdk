"""Cross-check each interrupted monk visit against the private engine and the next life."""
from collections import Counter

from entrana_cases import seed
from ice_death import items, pack
from ice_dialog import single
from ice_lair import named
from rockslide import tile


def active(state):
    assert state['questPoints'] == 55 and dict(state['journal'])['7363'] == 'in-progress'


def dock(row, event):
    state = event['state']
    active(state)
    assert event['tick'] == state['tick'] and state['player']['hp'] > 0 and row['hp'] > 0
    for x, z, plane in (tile(state), (row['x'], row['z'], row['level'])):
        assert plane == 0 and max(abs(x-3047), abs(z-3235)) <= 5
    assert [(i['slot'], i['id'], i['count']) for i in row['equipment']] == [(9, 1580, 1)]
    assert items(state['equipment']) == Counter({1580: 1})
    assert items(row['inventory']) == items(state['inventory']) and len(row['inventory']) < 28
    assert pack(row)[1580] == 1 and not pack(row)[1583]


def replacement(span, life, spawn, back, banked):
    # heroes_entrana verifies the kit dispatch packets and native Queen triplets.
    # Bind those results to the life that actually lost its equipped gloves.
    accepted = single(span, 'heroes-accepted')
    phase = single(span, 'heroes-entrana')
    kit = single(span, 'heroes-entrana-kit-ready')
    prepared = single(span, 'heroes-entrana-prepared')
    assert all(e['lifeId'] == life for e in (accepted, phase, kit, prepared))
    assert accepted['journal'] == 'in-progress' and not pack(accepted['state'])[1580]
    assert accepted['tick'] <= phase['state']['tick'] <= kit['tick'] <= prepared['tick']
    assert pack(kit['state']) == pack(prepared['state']) == pack(back)
    assert kit['itemId'] == 1580
    assert kit['wornSlot'] == 9 and items(kit['state']['equipment'])[1580] == 1 and kit['freeSlots'] >= 1
    equip, = [e for e in named(span, 'heroes-entrana-gear') if e['action'] == 'equip']
    assert (equip['id'], equip['slot'], equip['packBefore'], equip['packAfter']) == (1580, 9, 1, 0)
    assert equip['tick'] <= kit['tick']
    stock, final = items(spawn['bank']), items(back['bank'])
    takes = [e for e in named(span, 'heroes-entrana-bank') if e['direction'] == 'withdraw']
    if banked:
        assert not named(span, 'heroes-ice-queen-defeat') and not named(span, 'heroes-ice-gloves-received')
        assert kit['source'] == 'bank' and kit['withdrawn'] == 1 and not pack(phase['state'])[1580]
        take, = takes
        assert (take['id'], take['count'], take['packBefore'], take['packAfter']) == (1580, 1, 0, 1)
        assert stock == final + Counter({1580: 1})
        assert take['bankBefore'] == stock[1580] and take['bankAfter'] == final[1580]
        packet, = [e for e in named(span, 'bankWithdraw') if e['kind'] == 'action' and e['outcome'] == 'dispatched']
        assert packet['parameters']['amount'] == 1
        assert phase['state']['tick'] <= packet['before']['tick'] < take['tick'] <= equip['tick']
        return dict(source='bank', before=stock[1580], after=final[1580], acquired=1,
                    dispatch=packet['before']['tick'], tick=take['tick'], equipped=equip['tick'])

    assert not takes and not stock[1580] and not final[1580] and kit['source'] == 'pack' and not kit['withdrawn']
    defeat = single(span, 'heroes-ice-queen-defeat')
    gain = single(span, 'heroes-ice-gloves-received')
    ready = single(span, 'heroes-ice-gloves-ready')
    assert defeat['lifeId'] == gain['lifeId'] == ready['lifeId'] == life
    assert defeat['npcId'] == 795 and defeat['index'] == gain['index']
    assert accepted['tick'] <= defeat['attackTick'] <= defeat['killTick'] <= defeat['tick'] <= gain['tick']
    assert gain['tick'] <= ready['tick'] <= phase['state']['tick'] <= equip['tick']
    assert (gain['itemId'], gain['before'], gain['after']) == (1580, 0, 1)
    assert not pack(defeat['state'])[1580] and pack(gain['state'])[1580] == pack(phase['state'])[1580] == 1
    assert ready['next'] == 'entrana' and ready['source'] == gain['source'] == 'queen'
    return dict(source='queen-again', before=0, after=1, acquired=1, defeat=defeat['killTick'],
                tick=gain['tick'], equipped=equip['tick'])


def verify_deaths(case, initial, live, events, trace):
    f = case['fixture']
    n, banked, skull = f['deaths'], f['banked'], f['skull']
    assert f['fault'] == 'death' and n in (1, 2)
    assert initial['questJournal'] == live['questJournal'] and initial['questJournal']['7363'] == 'in-progress'
    assert initial['questPoints'] == live['questPoints'] == 55
    assert [r['event'] for r in trace] == ['death', 'zero-hp', 'respawn'] * n + ['return']
    assert all(r['stage'] == 1 and r['qp'] == 55 and r['level'] == 0 for r in trace)
    probes, died, revived = (named(events, name) for name in
                             ('heroes-entrana-fault', 'heroes-death', 'heroes-respawn'))
    assert len(probes) == len(died) == len(revived) == n
    sent = next(e for e in named(events, 'heroes-entrana-monk') if e['success'])
    assert sent['id'] == 657 and sent['optionIndex'] == 1 and sent['lifeId'] == live['player']['lifeId']
    assert trace[-1]['life'] == n + 1 and not trace[-1]['skulled']
    dock(trace[-1], sent)
    opening = items(seed(case)['bank'])
    assert opening[1580] == (n if banked else 0)
    life = initial['player']['lifeId']
    seen, proof = {life}, []
    for i, (probe, old, new) in enumerate(zip(probes, died, revived)):
        hit, zero, spawn, back = trace[3*i:3*i+4]
        assert hit['life'] == zero['life'] == spawn['life'] == probe['attempt'] == i + 1
        assert hit['tick'] == zero['tick'] < spawn['tick'] < back['tick']
        assert hit['skulled'] == zero['skulled'] == probe['skull'] == skull and not spawn['skulled']
        assert probe['fault'] == 'death' and not probe['dispatched'] and probe['id'] == 657 and probe['option'] == 1
        dock(hit, probe)
        assert zero['hp'] == 0 and spawn['hp'] > 0 and not spawn['equipment']
        assert all(hit[key] == zero[key] for key in ('x', 'z', 'inventory', 'equipment'))
        assert hit['bank'] == zero['bank'] == spawn['bank'] and not items(hit['bank'])[1583]
        if i == 0:
            # A paired run deposits its original mining tool before the first monk search.
            for deposit in named(events[:events.index(probe)], 'heroes-entrana-bank'):
                assert deposit['direction'] == 'deposit'
                opening[deposit['id']] += deposit['count']
            assert items(hit['bank']) == opening
        kept, lost = pack(spawn), pack(hit) - pack(spawn)
        assert kept == (Counter() if skull else Counter({379: 3}))
        assert kept + lost == pack(hit) and lost[1580] == 1
        assert max(abs(spawn['x']-3221), abs(spawn['z']-3218)) <= 2

        assert probe['lifeId'] == old['lifeId'] == new['previousLife'] == life
        assert new['lifeId'] not in seen
        life = new['lifeId']
        seen.add(life)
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
        recovery = replacement(span, life, spawn, back, banked)
        assert b['tick'] <= recovery['tick'] <= recovery['equipped'] <= stop['tick']
        proof.append(dict(lifeId=life, previousLife=old['lifeId'], lost=dict(lost), kept=dict(kept),
                          fault=probe['tick'], died=a['tick'], respawn=b['tick'], returned=stop['tick'],
                          itemId=1580, **recovery))
    assert life == live['player']['lifeId'] and items(live['equipment'])[1580] == 1
    return dict(C01=dict(engine=trace, controllerInvocations=1, lives=[initial['player']['lifeId'],
                         *(p['lifeId'] for p in proof)]), I02=dict(banked=banked, replacements=proof))
