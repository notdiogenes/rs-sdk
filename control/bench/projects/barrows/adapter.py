"""Check Barrows checkpoint handoffs in one disposable world per fixture."""
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE))
import dt_campaign as dt
from effects import effects
from suite import require

SCRIPT = 'control/tasks/barrows.ts'
GEAR = [(0, 1163), (2, 1725), (3, 4151), (4, 1127), (5, 1201), (7, 1079)]
KIT = [952, 554, (556, 3), 563, *([385] * 7), *([2434] * 9)]
# From the seeded 1752395689 diagnostic. Guthan, NE ladder, locks 1008.
LAYOUT = 4 | (1 << 7) | (1008 << 10)


def seed_config(case):
    entry = case['fixture']['entry']
    potions = (139, 36) if case['id'] == 'partial-potions' else (2434, 27)
    stock = [potions, (385, 24), (554, 8), (556, 24), (563, 8), (995, 2500)]
    varps = {101: 1, 302: 60}
    if entry == 'prepare':
        x, z = 3253, 3420
        inventory = [946]
        if case['id'] != 'missing-spade':
            stock.append(952)
    else:
        inventory = KIT.copy()
        stock.append(946)
        if entry == 'crypts':
            x, z = 3563, 3312
        elif entry == 'tunnels':
            x, z = 3566, 9712
            varps.update({452: LAYOUT, 453: 59 | (541 << 6) | (5 << 17)})
        else:
            require(entry == 'bank', 'Unknown entry')
            # Loot must be observed in this invocation. Start just before the final door.
            x, z = 3551, 9684
            inventory.append(2952)
            varps.update({452: LAYOUT | (3 << 29), 453: 63 | (1000 << 6) | (16 << 17)})
    return dt.fixture(x, z, dt.items(*inventory), dt.items(*stock), dict(Prayer=43, Magic=25),
                      varps, equipment=[dict(id=item, slot=slot, count=1) for slot, item in GEAR])


def supply(case, config, rows, ready):
    target = case['supplyTarget']
    source, item = target['source'], target['id']
    bag, bank = dt.counts(config['inventory']), dt.counts(config['bank'])
    require(bag[item] == 0, 'Missing-item fault did not fire')
    if source == 'bank':
        require(bank[item] == 1, 'Spade must be in the bank')
        slot = next(i for i, row in enumerate(config['bank']) if row['id'] == item)
        actions = [r for r in rows if r['name'] == 'bankWithdraw' and
                   r['parameters'] == dict(slot=slot, amount=1)]
    elif source == 'spade-spawn-3120-3359':
        require(bank[item] == 0, 'Unexpected banked spade')
        actions = [r for r in rows if r['name'] == 'pickupItem' and
                   all(r['parameters'].get(k) == v for k, v in dict(x=3120, z=3359, itemId=item).items())]
    else:
        require(source == 'decant-prayer' and bank[item] == 0 and bank[139] >= 12,
                'Expected only partial potions')
        actions = [r for r in rows if r['name'] == 'useItemOnItem' and
                   r.get('item', {}).get('id') in (139, 141, 143)]
    carried = dt.counts(ready['inventory'])[item]
    require(actions and carried >= target['count'], 'No source action or missing required items')
    proof = dict(tick=actions[-1]['before']['tick'], actions=len(actions), source=source)
    checks = {'source-' + source: proof, 'required-items': dict(id=item, count=carried)}
    return checks, dict(I02=dict(item=item, carried=bag[item], banked=bank[item]))


def exercise(game, case, initial):
    config = seed_config(case)
    dt.check_entry(game, config, initial, 8115, 'complete', 1)
    expected = dict(layout=config['varps'].get(452, 0), kills=config['varps'].get(453, 0))
    require(initial['barrows'] == expected, 'Wrong starting layout or credits')
    steps = case['steps']
    stop, repeat = steps[-1], steps == ['bank', 'prepare']
    env = dict(RS_ACTIVITY='barrows', RS_PLANNED='1', RS_BENCH_STOP=stop,
               RS_BENCH_REPEAT_PREPARE='1' if repeat else '0')
    require(game.start_script(SCRIPT, env=env).wait() == 0, 'Barrows failed. See task.log')
    rows = dt.events(game)
    observed = effects(rows, case['fixture']['entry'], stop, repeat)
    handoffs = []
    checks = {'observed': observed}
    for i, step in enumerate(steps, 1):
        event = observed['bank' if step == 'completion' else step]
        handoffs.append(dict(step=step, tick=event['tick'], evidence=event))
        checks[f'handoff-{i}'] = event['tick']
    faults = {}
    if 'supplyTarget' in case:
        source, faults = supply(case, config, rows, observed['prepare'])
        checks.update(source)
    state = game.state()
    require(state['player']['lifeId'] == initial['player']['lifeId'], 'Unexpected death')
    require(not state['bank']['isOpen'], 'Bank left open')
    checks['progress'] = state['barrows']
    return dict(outcome='pass', handoffs=handoffs, checks=checks, faults=faults)


def verify_reload(game, case, live, reloaded):
    stop = case['steps'][-1]
    dt.checked_completion(reloaded, 8115, 1)
    require(dt.tile(live) == dt.tile(reloaded), 'Location changed on reload')
    require(live['barrows'] == reloaded['barrows'], 'Progress changed on reload')
    progress = reloaded['barrows']
    mask = progress['kills'] & 63
    looted = bool(progress['layout'] & (1 << 26))
    inventory, equipment, bank = dt.saved(game.directory / 'checkpoint.sav')
    for key, saved in [('inventory', inventory), ('equipment', equipment)]:
        require(dt.counts(live[key]) == saved == dt.counts(reloaded[key]), f'Changed {key}')
    require(bank[946] == 1 and bank[952] + inventory[952] == 1, 'Lost knife or spade')
    receipt = dict(tile=dt.tile(reloaded), progress=progress, knife=bank[946], spade=1)
    if stop == 'crypts':
        require(mask.bit_count() == 5 and not looted, 'Crypt handoff lost')
    elif stop == 'tunnels':
        require(progress['kills'] == 63 and looted, 'Looted chest did not persist')
    else:
        require(progress['kills'] == 0 and not looted, 'Run has not reset')
    if stop == 'prepare':
        require(inventory == dt.counts(dt.items(*KIT)), 'Prepared load did not survive reload')
        receipt['kit'] = dict(inventory)
    if stop in ('bank', 'completion') or case['steps'] == ['bank', 'prepare']:
        totals = {str(r['id']): r['after'] for r in dt.events(game) if r['name'] == 'barrows-deposit'}
        require(totals and all(bank[int(k)] == n for k, n in totals.items()), 'Saved rewards differ')
        task = game.start_script('control/bench/barrows-check.ts', env={'RS_BENCH_BANK': json.dumps(totals)},
                                 log='verify.log')
        require(task.wait() == 0, 'Reopened bank differs from final deposits')
        receipt['rewards'] = totals
    return {'saved-checkpoint': receipt}
