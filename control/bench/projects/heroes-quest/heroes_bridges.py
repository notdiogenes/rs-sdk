"""Verify the first gang assignment in the same session as the eel handoff."""
import json
import secrets

import black_arm_solo as black
from bridge_cases import COOK, GANGS, KIT, STEPS, seed
import gang_solo as phoenix
import heroes_eel as eel
import heroes_eel_finish as finish
import ice_bench as ice
from ice_dialog import single, verify_journal
from ice_lair import named
from rockslide import tile
from world import saved_stage

pack = phoenix.pack


def create_game(case, *args):
    seed(case)  # Reject pending scenarios before launching the observer.
    game = eel.EelGame(*args)
    game.case = case
    return game


def rod_handoff(case, events, ready, trace):
    """Check the first life and the actual native exchange before the first cast."""
    phase = single(events, 'heroes-eel-rod')
    start = phase['state']
    accepted = single(events, 'heroes-accepted')
    life = accepted['lifeId']
    end = finish.active(ready, life)
    assert events.index(accepted) < events.index(phase) < events.index(ready)
    assert accepted['tick'] <= start['tick'] <= ready['tick']
    assert ready['next'] == finish.FISH and ready['itemId'] == 1585 and ready['count'] == pack(end)[1585] == 1
    assert ready['baitSource'] == 'held' and ready['bait'] == pack(start)[313] == pack(end)[313] >= 1
    assert not end['dialog'] and end['modal'] == -1
    assert tile(start) == tile(end) == case['fixture']['start']
    assert pack(trace[0]) == pack(start) == pack(accepted['state'])
    assert all(eel.items(s['equipment']) == {1540: 1} for s in (start, end))
    assert not any(named(events, name) for name in ('heroes-eel-bank', 'heroes-eel-withdraw', 'heroes-eel-cast'))
    proof = dict(tick=ready['tick'], lifeId=life, next=ready['next'], observed=end,
                 itemId=1585, count=1, source=ready['source'], bait=ready['bait'])
    if case['fixture'].get('source') == 'held':
        assert ready['source'] == 'held' and pack(start) == pack(end)
        assert not named(events, 'heroes-eel-recipe') and not eel.ferry.actions(events, 'useItemOnItem')
    else:
        assert ready['source'] == 'coat' and not pack(start)[1585]
        after = trace[1]
        assert trace[0]['tick'] < after['tick'] and trace[0]['equipment'] == after['equipment']
        assert not after['bank'] and pack(after) == pack(end)
        assert [after['x'], after['z'], after['level']] == tile(end) and after['hp'] > 0
        effect, = eel.recipes(case, events[events.index(phase):], trace[:2])
        assert effect['source'] == 'coat' and effect['before'] == [1, 1, 0, 0]
        assert effect['after'] == [0, 0, 1, 1] and start['tick'] <= effect['dispatch'] < effect['tick'] <= ready['tick']
        assert single(events, 'heroes-eel-recipe')['lifeId'] == life
        proof.update(effect=effect)
    return proof


def stock(case, initial, live, trace):
    """Require an actual stage transition with the right stock on both sides."""
    first, gang = case['steps']
    stage = GANGS[gang][3]
    cfg = seed(case)
    assert eel.state(initial)['tile'] == case['fixture']['start']
    assert pack(initial) == eel.items(cfg['inventory']) and not initial['equipment']
    assert pack(initial)[1583] == 1 and cfg['varps'][188] == 1
    assert initial['questJournal'] == live['questJournal']
    assert initial['player']['name'] == live['player']['name']
    assert initial['player']['lifeId'] == live['player']['lifeId']
    after = phoenix.inspect(live, stage)
    expected = pack(initial)
    if first == COOK:
        assert expected[2148] == 1 and not expected[2149]
        del expected[2148]
        expected[2149] = 1
    assert expected == pack(live) and not live['equipment']
    # The local observer emits one row on stock or varp changes. No
    # purchases, banking, death, or additional quest changes on this path.
    stages = [1, 1, stage] if first == COOK else [1, stage]
    assert [r['stage'] for r in trace] == stages
    assert pack(trace[0]) == pack(initial)
    assert all(pack(r) == expected for r in trace[1:])
    assert all(a['tick'] < b['tick'] for a, b in zip(trace, trace[1:]))
    for r in trace:
        assert r['event'] == 'stock' and r['life'] == 1 and r['hp'] > 0 and r['qp'] == 55
        assert not r['bank'] and not r['equipment'] and r['level'] == 0
    return after


def page_read(events, text, tick):
    # Use stream positions. Successive reads may have identical contents.
    clicks = [n for n, e in enumerate(events) if e['name'] == 'clickComponent' and
              e['kind'] == 'action' and e['outcome'] == 'dispatched' and e['parameters']['componentId'] == 7363]
    reads = [n for n, e in enumerate(events) if e['name'] == 'quest-journal-read']
    assert clicks and reads and clicks[-1] < reads[-1]
    read = events[reads[-1]]
    assert read['component'] == 7363 and read['status'] == 'in-progress' and read['outcome'] == 'complete'
    assert read['tail'] == text[-400:] and events[clicks[-1]]['before']['tick'] <= tick


def objective(first, gang, events, trace, life):
    kit = single(events, 'heroes-eel-kit-ready')
    entering = single(events, 'heroes-eel-kit')
    assert entering['lifeId'] == kit['lifeId'] == life
    segment = events[events.index(entering):events.index(kit)+1]
    proof = eel.handoff(KIT, kit, segment, None, [])
    assert proof['source'] == 'held' and proof['count'] == 1
    assert proof['itemId'] == (2148 if first == COOK else 2149)
    assert pack(entering['state']) == pack(kit['state']) == pack(trace[0])
    page_read(segment, kit['objectives'], kit['tick'])
    receipts = finish.exchanges(events, trace)
    if first == COOK:
        assert proof['next'] == COOK and len(receipts) == 1
        phase = single(events, 'heroes-eel-cook')
        end = single(events, 'heroes-eel-cook-ready')
        assert events.index(kit) < events.index(phase) < events.index(end)
        assert phase['lifeId'] == end['lifeId'] == life and kit['tick'] <= phase['tick']
        assert pack(phase['state']) == pack(kit['state']) and tile(phase['state']) == tile(kit['state'])
        segment = events[events.index(phase):events.index(end)+1]
        proof = finish.finish(COOK, segment, end, receipts, gang)
        assert proof['source'] == 'range' and proof['effect']['native'] == trace[1]['tick']
        page_read(segment, end['page'], end['tick'])
    else:
        assert not receipts and not named(events, 'heroes-eel-cook')
        end = kit
    assert proof['next'] == gang and pack(proof['observed']) == pack(trace[-1])
    return end, proof


def assignment(gang, span, prior, live, partner):
    """Cross-check the live handoff with the route decision and both pages."""
    life = prior['lifeId']
    _, _, successor, stage = GANGS[gang]
    route = single(span, 'heroes-gang-route')
    begin = single(span, 'heroes-' + gang)
    ready = single(span, 'heroes-' + gang + '-ready')
    assert span.index(route) < span.index(begin) < span.index(ready)
    assert route['step'] == gang and route['lifeId'] == life
    assert begin['partner'] == ready['partner'] == partner
    assert partner and partner != live['player']['name'].casefold()
    assert prior['tick'] <= route['state']['tick'] <= begin['state']['tick'] < ready['tick'] <= live['tick']
    for event in (route, begin):
        s = event['state']
        assert tile(s) == tile(prior['observed']) and pack(s) == pack(prior['observed'])
        assert not s['equipment'] and not s['dialog'] and s['modal'] == -1
        assert s['questPoints'] == 55 and dict(s['journal'])['7363'] == 'in-progress'
    assert ready['kind'] == 'milestone' and ready['next'] == successor and ready['stage'] == stage
    end = eel.ferry.frame(ready, life)
    assert not end['equipment'] and not end['dialog'] and end['modal'] == -1
    assert tile(end) == black.tile(live) == [ready['position'][k] for k in ('x', 'z', 'level')]
    assert pack(prior['observed']) == pack(end) == pack(live)
    body = span[span.index(begin):span.index(ready)]
    reads = named(body, 'heroes-gang-journal')
    assert reads[0]['stage'] == 1 and reads[-1]['stage'] == stage
    hint = phoenix.JOURNAL if gang == 'phoenix' else black.PAGES
    assert hint[1].lower() in (prior.get('page') or prior['objectives']).lower()
    previous, seen, tick = 0, 1, begin['state']['tick']
    for n, e in enumerate(body):
        if e['name'] != 'heroes-gang-journal':
            continue
        s = eel.ferry.frame(e, life)
        assert not s['dialog'] and s['modal'] == -1 and pack(s) == pack(end)
        assert e['stage'] in (1, stage) and e['stage'] >= seen and tick <= e['tick'] <= ready['tick']
        assert hint[e['stage']].lower() in e['page'].lower()
        page_read(body[previous:n], e['page'], e['tick'])
        previous, seen, tick = n + 1, e['stage'], e['tick']
    proof = dict(tick=ready['tick'], lifeId=life, next=successor, partner=partner, stage=stage, observed=end,
                 journal=[dict(stage=e['stage'], tick=e['tick'], page=e['page']) for e in reads])
    if gang == 'phoenix':
        assert pack(end)[556] == pack(end)[558] == ready['mind'] == ready['air'] == 55
        assert pack(end)[379] == ready['meals'] == 8
        assert 3235 <= tile(end)[0] <= 3254 and 9760 <= tile(end)[1] <= 9787
        phoenix.crossings(body, [1754], proof)
        phoenix.dialogue(body, proof, gang)
    else:
        assert reads[-1]['page'] == ready['page']
        dialogue = body[body.index(reads[0])+1:body.index(reads[-1])]
        black.talked(dialogue, 642)
        talk = named(dialogue, 'heroes-black-arm-talk')[-1]
        assert talk['id'] == 642 and talk['success'] and talk['lifeId'] == life
        packet = phoenix.talk_packet(dialogue[:dialogue.index(talk)], 642, talk['index'])
        assert reads[0]['tick'] <= talk['tick'] <= packet['before']['tick'] < reads[-1]['tick']
        rank = 'is there any way i can get the rank of master thief?'
        options = phoenix.dispatched(dialogue[dialogue.index(packet)+1:], 'clickDialogOption')
        choice, = [e for e in options if e.get('option', '').lower() == rank]
        proof.update(talk=packet, choice=choice['option'])
    return proof


def verify(case, initial, live, events, trace, code, partner):
    assert code == 0 and not any(named(events, k) for k in ('heroes-exit', 'heroes-death', 'heroes-respawn'))
    after = stock(case, initial, live, trace)
    first, gang = case['steps']
    accepted, = verify_journal(events, 1, initial)
    life = initial['player']['lifeId']
    assert accepted['lifeId'] == life
    assert events.index(accepted) < events.index(single(events, 'heroes-eel-kit'))
    end, one = objective(first, gang, events, trace, life)
    assert accepted['tick'] <= one['tick']
    two = assignment(gang, events[events.index(end)+1:], one, live, partner)
    two['engine'] = trace
    checks = {'handoff-1': one, 'handoff-2': two}
    faults = {}
    if 'supplyTarget' in case:
        target = case['supplyTarget']
        item, source = target['id'], target['source']
        count = pack(live)[item]
        assert count == target['count'] == pack(one['observed'])[item] == pack(two['observed'])[item]
        if source == 'held':
            assert pack(initial)[item] == count and all(pack(row)[item] == count for row in trace)
            evidence = dict(id=item, source=source, count=count, tick=initial['tick'])
        else:
            assert item == 2149 and source == 'range' and not pack(initial)[item] and pack(initial)[2148] == 1
            assert one['source'] == source and not pack(live)[2148]
            evidence = dict(one['effect'], id=item, count=count)
        checks['source-' + source] = evidence
        checks['required-items'] = dict(id=item, count=count, tick=two['tick'])
        faults['I02'] = dict(opening=pack(initial)[item], bank=0, source=source, tick=evidence['tick'])
    if case['fixture']['alternate']:
        faults['Q01'] = dict(start=case['fixture']['start'], end=after['tile'], next=two['next'], stage=two['stage'])
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=k, tick=p['tick'], evidence=p) for k, p in ((first, one), (gang, two))])


def exercise(game, case, initial):
    if case['steps'] == [eel.ROD, finish.FISH]:
        return finish.exercise(game, case, initial)
    partner = ('ba' if case['steps'][-1] == 'phoenix' else 'ph') + game.account[2:]
    env = dict(eel.environment(game), RS_ACTIVITY_HEROES_PARTNER=partner, RS_ACTIVITY_HEROES_RUN=secrets.token_hex(16))
    lite = game.lite
    code = game.start_script(ice.SCRIPT, env=env).wait()
    assert game.lite is lite and lite.poll() is None and len(game.scripts) == 1
    events = ice.records(game.directory / 'task.log')
    prefix = '[heroes-eel] '
    trace = [json.loads(line[len(prefix):]) for line in (game.directory / 'engine.log').read_text().splitlines()
             if line.startswith(prefix)]
    return verify(case, initial, game.state(), events, trace, code, partner)


def reload(game, case, live, reloaded):
    if case['steps'] == [eel.ROD, finish.FISH]:
        return finish.reload(game, case, live, reloaded)
    stage = GANGS[case['steps'][-1]][3]
    assert saved_stage(game.directory / 'checkpoint.sav') == stage
    assert live['questJournal'] == reloaded['questJournal'] and live['player']['name'] == reloaded['player']['name']
    before, saved = phoenix.inspect(live, stage), phoenix.inspect(reloaded, stage)
    assert {k: v for k, v in before.items() if k != 'prayer'} == {k: v for k, v in saved.items() if k != 'prayer'}
    return {'saved-checkpoint': dict(saved, prayerAtExit=before['prayer'])}
