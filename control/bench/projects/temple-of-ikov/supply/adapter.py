"""Observe the ordinary Ikov light and root providers through a completed save."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import dt_campaign as dt
import dt_terminal as terminal
from suite import require

SCRIPT = 'control/tasks/quests/temple-of-ikov.ts'
JOURNAL = 7378


def prepare_game(game, case):
    helper, env = terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))
    if shelf := case['fixture'].get('shelf'):
        env['RS_BENCH_SHELF'] = json.dumps(shelf)
    return helper, env


def seed_config(case):
    f = case['fixture']
    gear = dt.items(857, 946, 385, 385, 385)
    bank = dt.items((385, 30), (995, 2000))
    if f.get('id') != 590:
        gear.extend(dt.items(33))
    elif f['source'] == 'bank':
        bank.extend(dt.items(590))
    if f.get('id') == 225 and f['source'] == 'bank':
        gear.extend(dt.items(225, 225))
        bank.extend(dt.items((225, 18)))
    elif f.get('id') != 225:
        bank.extend(dt.items((225, 20)))
    return dt.fixture(2574, 3320, gear, bank, dict(Thieving=53, Ranged=40, Prayer=43), {28: -1})


def source_proof(rows, fixture):
    crossings = [e for e in rows if e['name'] == 'ikov-winelda-landing']
    require([(e['before'], e['after']) for e in crossings] == [(20, 0)], 'Expected one payment of twenty roots')
    crossing = crossings[0]
    proof = dict(tick=crossing['afterState']['tick'], roots=crossing['before'], remaining=crossing['after'])
    if not fixture.get('source'):
        return proof
    item, source = fixture['id'], fixture['source']
    if item == 590:
        lit = next(i for i, e in enumerate(rows) if e['name'] == 'light-source-lit' and e.get('itemId') == 33)
        talk = next(i for i, e in enumerate(rows) if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 273)
        require(any(e['name'] == 'requirement-satisfied' and e.get('goal') == 'Lit light source'
                    and e.get('carried') == 1 and e.get('remaining') == 0 for e in rows[lit + 1:talk]),
                'A lit candle must be confirmed before Lucien')
        if source == 'bank':
            confirmed = next(e for e in rows[:lit] if e['name'] == 'ikov-bank-supply' and e['id'] == item)
            require(confirmed['before'] == 0 and confirmed['after'] == 1 and confirmed['result']['success'],
                    'Unconfirmed banked tinderbox')
            proof.update(tick=rows[talk]['before']['tick'], held=confirmed['after'])
        else:
            attempts = [e for e in rows[:lit] if e['name'] == 'requirement-source-outcome' and e.get('itemId') == item]
            acquired = next(e for e in attempts if e['source'] == source and e.get('acquired') == 1)
            require(acquired['before'] == 0 and acquired['after'] == 1 and acquired['remaining'] == 0
                    and acquired['coinsSpent'] > 0, 'Expected one paid tinderbox')
            proof.update(tick=acquired['resultState']['tick'], held=acquired['after'], coins=acquired['coinsSpent'])
            if fixture.get('shelf'):
                misses = [e['source'] for e in attempts[:attempts.index(acquired)] if e.get('acquired') == 0]
                require('arhein' in misses, 'Primary shop was not attempted before fallback')
                proof['misses'] = misses
    else:
        prefix = rows[:rows.index(crossing)]
        withdrawals = [e for e in prefix if e['name'] == 'ikov-bank-supply' and e['id'] == 225]
        drops = [e for e in prefix if e['name'] == 'ikov-limpwurt-drop' and e['itemId'] == 225
                 and e['after'] > e['before']]
        if source == 'bank':
            require(not drops and len(withdrawals) == 1 and withdrawals[0]['before'] == 2
                    and withdrawals[0]['after'] == 20 and withdrawals[0]['amount'] == 18
                    and withdrawals[0]['result']['success'], 'Expected one exact root withdrawal')
            proof['withdrawn'] = withdrawals[0]['amount']
        else:
            require(not withdrawals and [(e['before'], e['after']) for e in drops] ==
                    [(n, n + 1) for n in range(20)], 'Expected twenty individual hobgoblin drops')
            proof['dropTiles'] = [e['tile'] for e in drops]
        proof['held'] = crossing['before']
    return proof


def exercise(game, case, initial):
    dt.check_entry(game, seed_config(case), initial, JOURNAL, 'not-started', 0)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 1)
    require(dt.counts(final['equipment'])[87] == 1 and any(e['name'] == 'ikov-attack' and
            e['id'] == 272 and e['attack']['success'] for e in rows), 'Missing Guardian ending')
    proof = source_proof(rows, case['fixture'])
    checks = dict(entry=dict(tick=initial['tick']), clock=terminal.clock(game), observed=proof)
    faults = {}
    if target := case.get('supplyTarget'):
        if shelf := case['fixture'].get('shelf'):
            effects = [json.loads(l.split(' ', 1)[1]) for l in (game.directory / 'engine.log').read_text().splitlines()
                       if l.startswith('DT_SHELF ')]
            require(len(effects) == 1 and effects[0]['shelf'] == shelf and effects[0]['tick'] < proof['tick'],
                    'Missing private shelf effect')
            proof['shelf'] = effects[0]
        faults['I02'] = checks['source-' + target['source']] = proof
        checks['required-items'] = dict(id=target['id'], count=proof['held'])
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=case['steps'][-1], tick=final['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL)}
