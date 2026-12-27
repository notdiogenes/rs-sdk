"""Priest in Peril. Observe the actual Drezel hand-in and surface exit."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal
from suite import require

JOURNAL, SCRIPT = 8115, 'control/tasks/quests/priest-in-peril.ts'
WOLFBANE, SURFACE = {2952: 1}, [3405, 3506, 0]


def seed_config(case):
    start = case['fixture']['start']
    if case['steps'] == ['completed']:
        # priestperil_complete = 60. The reward has already been credited.
        extra = [1925] * 26 + [(995, 1 + case['seed'] % 100)] if start == 'loaded' else []
        return dt.fixture(3253, 3420, dt.items(2952, *extra), dt.items((1436, 27)),
                          skills={'Prayer': 52}, varps={101: 1, 302: 60})
    require(case['steps'] == ['priest-essence'] and start in ('held', 'missing'), 'Unwired Priest checkpoint')
    # The server credits 49 delivered at value 59. Ask Drezel only if empty.
    return dt.fixture(3440, 9894, dt.items(1436) if start == 'held' else [],
                      dt.items(1436) if start == 'missing' else [], varps={302: 59})


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def exercise(game, case, initial):
    config = seed_config(case)
    if case['steps'] == ['completed']:
        return dt_terminal.exercise(game, case, initial, config, SCRIPT, JOURNAL, 1)
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress', 0)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 1, WOLFBANE, SURFACE)
    require(dt.counts(final['inventory']) == WOLFBANE, 'Expected only Wolfbane after the last essence')
    require(final['questJournal']['7335'] == initial['questJournal']['7335'] == 'not-started',
            'A stocked balance must not unlock Rune Mysteries')
    give = [r for r in rows if r['name'] == 'useItemOnNpc']
    require(len(give) == 1 and give[0]['target']['id'] == 1049 and give[0]['item']['id'] == 1436,
            'Expected one unnoted delivery to Drezel')
    sent = give[0]['before']['tick']
    balance = [r['remaining'] for r in rows if r['name'] == 'priest-essence-balance' and r['source'] == 'drezel']
    withdrawals = [r for r in rows if r['name'] == 'bankWithdraw']
    proof = dict(tick=sent, given=1436, recipient=1049, wolfbane=1, points=final['questPoints'], tile=dt.tile(final))
    checks = dict(handoff=proof, clock=dt_terminal.clock(game))
    faults = {}
    if 'I02' in case['scenarios']:
        carried = [i['carried'] for r in rows if r['name'] == 'quest-bank-loadout' and r['outcome'] == 'complete'
                   for i in r['supplies'] if i['id'] == 1436]
        require(balance == [1] and carried == [1] and len(withdrawals) == 1
                and withdrawals[0]['parameters']['amount'] == 1, 'Unexpected balance, withdrawal or carried count')
        tick = withdrawals[0]['before']['tick']
        require(tick < sent and rows.index(next(r for r in rows if r['name'] == 'priest-essence-balance'))
                < rows.index(withdrawals[0]), 'Balance must precede bank withdrawal and delivery')
        checks['source-bank'] = dict(tick=tick, balance=balance[0], carried=carried[0])
        checks['required-items'] = dict(id=1436, count=carried[0])
        faults = dict(I02=dict(carried=dt.counts(initial['inventory'])[1436], banked=1), Q01=proof)
    else:
        require(not balance and not withdrawals, 'Carried final essence should go straight to Drezel')
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=[
        dict(step='priest-essence', tick=final['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    if case['steps'] == ['completed']:
        return dt_terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    receipt = dt.reload_check(live, reloaded, JOURNAL, WOLFBANE, SURFACE)
    require(not dt.saved(game.directory / 'checkpoint.sav')[2], 'Last banked essence was not consumed')
    return {'saved-checkpoint': dict(**receipt, bankEmpty=True)}
