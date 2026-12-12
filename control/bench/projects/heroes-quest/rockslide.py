"""J1 slide crossing. Compare the live controller, SDK dispatch, exact landing and saved kit."""
from pathlib import Path
import ice_bench as ice
import ice_death
import ice_dialog
from heroes_seeds import make_seed

HERE = Path(__file__).resolve().parent
STEPS = (['rockslide'], ['ice-kit', 'rockslide'])
WEST, EAST = [2837, 3517, 0], [2840, 3516, 0]
MINE = dict(x=2838, z=3517, locId=2634, optionIndex=2)


def seed(case):
    assert case['steps'] in STEPS
    f = case['fixture']
    if f['group'] == 'death':
        return ice_death.ice_seed(case)
    assert f['group'] == 'slide'
    data = make_seed(case['values']['gang'])
    data['varps'][188] = 1
    if case['steps'] == ['rockslide']:
        data['position'] = dict(zip(('x', 'z', 'level'), EAST if f.get('fault') == 'east' else WEST))
    if f.get('fault') == 'low':
        data['skills']['Mining'] = 49
    pack = [379] * 8 + [2149, 1584]
    if f.get('source') == 'worn':
        data['equipment'] = [dict(id=f['pick'], slot=3, count=1)]
    elif f.get('source') == 'bank':
        data['bank'] = ice.rows([f['pick']])
    else:
        pack.append(f['pick'])
    if 'slots' in f:
        filler = 2149 if f.get('fault') == 'protected' else 1925
        pack += [filler] * (28 - len(pack) - f['slots'])
    data['inventory'] = ice.rows(pack)
    return data


def tile(frame):
    return [frame['player'][key] for key in ('x', 'z', 'plane')]


def start(case, initial):
    data = seed(case)
    observed = ice.inspect(initial, 1)
    assert observed['questPoints'] == 55 and observed['mining'] == data['skills']['Mining']
    assert observed['tile'] == [data['position'][k] for k in ('x', 'z', 'level')]
    assert observed['worn'] == sorted((i['slot'], i['id']) for i in data['equipment'])
    assert ice.inventory(initial['inventory']) == ice.inventory(data['inventory'])
    assert observed['prayer'] == data['skills']['Prayer'] and observed['meals'] == 8
    return observed


def verify_frame(frame, expected, live):
    assert tile(frame) == expected and frame['player']['hp'] > live['player']['maxHp'] * 0.7
    assert frame['questPoints'] == 55 and not frame['dialog'] and frame['modal'] == -1
    assert dict(frame['journal'])['7363'] == 'in-progress'
    for key in ('inventory', 'equipment'):
        assert ice_death.items(frame[key]) == ice.inventory(live[key]), 'Changed kit during crossing'


def verify_ready(event, position, live, observed):
    assert event['position'] == dict(zip(('x', 'z', 'level'), position))
    assert event['lifeId'] == live['player']['lifeId'] and event['tick'] == event['state']['tick'] <= live['tick']
    assert event['pickaxe'] == event['itemId'] == observed['pickaxe'] and event['pickaxe'] in ice.PICKS
    assert event['meals'] == observed['meals'] >= 8 and event['mining'] == observed['mining'] >= 50
    assert event['prayer'] == observed['prayer'] >= live['prayers']['prayerLevel'] >= 43
    assert 0 < event['freeSlots'] == 28 - observed['slots']
    verify_frame(event['state'], position, live)
    return {k: v for k, v in event.items() if k not in ('kind', 'state', 'name')}


def verify(case, initial, live, events, code):
    f = case['fixture']
    fault = f.get('fault')
    before = start(case, initial)
    observed = ice.inspect(live, 1)
    assert observed['questPoints'] == 55 and initial['questJournal'] == live['questJournal']
    if f['group'] != 'death':
        assert initial['player']['lifeId'] == live['player']['lifeId']
        assert not any(e['name'] in ('heroes-death', 'heroes-respawn') for e in events)

    def named(name):
        return [e for e in events if e['name'] == name]

    def one(name):
        return ice_dialog.single(events, name)

    checks, faults, handoffs = {}, {}, []
    entries = named('heroes-preflight-result')
    pages = named('quest-journal-read')
    accepted = named('heroes-accepted')
    # Journal contents repeat across a resume. Compare the stream in order
    # rather than looking up the first equal dictionary for each read.
    cycle = ['heroes-preflight-result', 'quest-journal-read', 'heroes-accepted']
    cycles = 1 + f.get('deaths', 0) + int(fault == 'restart')
    observed_order = [event['name'] for event in events if event['name'] in cycle]
    assert observed_order == cycle * cycles, 'Missing or out-of-order journal confirmation'
    for entry, read, receipt in zip(entries, pages, accepted):
        assert entry['step'] == 'resume' and entry['journal'] == 'in-progress' and entry['questPoints'] == 55
        assert read['component'] == 7363 and read['status'] == 'in-progress' and read['outcome'] == 'complete'
        assert receipt['journal'] == 'in-progress' and initial['tick'] <= entry['tick'] <= receipt['tick']
    actions = [e for e in events if e['kind'] == 'action']
    clicks = [e for e in actions if e['name'] == 'interactLoc' and e['parameters'].get('locId') == 2634]
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(journal=observed['journal'], questPoints=55, before=before['tile'], after=observed['tile'])
    if 'I01' in case['scenarios']:
        assert before['slots'] == 28 - f['slots']
        removed = int(f['slots'] == 0 and fault != 'protected')
        deposits = [e for e in actions if e['name'] == 'bankDeposit']
        assert len(deposits) == removed
        if removed:
            assert deposits[0]['outcome'] == 'dispatched' and deposits[0]['item']['id'] == 1925
        assert observed['slots'] == before['slots'] - removed
        faults['I01'] = dict(before=before['slots'], after=observed['slots'], bankedBuckets=removed)
    if case['outcome'] == 'block':
        assert code == 1 and not clicks and not named('heroes-ice-kit-ready') and not named('heroes-rockslide-ready')
        failure = one('heroes-exit')
        assert case['reason'] in failure['message']
        assert observed['pack'] == before['pack'] and observed['worn'] == before['worn']
        if fault == 'low':
            assert observed == before
        checks['blocked'] = dict(reason=failure['message'], preserved=observed)
        return dict(outcome='block', reason=case['reason'], checks=checks, faults=faults)
    assert code == 0, 'Rockslide controller failed, inspect task.log'
    assert observed['tile'] == EAST and live['player']['hp'] > live['player']['maxHp'] * 0.7
    ready = one('heroes-rockslide-ready')
    proof = verify_ready(ready, EAST, live, observed)
    assert ready['next'] == 'ice-lair' and ready['source'] == ('east' if fault in ('east', 'restart') else 'mine')
    assert accepted[-1]['tick'] <= ready['tick']
    proof['observed'] = observed
    if f['group'] != 'death':
        expected = ice.inventory(initial['inventory']) + ice.inventory(seed(case)['bank'])
        if 'I01' in faults:
            expected[1925] -= faults['I01']['bankedBuckets']
        assert ice.inventory(live['inventory']) == expected and before['worn'] == observed['worn']
    kits = named('heroes-ice-kit-ready')
    assert len(kits) == (0 if fault == 'east' else f.get('deaths', 0) + 1)
    if fault == 'east':
        assert not clicks and not named('heroes-rockslide-mine') and not named('walkTo')
        faults['N01'] = dict(resumed=before['tile'], mineDispatches=0)
    else:
        kit = kits[-1]
        west = verify_ready(kit, WEST, live, observed)
        assert kit['next'] == 'rockslide'
        sent, = clicks
        assert sent['parameters'] == MINE and sent['outcome'] == 'dispatched'
        assert tile(sent['before']) == WEST and kit['tick'] <= sent['before']['tick'] < ready['tick']
        assert events.index(kit) < events.index(sent) < events.index(ready)
        proof['mine'] = dict(**MINE, tick=sent['before']['tick'], fromTile=WEST)
        mines = named('heroes-rockslide-mine')
        assert len(mines) == (0 if fault == 'restart' else 2 if fault in ('zero', 'rejected') else 1)
        for mine in mines:
            assert mine['pickaxe'] == kit['pickaxe'] and mine['lifeId'] == kit['lifeId']
            assert [mine[k] for k in ('id', 'x', 'z', 'level', 'optionIndex')] == [2634, 2838, 3517, 0, 2]
            verify_frame(mine['state'], WEST, live)
        if mines:
            assert mines[-1]['success'] and mines[-1]['tick'] == sent['before']['tick']
        if case['steps'][0] == 'ice-kit':
            checks['handoff-1'] = west
            handoffs.append(dict(step='ice-kit', tick=kit['tick'], evidence=west))
        if 'supplyTarget' in case:
            source = f['source']
            assert kit['source'] == source and kit['pickaxe'] == 1275
            held = [e for e in named('requirement-satisfied') if e.get('goal') == 'pickaxe']
            tool, = held
            assert tool['itemId'] == 1275 and tool['source'] == source and tool['tick'] <= kit['tick']
            assert tool['equipped'] == (source == 'worn') and tool['carried'] == int(source != 'worn')
            origin = dict(source=source, tick=tool['tick'], initial=before['pickaxe'], itemId=1275)
            if source == 'bank':
                assert before['pickaxe'] is None and one('bankWithdraw')['outcome'] == 'dispatched'
                result, = [e for e in named('requirement-source-outcome') if e.get('goal') == 'pickaxe']
                assert result['source'] == 'bank' and result['itemId'] == 1275
                assert result['before'] == result['remaining'] == 0 and result['acquired'] == result['after'] == 1
                origin['withdrawn'] = 1
            else:
                assert before['pickaxe'] == 1275 and not named('bankWithdraw')
            checks['source-' + source] = origin
            checks['required-items'] = dict(id=1275, count=1)
            faults['I02'] = dict(origin, next=ready['next'], retained=ready['pickaxe'])
        if fault in ('zero', 'rejected', 'hidden', 'late', 'stale', 'restart'):
            probe = one('heroes-slide-fault')
            assert probe['fault'] == fault and probe['lifeId'] == kit['lifeId'] and probe['id'] == 2634
            verify_frame(probe['state'], WEST, live)
            if fault in ('late', 'restart'):
                assert probe['dispatched'] and probe['tick'] == sent['before']['tick'] < probe['after']['tick'] <= ready['tick']
                verify_frame(probe['after'], EAST, live)
                proof['delayed'] = probe['after']['tick']
            else:
                assert not probe['dispatched'] and kit['tick'] <= probe['tick'] < sent['before']['tick']
                if fault in ('zero', 'rejected'):
                    again = one('heroes-rockslide-unconfirmed')
                    assert again['fromTick'] == probe['tick'] and again['tick'] == sent['before']['tick']
                    assert mines[0]['success'] == probe['success'] == (fault == 'zero')
                    faults['A01'] = dict(success=probe['success'], initialTick=probe['tick'], retryTick=again['tick'], tile=WEST)
                    if fault == 'zero':
                        faults['N02'] = dict(faults['A01'], landed=EAST)
                elif fault == 'hidden':
                    reset = named('heroes-rockslide-reset')[0]
                    assert probe['tick'] <= reset['tick'] < sent['before']['tick']
                    visible = one('heroes-slide-visible')
                    assert visible['id'] == 2634 and visible['lifeId'] == kit['lifeId']
                    assert reset['tick'] <= visible['tick'] <= sent['before']['tick'] and visible['tick'] > probe['tick']
                    faults['T01'] = dict(hidden=probe['tick'], reset=reset['tick'],
                                         visible=visible['tick'], observed=sent['before']['tick'])
                else:
                    stale, fresh = one('heroes-stale-probe'), one('heroes-slide-fresh')
                    assert stale['tick'] < entries[0]['tick'] and probe['tick'] < fresh['tick'] <= sent['before']['tick']
                    assert not any(e['kind'] == 'action' for e in events[events.index(probe):events.index(fresh)])
                    faults['R02'] = dict(initial=stale, during=probe['tick'], refreshed=fresh['tick'])
        if fault == 'movement':
            missed, gap = one('heroes-ice-fault'), one('heroes-ice-arrival-missing')
            assert not missed['dispatched'] and tile(missed['before']) == tile(gap['state']) != WEST
            assert missed['before']['tick'] <= gap['state']['tick'] < kit['tick']
            faults.update(N01=missed, N02=dict(stopped=tile(gap['state']), recovered=WEST))
    checks['handoff-' + str(len(case['steps']))] = proof
    handoffs.append(dict(step='rockslide', tick=ready['tick'], evidence=proof))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def exercise(game, case, initial):
    start(case, initial)
    f = case['fixture']
    fault = 'death' if f['group'] == 'death' else f.get('fault')
    env = {'RS_HEROES_STOP': 'rockslide'}
    preloads = []
    if fault in ('movement', 'dialog'):
        if fault == 'dialog':
            setup = ice_dialog.prepare(game, case, initial, ice.records)
        env['RS_HEROES_ICE_FAULT'] = fault
        preloads.append(HERE / ('ice-dialog.ts' if fault == 'dialog' else 'ice-faults.ts'))
    elif fault in ('zero', 'rejected', 'hidden', 'late', 'stale', 'restart', 'death'):
        env['RS_HEROES_SLIDE_FAULT'] = fault
        if fault == 'stale':
            preloads.append(HERE / 'stale.ts')
        if fault == 'death':
            env['RS_HEROES_SLIDE_DEATHS'] = str(f['deaths'])
        preloads.append(HERE / 'rockslide-faults.ts')
    lite = game.lite
    code = game.start_script(ice.SCRIPT, env=env, preload=preloads).wait()
    events = ice.records(game.directory / 'task.log')
    if fault == 'restart':
        assert case['steps'] == ['rockslide'] and code == 143 and lite.poll() is None
        cut = ice_dialog.single(events, 'heroes-slide-fault')
        assert cut['signal'] == 'SIGTERM' and cut['dispatched'] and not any(e['name'] == 'heroes-rockslide-ready' for e in events)
        committed = game.state()
        assert ice.inspect(committed, 1)['tile'] == EAST and committed['player']['lifeId'] == cut['lifeId']
        code = game.start_script(ice.SCRIPT, log='resume.log', env={'RS_HEROES_STOP': 'rockslide'}).wait()
        resumed = ice.records(game.directory / 'resume.log')
        entry = ice_dialog.single(resumed, 'heroes-preflight-result')
        assert tile(entry['state']) == EAST and entry['tick'] > cut['after']['tick']
        assert not any(e['name'] in ('heroes-ice-kit-ready', 'walkTo', 'interactLoc') for e in resumed)
        events += resumed
    assert game.lite is lite and lite.poll() is None
    live = game.state()
    result = verify(case, initial, live, events, code)
    if fault == 'restart':
        assert live['inventory'] == committed['inventory'] and live['equipment'] == committed['equipment']
        proof = dict(exit=143, lifeId=cut['lifeId'], landing=cut['after']['tick'], resumed=entry['tick'], repeatedMine=False)
        result['plannedStops'] = {'1': proof}
        result['faults']['R01'] = proof
    if fault == 'dialog':
        result['faults']['D01'] = ice_dialog.verify(game, case, initial, setup, events, live)
    if fault == 'death':
        deaths = [e for e in events if e['name'] == 'heroes-death']
        probes = [e for e in events if e['name'] == 'heroes-slide-fault']
        assert len(deaths) == len(probes) == f['deaths']
        for i, (probe, death) in enumerate(zip(probes, deaths), 1):
            assert probe['attempt'] == i and probe['lifeId'] == death['lifeId'] and not probe['dispatched']
            assert tile(probe['state']) == WEST and probe['tick'] <= death['state']['tick']
        result['faults'].update(ice_death.verify_ice_death(game, case, initial, events, live))
    return result
