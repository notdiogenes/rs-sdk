"""Ice-kit life recovery. Observe real loss, replacement and return on one LocalGame."""
from collections import Counter
import json

from heroes_seeds import make_seed


def cases():
    # A second loss after a full reconstruction tests that the controller re-arms.
    variants = [
        ('partial-bank', 'phoenix', 1, False, True, True),
        ('partial-empty', 'black-arm', 1, False, False, False),
        ('total-bank', 'black-arm', 2, True, True, True),
        ('total-empty', 'phoenix', 1, True, False, True),
    ]
    return [dict(id='ice-death-' + name, outcome='pass', dimensions={'gang': [gang]},
                 fixture=dict(group='death', deaths=n, skull=skull, banked=banked, worn=worn),
                 checks=['handoff-1'], reloadChecks=['saved-checkpoint'], scenarios=['C01', 'I02'])
            for name, gang, n, skull, banked, worn in variants]


def ice_seed(case):
    f = case['fixture']
    cfg = make_seed(case['values']['gang'])
    cfg['varps'][188] = int(case['steps'][0] != 'accept')
    if case['steps'] == ['rockslide']:
        cfg['position'] = dict(x=2837, z=3517, level=0)
    cfg['inventory'] = [dict(id=379, count=1) for _ in range(8)]
    if f['worn']:
        cfg['equipment'] = [dict(id=1275, count=1, slot=3)]
    else:
        cfg['inventory'].append(dict(id=1275, count=1))
    if f['banked']:
        # player/scripts/death.rs2 keeps the three priciest objects unless skulled.
        cfg['bank'] = [dict(id=379, count=f['deaths'] * (8 if f['skull'] else 6))]
        if f['skull']:
            cfg['bank'].append(dict(id=1275, count=f['deaths']))
    return cfg


def ice_env(case, account):
    f = case['fixture']
    assert f['group'] == 'death' and f['deaths'] in (1, 2)
    return dict(HEROES_DEATH_ACTOR=account, HEROES_DEATH_COUNT=str(f['deaths']),
                HEROES_DEATH_SKULL='1' if f['skull'] else '0')


def items(rows):
    result = Counter()
    for row in rows:
        result[row['id']] += row.get('count', 1)
    return result


def pack(state):
    return items(state['inventory']) + items(state['equipment'])


def near_slide(p):
    return p['level'] == 0 and max(abs(p['x'] - 2837), abs(p['z'] - 3517)) <= 12


def verify_ice_death(game, case, initial, events, live):
    f = case['fixture']
    n = f['deaths']
    seed = ice_seed(case)
    assert len(game.scripts) == 1 and game.scripts[0][0].name == 'heroes-quest.ts'
    prefix = '[ice-death] '
    trace = [json.loads(row[len(prefix):]) for row in (game.directory / 'engine.log').read_text().splitlines()
             if row.startswith(prefix)]
    assert [v['event'] for v in trace] == ['entry'] + ['death', 'zero-hp', 'respawn', 'return'] * n + ['ready']
    assert all(v['stage'] == 1 and v['qp'] == 55 for v in trace)
    for key in ('inventory', 'equipment', 'bank'):
        assert items(trace[0][key]) == items(seed[key])
        if key != 'bank':
            assert items(initial[key]) == items(seed[key])
    ready = trace[-1]
    lair = case['steps'][-1] == 'ice-lair'
    target = [2849, 3513, 0] if lair else [2837, 3517, 0]
    assert [ready[k] for k in ('x', 'z', 'level')] == target
    assert ready['hp'] > 0 and ready['mining'] >= 50 and ready['prayer'] >= (1 if lair else 43)
    assert pack(ready) == pack(live) and not ready['skulled']
    milestones = [e for e in events if e['name'] in ('heroes-death', 'heroes-respawn', 'heroes-ice-kit-ready')]
    crossing = case['steps'][-1] == 'rockslide'
    if crossing or lair:
        # Standalone lair starts east with the kit already confirmed. Each
        # revival must still restore the west kit before attempting the ladder.
        first = [] if case['steps'] == ['ice-lair'] else ['heroes-ice-kit-ready']
        assert [e['name'] for e in milestones] == first + ['heroes-death', 'heroes-respawn', 'heroes-ice-kit-ready'] * n
        milestones = [e for e in milestones[:-1] if e['name'] != 'heroes-ice-kit-ready'] + milestones[-1:]
    assert [e['name'] for e in milestones] == ['heroes-death', 'heroes-respawn'] * n + ['heroes-ice-kit-ready']
    final = milestones[-1]
    assert final['next'] == 'rockslide' and final['meals'] >= 8 and final['freeSlots'] > 0
    assert pack(final['state']) == pack(live) and pack(ready)[final['pickaxe']] == 1
    assert live['questJournal']['7363'] == 'in-progress' and live['questPoints'] == 55
    assert live['player']['hp'] > 0 and not live['player']['isDead']
    assert final['lifeId'] == live['player']['lifeId']
    life = initial['player']['lifeId']
    deaths, revivals, replacements = [], [], []
    for i in range(n):
        old, zero, new, back = trace[1 + 4*i : 5 + 4*i]
        assert old['attempt'] == zero['attempt'] == new['attempt'] == back['attempt'] == i + 1
        assert old['hp'] > 0 and not zero['hp'] and new['hp'] > 0 and back['hp'] > 0
        assert old['tick'] == zero['tick'] < new['tick'] < back['tick']
        if crossing or lair:
            assert all([v[k] for k in ('x', 'z', 'level')] == target for v in (old, back))
        else:
            assert near_slide(old) and near_slide(old['destination']) and near_slide(back)
        assert new['level'] == 0 and abs(new['x'] - 3221) <= 2 and abs(new['z'] - 3218) <= 2
        assert old['skulled'] == zero['skulled'] == f['skull'] and not new['skulled']
        assert pack(old) == pack(zero) == Counter({1275: 1, 379: 8})
        kept = Counter() if f['skull'] else Counter({1275: 1, 379: 2})
        assert items(new['inventory']) == kept and not new['equipment']
        lost = pack(old) - kept
        bank = items(new['bank'])
        assert bank == items(old['bank']) == items(zero['bank'])
        if f['banked']:
            assert items(back['bank']) + lost == bank and pack(back) == pack(old)
        else:
            assert not bank

        death, revival, following = milestones[2*i : 2*i + 3]
        a, b = death['state'], revival['state']
        assert death['lifeId'] == life == revival['previousLife'] != revival['lifeId']
        life = revival['lifeId']
        assert following['lifeId'] == life
        assert a['tick'] < b['tick'] < following['state']['tick']
        assert a['player']['hp'] == 0 and b['player']['hp'] > 0
        assert [b['player'][k] for k in ('x', 'z', 'plane')] == [new[k] for k in ('x', 'z', 'level')]
        assert pack(b) == kept and not b['equipment']
        for e in events:
            if e['kind'] == 'action' and e['outcome'] == 'dispatched':
                assert e['before']['player']['hp'] > 0
                assert not a['tick'] <= e['before']['tick'] < b['tick'], 'Dispatched before revival'
        span = events[events.index(revival) + 1 : events.index(following)]
        assert any(e['name'] == 'quest-journal-read' and e['component'] == 7363 and
                   e['status'] == 'in-progress' and e['outcome'] == 'complete' for e in span)
        pick = next(e for e in span if e['name'] == 'requirement-satisfied' and e['goal'] == 'pickaxe')
        meals = next(e for e in span if e['name'] == 'quest-meal-loadout' and e['remaining'] == 0)
        assert pick['carried'] or pick['equipped']
        assert pack(back)[pick['itemId']] == 1
        assert meals['before'] == kept[379] and meals['target'] == 8 and meals['carried'] >= 8
        sources = []
        for e in span:
            if e['name'] != 'requirement-source-outcome' or e['goal'] not in ('food', 'pickaxe') or e['acquired'] <= 0:
                continue
            assert e['after'] - e['before'] == e['acquired']
            assert b['tick'] <= e['state']['tick'] <= e['resultState']['tick'] < following['state']['tick']
            sources.append({k: e[k] for k in ('goal', 'itemId', 'source', 'before', 'after', 'acquired') if k in e})
        assert sum(r['acquired'] for r in sources if r['goal'] == 'food') >= lost[379]
        if f['skull']:
            assert any(r['goal'] == 'pickaxe' and r['itemId'] == pick['itemId'] for r in sources)
        else:
            assert pick['source'] == 'pack' and pick['itemId'] == 1275
            assert not any(r['goal'] == 'pickaxe' for r in sources)
        assert all((r['source'] == 'bank') == f['banked'] for r in sources)
        deaths.append(dict(tick=a['tick'], lifeId=death['lifeId'], hp=a['player']['hp']))
        revivals.append(dict(tick=b['tick'], lifeId=life, hp=b['player']['hp']))
        replacements.append(dict(lost=dict(lost), retained=dict(kept), sources=sources,
                                 pickaxe=pick['itemId'], meals=meals['carried']))
    return dict(C01=dict(engine=trace, deaths=deaths, revivals=revivals, controllerInvocations=1),
                I02=dict(banked=f['banked'], replacements=replacements))


def verify_ice_reload(case, live, reloaded):
    assert case['fixture']['group'] == 'death'
    for state in (live, reloaded):
        p = state['player']
        assert state['inGame'] and p['hp'] > 0 and not p['isDead']
        expected = [2840, 3516, 0] if case['steps'][-1] == 'rockslide' else [2837, 3517, 0]
        assert [p[k] for k in ('worldX', 'worldZ', 'level')] == expected
        assert state['questJournal']['7363'] == 'in-progress' and state['questPoints'] == 55
    for key in ('inventory', 'equipment'):
        assert items(live[key]) == items(reloaded[key])
    return dict(journal='in-progress', questPoints=55, inventory=dict(items(reloaded['inventory'])),
                equipment=dict(items(reloaded['equipment'])), tile=expected)
