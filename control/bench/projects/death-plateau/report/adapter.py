"""Exercise actual 70/8 report states. Carry only the outstanding documents."""
from hashlib import sha256
from pathlib import Path

import chain
import dt_campaign as dt
import dt_terminal
from suite import require

HERE = Path(__file__).resolve().parent
SCRIPT = 'control/tasks/quests/death-plateau.ts'
JOURNAL, MAP, COMBO, CLAWS = 8438, 3104, 3102, 3097
DOCS = (MAP, COMBO)
SUBMITTED = {MAP: 1 << 26, COMBO: 1 << 27}
NPC = {MAP: ('Tenzing', 1071), COMBO: ('Harold', 1078)}
DONE = {314: 80, 315: 8, 316: 0}
REWARD = {MAP: 0, COMBO: 0, CLAWS: 1}


def handles(case):
    f = case['fixture']
    return case['steps'] == ['report'] and ('documents' in f or 'missing' in f)


def profile(case):
    f = case['fixture']
    if 'missing' in f:
        return {i: ('bank' if f.get('bank') else 'lost') if i == f['missing']
                else ('sent' if f.get('delivered') else 'held') for i in DOCS}
    modes = f['documents']
    require(len(modes) == 2 and set(modes) <= {'held', 'lost', 'bank', 'sent'} and modes != ['sent', 'sent'],
            'Invalid report entry')
    return dict(zip(DOCS, modes))


def seed_config(case):
    modes = profile(case)
    bag = dt.items(*(i for i in DOCS if modes[i] == 'held'))
    bank = dt.items(*(i for i in DOCS if modes[i] == 'bank'))
    bits = chain.AFTER_WAGER | sum(SUBMITTED[i] for i in DOCS if modes[i] == 'sent')
    if 'free' in case['values']:
        free = int(case['values']['free'])
        require('held' not in modes.values() and 0 <= free <= 3, 'Measure actual free slots at the recovery request')
        # No item will be handed over in the initial conversation. Bank the
        # last unprotected object first, preserving quest food and coins.
        extras = [1905, 1905, 1905, 2028] if case['fixture'].get('protected') else [436, 438, (556, 50), 1511]
        bag = dt.items(*([333, 2309] * 10), 2351, (995, 3600), 309, (314, 40), *extras[:4 - free])
        require(len(bag) == 28 - free, 'Incorrect pressure fixture')
    return dt.fixture(2896, 3528, bag, bank, varps={314: 70, 315: 8, 316: bits})


def expected(case):
    modes = profile(case)
    bag = [i for i in seed_config(case)['inventory'] if i['id'] not in DOCS]
    n = sum(m in ('bank', 'lost') for m in modes.values())
    released = [bag.pop() for _ in range(max(0, n - (28 - len(bag))))]
    return (dt.counts(bag + dt.items(CLAWS)), {}, dt.counts(released)), released


def xp(state):
    return {s['name']: s['experience'] for s in state['skills']}


def named(rows, name):
    return [e for e in rows if e['name'] == name]


def only(rows, name):
    result, = named(rows, name)
    return result


def verify_requests(rows, case):
    modes = profile(case)
    need = [i for i in DOCS if modes[i] in ('bank', 'lost')]
    banked = [i for i in need if modes[i] == 'bank']
    contacts = named(rows, 'talkToNpc')
    require(all(e['outcome'] == 'dispatched' for e in contacts), 'Unconfirmed NPC dispatch')
    require([e['target']['id'] for e in contacts] ==
            [1060] + [NPC[i][1] for i in need if modes[i] == 'lost'] + ([1060] if need else []),
            'Wrong supplier, duplicate hand-in or extra conversation')
    events = named(rows, 'death-plateau-document')
    require([e['itemId'] for e in events] == need, 'Recovered an unrequested document or missed one')
    if need:
        loadout, = [e for e in named(rows, 'quest-bank-loadout') if e['outcome'] == 'needed']
        require(loadout['requiredSlots'] == len(need) and [e['id'] for e in loadout['missing']] == need and
                rows.index(contacts[0]) < rows.index(loadout) < rows.index(contacts[-1]), 'Wrong report request')
        decision = only(rows, 'quest-bank-withdrawals')
        require(decision['bank'] == [2809, 3441] and [e['id'] for e in decision['supplies']] == need,
                'Missing document bank attempt')
    witnesses = named(rows, 'report-bank-slot')
    draws = named(rows, 'bankWithdraw')
    require([e['id'] for e in witnesses] == banked and len(draws) == len(banked), 'Wrong banked document')
    for witness, draw in zip(witnesses, draws):
        require(witness['open'] and not witness['notes'] and witness['amount'] == witness['count'] == 1 and
                draw['parameters'] == dict(slot=witness['slot'], amount=1) and draw['outcome'] == 'dispatched'
                and witness['tick'] == draw['before']['tick'] and rows.index(witness) < rows.index(draw),
                'Missing exact document withdrawal')
    for e in events:
        item = e['itemId']
        if item in banked:
            action = draws[banked.index(item)]
            source = 'bank'
        else:
            source, target = NPC[item]
            action, = [c for c in contacts if c['target']['id'] == target]
        require(e['source'] == source and e['outcome'] == 'recovered' and e['carried'] == 1
                and action['before']['tick'] <= e['tick'] <= contacts[-1]['before']['tick']
                and rows.index(contacts[0]) < rows.index(action) < rows.index(e) < rows.index(contacts[-1]),
                'Unproven document route')
    return dict(recovered=events, slots=witnesses, contacts=[e['target']['id'] for e in contacts])


def capacity(rows, case):
    _, released = expected(case)
    observed = named(rows, 'quest-bank-space-release')
    deposits = named(rows, 'bankDeposit')
    require(len(observed) == len(deposits) == len(released), 'Unexpected deposit count')
    if 'free' not in case['values']:
        return None
    free = int(case['values']['free'])
    required = sum(m in ('bank', 'lost') for m in profile(case).values())
    for i, (item, event, deposit) in enumerate(zip(released, observed, deposits)):
        require(event['requiredSlots'] == required and event['before'] == free + i
                and event['freeSlots'] == free + i + 1 and all(event['item'][k] == v for k, v in item.items())
                and deposit['parameters'] == dict(slot=27 - free - i, amount=item['count'])
                and deposit['outcome'] == 'dispatched', 'Unexpected bank space release')
    return dict(required=required, free=free, released=released)


def debit_proof(rows, case):
    modes = profile(case)
    debits = named(rows, 'report-debit')
    expected_order = [i for state in (('held',), ('bank', 'lost')) for i in DOCS if modes[i] in state]
    require([e['id'] for e in debits] == expected_order, 'Missing, repeated or previously credited debit')
    for e in debits:
        require(e['journal'] == 'in-progress' and e['points'] == 0 and e['tick'] >= e['previous']
                and e['map' if e['id'] == MAP else 'combination'] == 0, 'Late or missing document debit')
    require(not named(rows, 'dropItem') and not named(rows, 'death-plateau-exchange')
            and not named(rows, 'death-plateau-wager-submitted'), 'Early quest work or document loss')
    return debits


def invoke(game, cut='none', log='task.log'):
    proc = game.start_script(SCRIPT, env=dict(RS_DT_STOP='report', RS_REPORT_CUT=cut),
                             preload=[HERE / 'observe.mjs'], log=log)
    require(proc.wait() == (0 if cut == 'none' else 86), 'Unexpected report exit')
    return dt.events(game, log)


def restart(game, initial, cut, rows):
    require(cut in ('map', 'combination', 'award') and not named(rows, 'quest-journal-complete')
            and not named(rows, 'script-finish'), 'Interrupted after checkpoint')
    marker, = [e for e in rows if e['name'] == ('report-award-held' if cut == 'award' else 'report-debit')
               and e['withheld']]
    require(marker['withheld'] and rows[-1] == marker, 'Controller saw a withheld effect')
    proof = dict(held=marker, exit=86)
    if cut != 'award':
        first = cut == 'map'
        retained = {COMBO: 1} if first else {}
        require(marker['id'] == (MAP if first else COMBO) and marker['combination'] == int(first)
                and marker['map'] == 0, 'Wrong interrupted document')
        held = game.state()
        reloaded = game.reload()
        path = game.directory / 'checkpoint.sav'
        flags = chain.saved_progress(path)
        bits = chain.AFTER_WAGER | SUBMITTED[MAP] | (0 if first else SUBMITTED[COMBO])
        require(flags == {314: 70, 315: 8, 316: bits}
                and dt.saved(path) == (retained, {}, {}), 'Document debit or its submission bit did not persist')
        for state in (held, reloaded):
            require(dt.counts(state['inventory']) == retained and state['questJournal']['8438'] == 'in-progress'
                    and state['questPoints'] == 0 and xp(state) == xp(initial)
                    and dt.tile(state) == dt.tile(held), 'Changed state after the interrupted debit')
        proof.update(flags=flags, saveSha256=sha256(path.read_bytes()).hexdigest(), tile=dt.tile(reloaded))
        for name in ('checkpoint.sav', 'logout.log', 'reload-lite.log'):
            (game.directory / name).rename(game.directory / (cut + '-' + name))
    else:
        require(marker['previousPoints'] == 0 and marker['previousClaws'] == 0 and
                marker['previousJournal'] == 'in-progress' and marker['previousAttack'] == xp(initial)['Attack'],
                'Controller already received reward')
        committed = game.wait_for_state(lambda s: s['questJournal']['8438'] == 'complete' and
                                        s['questPoints'] == 1 and dt.counts(s['inventory']) == {CLAWS: 1} and
                                        xp(s)['Attack'] == xp(initial)['Attack'] + 75000)
        require(xp(committed)['Attack'] == xp(initial)['Attack'] + 75000, 'Missing committed Attack reward')
        proof.update(points=committed['questPoints'], attack=xp(committed)['Attack'], observed=committed['tick'])
    resumed = invoke(game)
    if cut == 'award':
        require(not named(resumed, 'talkToNpc') and not named(resumed, 'report-debit') and
                (game.directory / 'task.log').read_text().count('"stage":"quest-already-complete"') == 1,
                'Completed report did not resume through the terminal guard')
    else:
        require([e['id'] for e in named(resumed, 'report-debit')] == ([COMBO] if cut == 'map' else []) and
                only(resumed, 'talkToNpc')['target']['id'] == 1060, 'Wrong second delivery')
    require(not named(resumed, 'death-plateau-document') and not named(resumed, 'bankWithdraw'),
            'Recovered an already submitted document')
    return proof, resumed


def protected(game, case, initial):
    task = game.start_script(SCRIPT, env=dict(RS_DT_STOP='report'))
    require(task.wait() == 1 and case['reason'] in (game.directory / 'task.log').read_text(),
            'Protected pack did not reach the expected block')
    rows = dt.events(game)
    need, = [e for e in named(rows, 'quest-bank-loadout') if e['outcome'] == 'needed']
    ids = [i for i in DOCS if profile(case)[i] == 'bank']
    live = game.state()
    require(only(rows, 'talkToNpc')['target']['id'] == 1060 and len(live['inventory']) == 28
            and need['requiredSlots'] == len(ids) and [i['id'] for i in need['missing']] == ids
            and not any(e['name'] in ('bankDeposit', 'bankWithdraw', 'dropItem', 'death-plateau-document')
                        for e in rows) and xp(live) == xp(initial), 'Unexpected progress during protected block')
    return dict(outcome='block', reason=case['reason'], checks=dict(clock=dt_terminal.clock(game),
                block=dict(reason=case['reason'], exit=1)), faults={'I01': dict(free=0, requested=ids)})


def verify_saves(game, case, proof):
    """The completed reward clears the wager and both submission bits."""
    before = chain.saved_progress(game.directory / 'initial.sav')
    after = chain.saved_progress(game.directory / 'checkpoint.sav')
    require(before == {314: 70, 315: 8, 316: chain.AFTER_WAGER} and after == DONE,
            'Wrong report entry or retained submission flags')
    proof['saved-checkpoint'].update(initial=before, flags=after)
    if case['fixture'].get('capacity'):
        require(chain.saved_progress(game.directory / 'reward-checkpoint.sav') == DONE,
                'Unsettled first full-pack save')


def exercise(game, case, initial):
    config = seed_config(case)
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress', 0)
    require(chain.saved_progress(game.directory / 'initial.sav') == config['varps'], 'Wrong report seed')
    if case['fixture'].get('protected'):
        return protected(game, case, initial)
    cut = case['fixture'].get('hold', 'none')
    rows = invoke(game, cut, 'task.log' if cut == 'none' else 'interrupted.log')
    entry = next(e for e in rows if e['name'] == 'quest-journal-read' and e['component'] == JOURNAL)
    require(entry['status'] == 'in-progress' and {'route', 'door'} <= set(entry['checkpoints']),
            'Not the final report checkpoint')
    docs = verify_requests(rows, case)
    slots = capacity(rows, case)
    faults, stops = {}, {}
    checks = dict(documents=docs, clock=dt_terminal.clock(game))
    if cut != 'none':
        interruption, resumed = restart(game, initial, cut, rows)
        rows += resumed
        checks['restart'] = faults['Q01'] = faults['R01'] = stops['1'] = interruption
    debits = docs['debits'] = debit_proof(rows, case)
    if slots:
        checks['space'] = faults['I01'] = slots
    if docs['recovered']:
        faults['I02'] = dict(entry=profile(case), recovered=docs['recovered'])
    if target := case.get('supplyTarget'):
        event, = docs['recovered']
        require(event['itemId'] == target['id'] and event['source'].lower() == target['source'],
                'Unexpected report source')
        checks['source-' + target['source']] = dict(tick=event['tick'], event=event)
        checks['required-items'] = dict(id=event['itemId'], count=event['carried'])
    live = game.state()
    dt.checked_completion(live, JOURNAL, 1, REWARD)
    x, z, plane = dt.tile(live)
    expected_xp = xp(initial)
    expected_xp['Attack'] += 75000
    stores, _ = expected(case)
    require(xp(live) == expected_xp and dt.counts(live['inventory']) == stores[0]
            and dt.counts(live['equipment']) == stores[1] and abs(x - 2898) <= 6
            and abs(z - 3529) <= 6 and plane == 0, 'Wrong reward, unrelated XP, equipment or landing')
    proof = checks['handoff'] = dict(tile=dt.tile(live), points=1, claws=1, attackXp=75000, debits=debits)
    if 'Q01' in case['scenarios'] and not stops:
        faults['Q01'] = dict(flags=config['varps'], delivery=proof)
    return dict(outcome='pass', checks=checks, faults=faults, plannedStops=stops,
                handoffs=[dict(step='report', tick=live['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    path = game.directory / 'checkpoint.sav'
    if case['fixture'].get('protected'):
        config = seed_config(case)
        stores = tuple(dt.counts(config[k]) for k in ('inventory', 'equipment', 'bank'))
        require(chain.saved_progress(path) == config['varps'] and dt.saved(path) == stores,
                'Saved stock or journal changed on protected block')
        for state in (live, reloaded):
            require(state['inGame'] and not state['player']['isDead'] and state['questPoints'] == 0
                    and dt.counts(state['inventory']) == stores[0] and dt.counts(state['equipment']) == stores[1]
                    and state['questJournal']['8438'] == 'in-progress', 'Unexpected progress during block')
        require(dt.tile(live) == dt.tile(reloaded) and xp(live) == xp(reloaded), 'Block drift on reload')
        return {'saved-checkpoint': dict(tile=dt.tile(reloaded), inventory=stores[0], bank=stores[2],
                                         flags=config['varps'], points=0)}
    proof = dt.reload_check(live, reloaded, JOURNAL, REWARD)
    stores, _ = expected(case)
    require(chain.saved_progress(path) == DONE and dt.saved(path) == stores,
            'Incorrect saved documents, bank, progress or uncleared submission flags')
    proof.update(flags=DONE, bank=stores[2], saveSha256=sha256(path.read_bytes()).hexdigest())
    return {'saved-checkpoint': proof}
