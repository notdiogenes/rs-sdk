"""Finish at an already-open Falador East Bank with durable output stock."""

from pathlib import Path
import json

import support as shared
from local_game import digest
from suite import require

HERE = Path(__file__).resolve().parent
files = ['finish.py', 'finish-faults.mjs', 'death-engine.ts', 'death-sdk.ts']
TARGET = 'mining-bank-target-confirmed'


def cohort():
    reasons = {
        'H01': 'The finish entry already has the bank open. Inherited menus and clutter belong to load.',
        'H02': 'No previous task replaces the current one inside finish. Late task work belongs at launch.',
        'N01': 'Open Falador East Bank is required on entry. No traversal to the bank inside finish.',
        'N02': 'The normal terminal action closes the bank in place. No movement leg is issued.',
        'T01': 'The bank is already open and stock is personal. No NPC, object or spawn is acquired.',
        'I01': 'The terminal step has no slot requirement. Bag clearing and output transfers precede finish.',
        'I02': 'The banked target is already satisfied. No item or equipment is needed, including after death.',
        'D01': 'Closing an open bank has no dialogue choices.',
        'Q01': 'Bank-stock confirmation neither advances a journal nor grants a quest reward.',
        'V01': 'No runtime asset is loaded specifically for closing an open bank. Test worker assets at launch.',
    }
    coverage = {key: {'inapplicable': reason} for key, reason in reasons.items()}
    coverage.update(dict.fromkeys(('A01', 'R01', 'R02', 'C01', 'S01'), 'apply'))
    cases = []

    def add(name, product, scenarios, mode='', extra=0):
        # Keep ingredients present. A wrong target decision could make another batch.
        target = 9 if product == 'steel' else 108
        bank = {'440': 1, '453': 2, '2353': target + extra}
        if product == 'cannonballs':
            bank.update({'2353': 1, '4': 1, '2': target + extra})
        fixture = dict(group='finish', product=product, target=target, mode=mode,
                       start='bank', bank=bank, inventory={})
        cases.append(dict(id=name, outcome='pass', fixture=fixture, scenarios=scenarios,
                          checks=['handoff-1', 'no-production'], reloadChecks=['saved-checkpoint']))

    add('clean', 'steel', [])
    add('steel-at-target', 'steel', ['S01'])
    add('steel-over-target', 'steel', ['S01'], extra=1)
    add('balls-at-target', 'cannonballs', ['S01'])
    add('balls-over-target', 'cannonballs', ['S01'], extra=4)
    add('close-no-effect', 'steel', ['A01'], 'accepted')
    add('close-rejected', 'cannonballs', ['A01'], 'rejected')
    add('stop-after-close', 'steel', ['R01'], 'interrupt')
    add('stale-around-close', 'cannonballs', ['R02'], 'stale')
    add('client-restart', 'cannonballs', ['R02'], 'restart')
    add('death-twice-at-close', 'steel', ['C01'], 'death')
    return dict(steps=['finish'], coverage=coverage, cases=cases)


def seed_config(case):
    config = shared.seed_config(case)
    # An unrelated stack makes the saved comparison sensitive to collateral change.
    config['bank'].append({'id': shared.COINS, 'count': 1 + case['seed'] % 1000})
    return config


def prepare_game(game, case):
    if case['fixture']['mode'] == 'death':
        return HERE / 'death-engine.ts', {
            'RS_BENCH_ACTOR': game.account,
            'RS_BENCH_DEATH': json.dumps(dict(item='bank-close', attempts=2, skull=False, armed=str(game.directory / 'close.armed'))),
        }


def records(game, name, prefix):
    return [json.loads(line[len(prefix):]) for line in (game.directory / name).read_text().splitlines()
            if line.startswith(prefix)]


def expected_bank(case):
    return shared.counts(seed_config(case)['bank'])


def verify_completion(game, case, log):
    fixture = case['fixture']
    events = shared.events(game, log)
    expected = expected_bank(case)
    item = shared.BAR if fixture['product'] == 'steel' else shared.BALLS
    target = fixture['target']
    require(all(e['name'] not in ('useItemOnLoc', 'bankWithdraw', 'bankDeposit', 'falador-steel',
                                  'falador-cast', 'falador-deposit', 'falador-load') for e in events),
            'Finished account attempted another transfer or conversion')
    batches = [e['batch'] for e in events if e['name'] == 'falador-batch']
    require(batches and all(b == dict(kind='finish', count=0, load={}, deposit={}, withdraw={})
                            for b in batches), 'Unexpected batch on finished account')
    credits = [e for e in events if e['name'] == TARGET]
    require(len(credits) == 1 and credits[0]['kind'] == 'milestone' and credits[0]['target'] == target
            and credits[0]['item'] == item and credits[0]['banked'] == expected[item] >= target,
            'Incorrect Fleet Desk target evidence')
    finishes = [e for e in events if e['name'] == 'falador-handoff' and e['step'] == 'finish']
    require(len(finishes) == 1, 'Missing or duplicate finish handoff')
    final = finishes[0]
    require(shared.at(final['tile'], shared.BANK, 4) and not final['bag']
            and shared.stock(final['bank']) == expected and final['state']['modal'] == -1,
            'Finish handoff must show the closed bank and exact verified stock')
    require(any(e['kind'] == 'action' and e['name'] == 'closeModal' and e['outcome'] == 'dispatched'
                for e in events), 'No real bank close')
    require(any(e['name'] == 'script-finish' and e.get('outcome') == 'complete' for e in events),
            'Controller reported failure')
    return dict(tick=final['tick'], life=final['lifeId'], tile=final['tile'], bank=expected,
                item=item, target=target, banked=expected[item], credits=1, batches=batches)


def death_evidence(game, opened, completed):
    deaths = records(game, 'engine.log', 'FALADOR_DEATH ')
    frames = records(game, 'task.log', 'FALADOR_LIFE ')
    require([d['attempt'] for d in deaths] == [1, 2] and
            all(d['item'] == 'bank-close' and d['modal'] == 5292 and shared.at(d['tile'], shared.BANK, 4)
                for d in deaths), 'Both death triggers must hit Falador bank closure')
    require(all(not row.get('action') or (not row['dead'] and row['hp'] > 0)
                for row in frames), 'Dispatched during death')
    closes = [row for row in frames if row.get('action') == 'closeModal' and 'bank' in row]
    require(len(closes) == 3 and closes[0]['life'] == opened['player']['lifeId']
            and len({row['life'] for row in closes}) == 3 and closes[-1]['life'] == completed['life'],
            'Expected two interrupted closes and one recovered close on successive lives')
    require(all(shared.stock(row['bank']) == completed['bank'] and not row['bag'] and not row['worn']
                for row in closes), 'Changed stock after death')
    recoveries = []
    for before, after in zip(closes, closes[1:]):
        down = next((r for r in frames if before['tick'] <= r['tick'] < after['tick']
                     and (r['dead'] or r['hp'] == 0)), None)
        require(down, 'Missing observed death')
        up = next((r for r in frames if down['tick'] < r['tick'] < after['tick']
                   and not r['dead'] and r['hp'] > 0 and r['life'] == after['life']), None)
        require(up, 'Missing observed respawn before return to bank')
        recoveries.append(dict(down=down, up=up, nextClose=after))
    return dict(deaths=deaths, firstClose=closes[0], recoveries=recoveries)


def retry_evidence(rows, mode, trace):
    # The SDK checks one frame after its fallback close. If the modal bit clears
    # later, reconciliation must reopen this same booth before closing it again.
    require([r['label'] for r in rows[:3]] == ['injected', 'retry', 'dispatch']
            and rows[0]['accepted'] == (mode == 'accepted') and all(r['open'] for r in rows[:3])
            and rows[0]['tick'] < rows[1]['tick'] <= rows[2]['tick']
            and rows[2]['action'] == 'closeModal', 'Expected a dropped close and a real retry')
    require(all(r['life'] == rows[0]['life'] for r in rows), 'Life changed during close retry')
    follow = rows[3:]
    require(len(follow) % 2 == 0, 'Recheck did not close the reopened bank')
    for i in range(0, len(follow), 2):
        prev, opened, closed = rows[2+i:5+i]
        require(opened['label'] == closed['label'] == 'dispatch' and
                opened['action'] == 'interactLoc' and closed['action'] == 'closeModal'
                and not opened['open'] and closed['open']
                and prev['tick'] < opened['tick'] < closed['tick'], 'Unexpected action after close retry')
        require(any(e['name'] == 'falador-reconcile' and prev['tick'] <= e['tick'] < opened['tick']
                    and e['message'].startswith('Bank close timeout') for e in trace),
                'Bank reopened without a recorded late close')
        require(any(e['kind'] == 'action' and e['name'] == 'interactLoc'
                    and e['before']['tick'] == opened['tick'] and e['parameters']['locId'] == 2213
                    and e['parameters']['optionIndex'] == 2 and e['outcome'] == 'dispatched'
                    for e in trace), 'Expected a real Falador booth recheck')
    return rows


def exercise(game, case, initial):
    fixture = case['fixture']
    mode = fixture['mode']
    expected = expected_bank(case)
    require(shared.tile(initial) == shared.BANK and not initial['inventory'] and not initial['equipment']
            and not initial['player']['isDead'], 'Invalid finish spawn')
    opened = shared.inspect_bank(game, 'entry.log', expected)
    require(shared.at(shared.tile(opened), shared.BANK, 4), 'Wrong bank')
    preload, env = (), {}
    if mode == 'death':
        (game.directory / 'close.armed').touch(exist_ok=False)
        preload = (HERE / 'death-sdk.ts',)
    elif mode:
        preload = (HERE / 'finish-faults.mjs',)
        env['RS_FINISH_FAULT'] = mode
    code = shared.start(game, case, preload=preload, env=env).wait()
    records_ = records(game, 'task.log', 'FALADOR_FINISH ')
    require(all(row['label'] != 'unsafe' for row in records_), 'Dispatch from stale observation')
    faults, planned = {}, {}
    log = 'task.log'
    if mode in ('interrupt', 'restart'):
        first = shared.events(game)
        require(code == 75 and [r['label'] for r in records_] == ['dispatch', 'committed']
                and records_[0]['action'] == 'closeModal' and records_[0]['open'] and not records_[1]['open']
                and records_[1]['tick'] > records_[0]['tick'], 'Did not interrupt after committed close')
        require(not any(e['name'] in ('falador-finish', TARGET, 'bankWithdraw', 'bankDeposit', 'useItemOnLoc')
                        for e in first), 'Prior invocation credited finish or moved stock')
        evidence = dict(stop=records_[-1], entryTick=opened['tick'])
        planned['1'] = evidence
        if mode == 'restart':
            old = game.state()
            fresh = game.reload()
            saved = shared.check_reload(game, case, old, fresh)
            require(saved['bank'] == expected, 'Stock changed at restart')
            evidence.update(firstSave=saved, saveSha256=digest(game.directory / 'checkpoint.sav'))
            # Keep the first logout, checkpoint and client log distinct from the runner's final reload.
            for name in ('logout.log', 'reload-lite.log', 'checkpoint.sav'):
                (game.directory / name).rename(game.directory / ('interrupted-' + name))
        faults['R01' if mode == 'interrupt' else 'R02'] = evidence
        log = 'resume.log'
        code = shared.start(game, case, log=log).wait()
    require(code == 0, f'Finish controller failed, see {log}')
    proof = verify_completion(game, case, log)
    if mode in ('accepted', 'rejected'):
        faults['A01'] = retry_evidence(records_, mode, shared.events(game))
    elif mode == 'stale':
        cuts = [r for r in records_ if r['label'] != 'dispatch']
        require([r['label'] for r in cuts] == ['held-before', 'released-before', 'held-after', 'released-after']
                and all(cuts[i]['tick'] >= cuts[i - 1]['tick'] + 2 for i in (1, 3))
                and cuts[0]['open'] and not cuts[2]['open'] and proof['tick'] >= cuts[-1]['tick'],
                'Both frozen observations must release on fresh ticks before finish')
        require(sum(e['name'] == 'falador-reconcile' for e in shared.events(game)) >= 2,
                'Controller did not reconcile both stale states')
        faults['R02'] = records_
    elif mode == 'death':
        faults['C01'] = death_evidence(game, opened, proof)
    if 'S01' in case['scenarios']:
        faults['S01'] = dict(start=opened['tick'], bank=expected, target=proof['target'], banked=proof['banked'])
    live = game.state()
    require(not live['inventory'] and not live['equipment'] and not live['bank']['isOpen'] and
            not live['player']['isDead'] and live['player']['lifeId'] == proof['life'], 'Invalid final state')
    return dict(outcome='pass', faults=faults, plannedStops=planned,
                checks={'handoff-1': proof, 'no-production': {'batches': proof['batches']}},
                handoffs=[dict(step='finish', tick=proof['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    checks = shared.check_reload(game, case, live, reloaded)
    require(checks['bank'] == expected_bank(case), 'Unexpected final bank contents')
    reopened = shared.inspect_bank(game, 'reopen.log', checks['bank'])
    checks['reopenedTick'] = reopened['tick']
    return {'saved-checkpoint': checks}
