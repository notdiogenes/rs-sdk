"""Exercise the last bank decision with no production after the target is reached."""
from copy import deepcopy
from pathlib import Path

import finish
import support as shared
from suite import require

HERE = Path(__file__).resolve().parent
files = ['finish_pairs.py', *finish.files]


def cohort(key, current):
    """Keep independent transfer and task-switch fixtures supplied by other modules."""
    require(key in ('load--finish', 'deposit--finish'), 'Unsupported terminal pair')
    result = deepcopy(current)
    deposit = key == 'deposit--finish'
    coverage = result['coverage']
    coverage.update(dict.fromkeys(('A01', 'R02', 'C01', 'I01', 'S01'), 'apply'))
    reasons = {
        'T01': 'No consumable world target. Falador booths are shared and the final stock is personal.',
        'I02': 'The terminal target is already in the bank or the bag. This edge must never acquire supplies.',
        'D01': 'Opening a bank booth, banking stock and closing the modal involve no dialogue choice.',
        'Q01': 'No quest progress or reward in a bank-stock finish.',
        'V01': 'No pinned asset is loaded at the finish transition. Worker asset coverage belongs at startup.',
        'R01': 'A restart is a second invocation. Parent interruption cases verify restarts. '
               'These pairs require one uninterrupted controller with an observed transfer and finish.',
    }
    if deposit:
        reasons.update(H01='This edge resumes an existing production cycle, not a task switch at initial load.',
                       H02='The same controller owns the final output and closure. No prior task is replaced here.')
    else:
        reasons.update(N01='This edge opens a bank from the booth and does not travel from a prior workstation.',
                       N02='Entry is in reach of a Falador East booth. No walking leg to another stage.')
    for name, reason in reasons.items():
        if coverage[name] is None:
            coverage[name] = {'inapplicable': reason}

    def add(name, product, bag, bank, target, scenarios, mode=''):
        final = dict(shared.stock(bank) + shared.stock(bag))
        fixture = dict(group='finish-pair', start='bank', product=product, mode=mode, inventory=bag,
                       bank=bank, expected=[dict(bag={}, bank=final), dict(bag={}, bank=final)])
        if target is not None:
            fixture['target'] = target
        result['cases'].append(dict(id=name, outcome='pass', fixture=fixture, scenarios=scenarios,
                                    checks=['handoff-1', 'handoff-2', 'terminal-stock'],
                                    reloadChecks=['saved-checkpoint']))

    # For both quantities, keep a complete second recipe available to expose overshooting.
    for quantity in (27, 28):
        if deposit:
            add(f'bars-{quantity}', 'steel', {2353: quantity}, {2353: 1, 440: 1, 453: 2}, 28,
                ['S01', 'I01'])
        else:
            add(f'clutter-{quantity}', 'cannonballs', {440: quantity},
                {2: 108 + (quantity - 27) * 4, 4: 1, 2353: 1}, 108, ['S01', 'I01'])
    if deposit:
        # The untargeted exit requires carried output from a prior cycle and no usable recipe.
        add('exhausted-steel', 'steel', {2353: 1}, {}, None, ['S01'])
        add('exhausted-balls', 'cannonballs', {2: 4, 4: 1}, {}, None, ['S01'])
    else:
        add('stale-close', 'steel', {}, {2353: 1}, 1, ['R02'], 'stale')
    for mode, scenario in (('accepted', 'A01'), ('rejected', 'A01'), ('death', 'C01')):
        add(f'close-{mode}', 'steel', {2353: 1} if deposit else {}, {2353: 1},
            2 if deposit else 1, [scenario], mode)
    return result


def prepare_game(game, case):
    return finish.prepare_game(game, case)


def exercise(game, case, initial, api):
    api['entry'](game, case, initial)
    fixture = case['fixture']
    mode = fixture['mode']
    expected = shared.stock(fixture['expected'][-1]['bank'])
    target = fixture.get('target')
    output = shared.BAR if fixture['product'] == 'steel' else shared.BALLS
    first = case['steps'][0]
    preload, env = (), {}
    if mode == 'death':
        (game.directory / 'close.armed').touch(exist_ok=False)
        preload = (HERE / 'death-sdk.ts',)
    elif mode:
        preload = (HERE / 'finish-faults.mjs',)
        env['RS_FINISH_FAULT'] = mode
    require(shared.start(game, case, preload=preload, env=env).wait() == 0, 'Failed terminal pair')
    trace = shared.events(game)
    require(not any(e['name'] in ('bankWithdraw', 'useItemOnLoc') for e in trace),
            'Unexpected withdrawal or production in terminal pair')
    markers = [e for e in trace if e['name'] == 'falador-handoff']
    require(len(markers) >= 2 and markers[0]['step'] == first and markers[-1]['step'] == 'finish',
            'Missing terminal pair')
    require(all(m['step'] == 'load' and mode in ('death', 'stale', 'accepted', 'rejected') for m in markers[1:-1]),
            'Only a verified bank recheck is allowed after disrupted closure')
    for marker in markers:
        require(shared.stock(marker['bank']) == expected and not marker['bag']
                and not marker['state']['inventory'] and shared.at(marker['tile'], shared.BANK, 4),
                'Stock or location changed between handoffs')
    moved = [e for e in trace if e['name'] == 'falador-deposit']
    require(shared.counts([dict(id=e['id'], count=e['amount']) for e in moved]) ==
            shared.counts(initial['inventory']), 'Wrong deposit total')
    require(all(trace.index(e) < trace.index(markers[0]) for e in moved), 'Extra transfer after first step')
    require((first == 'deposit') == (shared.counts(initial['inventory'])[output] > 0),
            'Wrong carried output for terminal edge')
    credits = [e for e in trace if e['name'] == finish.TARGET]
    if target is None:
        require(not credits and any(e['name'] == 'falador-batch' and e['batch'].get('reason') == 'exhausted'
                                    for e in trace), 'Untargeted finish failed to prove exhaustion')
    else:
        require(len(credits) == 1 and credits[0]['item'] == output and
                credits[0]['banked'] == expected[output] >= credits[0]['target'] == target,
                'Missing or duplicate bank stock credit')
    require(any(e['name'] == 'closeModal' and e['kind'] == 'action' and e['outcome'] == 'dispatched'
                for e in trace), 'No observed close action')
    require(markers[0]['state']['modal'] == 5292 and markers[-1]['state']['modal'] == -1,
            'Missing bank-open to closed transition')
    require(markers[-1]['tick'] > markers[0]['tick'], 'Close did not advance game time')
    live = game.state()
    require(live and live['inGame'] and not live['inventory'] and not live['bank']['isOpen']
            and not live['player']['isDead'] and live['player']['lifeId'] == markers[-1]['lifeId'],
            'Missing living finish')
    status = dict(item=output, target=target, banked=expected[output], credits=len(credits),
                  bank=expected, life=live['player']['lifeId'])
    faults = {}
    if mode == 'death':
        faults['C01'] = finish.death_evidence(game, initial, status)
    elif mode:
        rows = finish.records(game, 'task.log', 'FALADOR_FINISH ')
        require(not any(r['label'] == 'unsafe' for r in rows), 'Dispatched during stale observations')
        if mode == 'stale':
            cuts = [r for r in rows if r['label'] != 'dispatch']
            require([r['label'] for r in cuts] == ['held-before', 'released-before', 'held-after', 'released-after']
                    and all(cuts[i]['tick'] >= cuts[i-1]['tick'] + 2 for i in (1, 3))
                    and markers[-1]['tick'] >= cuts[-1]['tick'], 'Incomplete stale-state fault')
            faults['R02'] = cuts
        else:
            injected = next((i for i, r in enumerate(rows) if r['label'] == 'injected'), None)
            require(injected is not None, 'Missing close injection')
            faults['A01'] = finish.retry_evidence(rows[injected:], mode, trace)
    if 'S01' in case['scenarios']:
        faults['S01'] = dict(status, openingStock=shared.stock(fixture['bank'])[output])
    if 'I01' in case['scenarios']:
        require(len(initial['inventory']) in (27, 28), 'Expected full or near-full bag')
        faults['I01'] = dict(slots=len(initial['inventory']), deposited=shared.counts(initial['inventory']))
    proofs = [dict(step=m['step'], tick=m['tick'],
                   evidence=dict(tile=m['tile'], bank=expected, bag=m['bag'], life=m['lifeId']))
              for m in (markers[0], markers[-1])]
    return dict(outcome='pass', checks={'handoff-1': proofs[0]['evidence'], 'handoff-2': proofs[1]['evidence'],
                                       'terminal-stock': status}, handoffs=proofs, faults=faults)


def verify_reload(game, case, live, reloaded, api):
    state = shared.check_reload(game, case, live, reloaded)
    require(state['bank'] == shared.stock(case['fixture']['expected'][-1]['bank']) and not state['bag'],
            'Wrong final stock on disk')
    reopened = shared.inspect_bank(game, 'reopen.log', state['bank'])
    state['reopenedTick'] = reopened['tick']
    return {'saved-checkpoint': state}
