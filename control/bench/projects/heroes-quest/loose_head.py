"""Run the engine's native mining setback once, before QUEST begins."""


def prepare(game, case, initial):
    from pickaxe_cases import verify_pickaxe_initial, HEADS
    f = case['fixture']
    item = f['itemId']
    assert case['steps'] == ['ice-kit'] and f['source'] == 'lost-head' and item in HEADS
    assert not f['bank'] and all(i['id'] != item for i in f['inventory'])
    assert sum(i['count'] for i in initial['inventory'] if i['id'] == f['target']) == 1
    (game.directory / 'release-head').touch(exist_ok=False)
    state = game.wait_for_state(lambda s: any(i['id'] == 466 for i in s['inventory']))
    assert initial['tick'] <= state['tick'] and initial['player']['lifeId'] == state['player']['lifeId']
    verify_pickaxe_initial(case, state)
    return state


def verify(item, tool, trace, take, pickup, gain, start):
    assert [e['event'] for e in trace] == ['intact','landed','recovered']
    a, b, c = trace
    assert all(e['itemId'] == item and e['tool'] == tool for e in trace)
    assert [(e['fixed'], e['handle'], e['head']) for e in trace] == [(1,0,0),(0,1,0),(0,1,1)]
    assert a['tick'] < b['tick'] < c['tick'] and a['x'] == b['x'] == 2807 and a['z'] == b['z'] == 3441
    assert c['ground'] == b['ground'] and pickup['itemId'] == item == take['parameters']['itemId']
    assert pickup['level'] == 0 and pickup['received'] == 1
    x, z = b['ground']['x'], b['ground']['z']
    assert 1 <= max(abs(x-2807),abs(z-3441)) <= 7
    assert all((e['x'], e['z']) == (x,z) for e in (take['parameters'], pickup))
    assert start <= gain['state']['tick'] <= take['before']['tick'] <= take['after']['tick'] <= gain['resultState']['tick']
    return dict(event=trace, take=take, observed=pickup)
