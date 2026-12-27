"""Observe the first desert kit on the normal controller and verify the completed save."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import dt_campaign as dt
import dt_terminal as terminal
from suite import require

SCRIPT = 'control/tasks/quests/tourist-trap.ts'
JOURNAL = 7379


def prepare_game(game, case):
    helper, env = terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))
    if shelf := case['fixture'].get('shelf'):
        env['RS_BENCH_SHELF'] = json.dumps(shelf)
    return helper, env


def seed_config(case):
    f = case['fixture']
    gear = dt.items((995, 2000), 1854, 1833, 1835, 1837, 1333, 2347, 1265, *([385] * 6))
    bank = dt.items((995, 3000), (385, 20))
    for item, quantity in [(1823, 2), (2349, 1), (314, 10)]:
        if item == f.get('id'):
            if f['source'] == 'bank':
                bank.extend(dt.items((item, quantity)))
        else:
            gear.extend(dt.items(*([item] * quantity)) if item == 1823 else dt.items((item, quantity)))
    if f.get('source') == 'refill-existing-waterskins':
        gear.extend(dt.items(1831, 1831))
    if f.get('source') == 'smelt':
        gear.extend(dt.items(436, 438))
    return dt.fixture(3303, 3119, gear, bank, dict(Smithing=20, Fletching=10, Thieving=53))


def source_proof(rows, fixture):
    # Snapshot strictly at or before the first Irena interaction. Later replenishment
    # must never compensate for a missing initial requirement.
    idx = next(i for i, e in enumerate(rows) if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 835)
    tick = rows[idx]['before']['tick']
    state = next(e for e in reversed(rows[:idx]) if e['name'] == 'game-snapshot' and e['tick'] <= tick)
    held = dt.counts(state['inventory'] + state['equipment'])
    kit = {i: held[i] for i in (1823, 2349, 314, 1833, 1835, 1837, 2347)}
    require(all(kit[i] == n for i, n in ((1823, 2), (2349, 1), (314, 10), (1833, 1), (1835, 1),
                                        (1837, 1), (2347, 1))), 'Incomplete first Irena kit')
    proof = dict(tick=state['tick'], actionTick=tick, kit=kit)
    if not fixture.get('source'):
        return proof
    item, source = fixture['id'], fixture['source']
    prefix = rows[:idx]
    if source == 'bank':
        acquired = [entry['carried'] for e in prefix if e['name'] == 'quest-bank-loadout'
                    for entry in e.get('supplies', []) if entry['id'] == item and entry.get('carried')]
        require(acquired and acquired[-1] == held[item], 'No verified loadout from bank')
        proof['withdrawn'] = acquired[-1]
    elif item == 2349:
        result = next(e for e in prefix if e['name'] == 'requirement-source-outcome'
                      and e.get('source') == source and e.get('kind') == 'result'
                      and any(n.get('itemId') == item for n in e.get('path', []))
                      and e['outcome'] == 'satisfied' and e['remaining'] == 0)
        proof['satisfiedAt'] = result['after']['tick']
        require(proof['satisfiedAt'] <= tick, 'Bar obtained too late')
    else:
        results = [e for e in prefix if e['name'] == 'requirement-source-outcome' and e.get('itemId') == item]
        result = next(e for e in results if e.get('source') == source and e.get('remaining') == 0)
        proof['acquired'] = result['acquired']
        require(result['after'] == held[item] and result['acquired'] > 0, 'Missing kit acquisition')
        if fixture.get('shelf'):
            before = next(e for e in results[:results.index(result)] if e['source'] == f'shantay-{item}')
            require(before['acquired'] == fixture['shelf'][1] and before['remaining'] > 0
                    and result['acquired'] == before['remaining'], 'Unproven outage or wrong deficit')
            proof['priorPurchase'] = before['acquired']
    return proof


def exercise(game, case, initial):
    dt.check_entry(game, seed_config(case), initial, JOURNAL, 'not-started', 0)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 2)
    proof = source_proof(rows, case['fixture'])
    xp = lambda s: next(i['experience'] for i in s['skills'] if i['name'] == 'Agility')
    require(xp(final) - xp(initial) == 232500, 'Expected two outstanding Agility rewards')
    checks = dict(entry=dict(tick=initial['tick']), clock=terminal.clock(game), observed=proof)
    faults = {}
    if target := case.get('supplyTarget'):
        if shelf := case['fixture'].get('shelf'):
            effects = [json.loads(l.split(' ', 1)[1]) for l in (game.directory / 'engine.log').read_text().splitlines()
                       if l.startswith('DT_SHELF ')]
            require(len(effects) == 1 and effects[0]['shelf'] == shelf and effects[0]['tick'] < proof['tick'],
                    'Missing private shelf effect')
            proof['shelf'] = effects[0]
        item = target['id']
        faults['I02'] = checks['source-' + target['source']] = proof
        checks['required-items'] = dict(id=item, count=proof['kit'][item])
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=case['steps'][-1], tick=final['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL)}
