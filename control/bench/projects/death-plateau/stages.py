"""Stop at observed checkpoint boundaries, before subsequent work can dispatch."""
from pathlib import Path

import dt_campaign as dt
import dt_terminal
import recovery
import chain
import equipment
from suite import require

HERE = Path(__file__).resolve().parent
JOURNAL, MAP, COMBINATION, CLAWS = 8438, 3104, 3102, 3097
STONES = [(3110, 2894, 3562), (3111, 2895, 3562), (3109, 2894, 3563),
          (3112, 2895, 3563), (3113, 2895, 3564)]


def seed(case):
    start, load = case['steps'][0], case['fixture']
    if load.get('early'):
        return chain.seed(start)
    if start == 'supplies':
        # Nine bread or trout and exactly one banked item isolate each
        # withdrawal without requiring training, grinding or a gambling roll.
        stock = [2351] + [2309, 333] * 10
        bank = []
        if item := load.get('bank'):
            stock.remove(item)
            bank.append(item)
        if 'path' in case['steps']:
            stock += [3107]
            stock.remove(2351)
        return dt.fixture(2809, 3441, dt.items(*stock), dt.items(*bank),
                          varps={314: 10, 315: 5 if 'path' in case['steps'] else 1, 316: 100 << 9})
    if start == 'path':
        # West of the zone trigger 0_44_56_48_24. Entering it must advance
        # scouting; neither the route nor the room is pre-credited.
        return dt.fixture(2859, 3608, dt.items(MAP, COMBINATION), [], varps={314: 60, 315: 7, 316: chain.AFTER_WAGER})
    if start == 'equipment':
        if 'entry' in load:
            return equipment.seed(case)
        return dt.fixture(2893, 3562, dt.items(MAP, COMBINATION), [], varps={314: 60, 315: 8, 316: chain.AFTER_WAGER})
    raise ValueError('Unknown stage ' + start)


def exercise(game, case, initial, script):
    config = seed(case)
    early = case['fixture'].get('early')
    opened = not early or case['steps'][0] != 'supplies'
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress' if opened else 'not-started', 0)
    steps = case['steps']
    final = steps[-1]
    env = {'RS_DT_STOP': final}
    preload = HERE / 'boundary.mjs'
    entry = case['fixture'].get('entry')
    if entry in equipment.DRINKS:
        env.update(RS_BENCH_HAROLD=equipment.DRINKS[entry], RS_BENCH_HAROLD_CONTINUE='1')
        preload = HERE / 'harold/boundary.mjs'
    task = game.start_script(script, env=env, preload=[preload])
    code = task.wait()
    require(code == (0 if final == 'report' else 86), f'Unexpected controller exit {code}')
    live = game.state()
    rows = dt.events(game)
    checks = dict(clock=dt_terminal.clock(game))
    faults, stops, handoffs = {}, {}, []
    for step in steps:
        if step == 'report':
            dt.checked_completion(live, JOURNAL, 1, {CLAWS: 1, MAP: 0, COMBINATION: 0})
            require(not any(e['name'] == 'death-plateau-document' for e in rows), 'Repeated document work')
            handoffs.append(dict(step=step, tick=live['tick'], evidence=dict(points=1, claws=1, tile=dt.tile(live))))
            continue
        mark, = [e for e in rows if e['name'] == 'plateau-handoff' and e['step'] == step]
        bag = dt.counts(mark['inventory'])
        require(mark['hp'] > 0 and mark['journal'] == 'in-progress' and mark['points'] == 0,
                'Unexpected journal, death or premature credit')
        if step == 'supplies':
            require(bag[333] == bag[2309] == 10 and bag[2351] + bag[3107] == 1, 'Wrong handoff supplies')
            if target := case.get('supplyTarget'):
                item = target['id']
                held = dt.counts(initial['inventory'])[item]
                require(held == target['count'] - 1 and dt.counts(config['bank'])[item] == 1, 'Wrong deficit')
                withdrawal, = [e for e in rows if e['name'] == 'bankWithdraw' and e['outcome'] == 'dispatched']
                require(withdrawal['parameters'] == dict(slot=0, amount=1), 'Wrong bank operation')
                faults['I02'] = dict(item=item, held=held, stored=1)
                checks['source-bank'] = dict(tick=withdrawal['before']['tick'], request=withdrawal['parameters'])
                checks['required-items'] = dict(id=item, count=bag[item])
        elif step == 'path':
            scout, = [e for e in rows if e['name'] == 'death-plateau-scouted']
            require(bag[MAP] == scout['map'] == 1 and scout['tick'] == mark['tick'], 'Unconfirmed scouting')
            require(any('route' in e['checkpoints'] for e in rows if e['name'] == 'quest-journal-read'),
                    'Missing scout journal observation')
            if steps[0] == 'supplies':
                require(not any(bag[i] for i in (3107, 333, 2309)), 'Missing food and boots debit')
        elif step == 'equipment':
            placed = [(e['item']['id'], e['parameters']['x'], e['parameters']['z']) for e in rows
                      if e['name'] == 'useItemOnLoc' and e['parameters']['locId'] in (3676, 3677)
                      and e['outcome'] == 'dispatched']
            if fault := case['fixture'].get('fault'):
                faults['A01'] = recovery.proof(game, fault)
                require(placed[:2] == [STONES[0], STONES[0]], 'Missing dispatched retry')
                placed = placed[1:]
            require(placed == STONES and not any(bag[i] for i, _, _ in STONES), 'Wrong stone placements')
            require(bag[MAP] == bag[COMBINATION] == 1 and any('door' in e['checkpoints'] for e in rows
                    if e['name'] == 'quest-journal-read'), 'Door, map or combination not confirmed')
            checks['placements'] = placed
            if entry:
                observed, triggered = equipment.verify(case, rows, initial, bag)
                checks.update(observed)
                faults.update(triggered)
        if early:
            checks.setdefault('chain', {})[step] = chain.verify(step, rows, bag)
        handoffs.append(dict(step=step, tick=mark['tick'], evidence=mark))
        if step == final:
            require(dt.tile(live) == mark['player'] and dt.counts(live['inventory']) == bag,
                    'State changed after planned stop')
            stops['1'] = dict(step=step, exit=code, tick=mark['tick'])
    checks['observed'] = handoffs
    return dict(outcome='pass', handoffs=handoffs, checks=checks, faults=faults, plannedStops=stops)


def reload(game, case, live, saved):
    bank = dt.saved(game.directory / 'checkpoint.sav')[2]
    require(not bank, 'Unexpected unwithdrawn bank stock')
    if case['steps'][-1] == 'report':
        return {'saved-checkpoint': dt.reload_check(live, saved, JOURNAL, {CLAWS: 1, MAP: 0, COMBINATION: 0})}
    require(saved['inGame'] and not saved['player']['isDead'] and saved['player']['hp'] > 0, 'Dead at reload')
    require(live['questJournal'][str(JOURNAL)] == saved['questJournal'][str(JOURNAL)] == 'in-progress'
            and live['questPoints'] == saved['questPoints'] == 0, 'Reload changed progress')
    require(dt.tile(live) == dt.tile(saved) and not saved['dialog']['isOpen'] and not saved['modalOpen'],
            'Position or interface changed on reload')
    for key in ('inventory', 'equipment'):
        require(dt.counts(live[key]) == dt.counts(saved[key]), f'Changed {key} at reload')
    proof = dict(tile=dt.tile(saved), journal='in-progress', points=0, bankEmpty=True,
                 inventory=dt.counts(saved['inventory']))
    if case['fixture'].get('early'):
        proof['varps'] = chain.verify_saves(game.directory, case)
    if 'entry' in case['fixture']:
        proof['varps'] = equipment.verify_saves(game.directory, case)
    return {'saved-checkpoint': proof}
