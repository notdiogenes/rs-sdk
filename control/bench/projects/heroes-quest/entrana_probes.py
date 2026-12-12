"""Prove observed interruptions separately from the completed voyage and save."""
from entrana_death_check import verify_deaths
from ice_dialog import single
from ice_lair import named


def verify(case, initial, live, events, trace):
    mode = case['fixture']['fault']
    if mode == 'death':
        return verify_deaths(case, initial, live, events, trace)
    assert not trace
    fault = single(events, 'heroes-entrana-fault')
    assert fault['fault'] == mode and not fault['dispatched']
    life = initial['player']['lifeId']
    assert fault['lifeId'] == life == live['player']['lifeId']
    assert fault['state']['tick'] == fault['tick'] and fault['state']['player']['hp'] > 0
    assert [str(7363), 'in-progress'] in fault['state']['journal']
    assert fault['state']['questPoints'] == 55
    rest = events[events.index(fault)+1:]
    ready = single(rest, 'heroes-entrana-ready')
    assert ready['tick'] > fault['tick']
    dispatched = [e for e in rest if e['kind'] == 'action' and e['outcome'] == 'dispatched']
    proof = dict(fault=fault, completed=ready['tick'])
    if mode in ('target', 'zero', 'rejected'):
        assert fault['id'] == 657
        packet = next(e for e in dispatched if e['name'] == 'talkToNpc' and (e.get('target') or {}).get('id') == 657)
        assert packet['before']['tick'] > fault['tick']
        proof.update(retry=packet['before']['tick'], index=packet['parameters']['npcIndex'])
        if mode == 'target':
            fresh = single(rest, 'heroes-entrana-target-restored')
            assert fault['index'] in fault['hidden'] and fresh['id'] == 657 and fresh['lifeId'] == life
            assert fault['tick'] < fresh['tick'] <= proof['retry'] and rest.index(fresh) < rest.index(packet)
            return {'T01': dict(proof, restored=fresh['tick'])}
        missed = named(rest, 'heroes-entrana-monk')[0]
        assert missed['tick'] == fault['tick'] and missed['index'] == fault['index']
        assert rest.index(missed) < rest.index(packet)
        assert fault['success'] == missed['success'] == (mode == 'zero')
        return {'A01': proof}
    if mode == 'dialog':
        retry = named(rest, 'quest-dialogue-click-retry')[0]
        assert retry['reason'] == fault['reason'] == 'stale_dialog' and retry['pageId'] == fault['pageId']
        choice = next(e for e in dispatched if e['name'] == 'clickDialogOption'
                      and e.get('option') == fault['text'])
        assert rest.index(retry) < rest.index(choice) and fault['tick'] < choice['before']['tick']
        return {'D01': dict(proof, choice=choice['before']['tick'])}
    assert (fault['x'], fault['z'], fault['id'], fault['option']) == (2834, 3333, 2415, 1)
    p = fault['state']['player']
    assert (p['x'], p['z'], p['plane']) == (2834, 3331, 1)
    plank, = [e for e in dispatched if e['name'] == 'interactLoc' and e['parameters']['locId'] == 2415]
    crossing = plank['before']['tick']
    assert fault['tick'] < crossing < ready['tick']
    proof.update(crossing=crossing)
    if mode == 'restart':
        resumed = single(rest, 'heroes-preflight-result')
        assert fault['signal'] == 'SIGTERM' and fault['tick'] < resumed['tick'] <= crossing
        assert not any(e['name'] == 'talkToNpc' and (e.get('target') or {}).get('id') == 657 for e in dispatched)
        return {'R01': dict(proof, resumed=resumed['tick'])}
    if mode == 'stale':
        fresh = single(rest, 'heroes-entrana-fresh')
        assert fresh['lifeId'] == life and fault['ageMs'] >= 2000
        assert fault['tick'] < fresh['tick'] <= crossing
        assert not any(e['kind'] == 'action' for e in rest[:rest.index(fresh)])
        return {'R02': dict(proof, fresh=fresh['tick'])}
    assert mode == 'plank' and fault['success']
    missed, sent = named(rest, 'heroes-entrana-plank')
    assert missed['tick'] == fault['tick'] and missed['success'] and sent['tick'] == crossing
    assert rest.index(missed) < rest.index(plank) < rest.index(sent)
    return {'N01': proof, 'N02': dict(stationary=missed['tick'], crossing=crossing)}
