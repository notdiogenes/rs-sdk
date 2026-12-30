"""Check Barrows checkpoint handoffs in one disposable world per fixture."""
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE))
import dt_campaign as dt
from effects import effects, standalone_effects
import faults as bench_faults
import stock as stock_cases

prepare_game = bench_faults.loss_plan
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
    # Priest in Peril and Dragon Slayer. The latter is checked on re-equipping 1127.
    varps = {101: 3, 176: 10, 302: 60}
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
    config = dt.fixture(x, z, dt.items(*inventory), dt.items(*stock), dict(Prayer=43, Magic=25),
                      varps, equipment=[dict(id=item, slot=slot, count=1) for slot, item in GEAR])
    stock_cases.setup(config, case)
    loss = case['fixture'].get('loss')
    if loss:
        if entry == 'prepare':
            config['inventory'] = dt.items(*KIT, 1511 if loss['deaths'] else 946)
            if loss['deaths']:
                config['bank'] += dt.items(946)
        else:
            config['bank'] += dt.items(952)
        config['bank'] += dt.items(*(item for _, item in GEAR))
        if case['fixture'].get('unstockedTool'):
            config['bank'] = [r for r in config['bank'] if r['id'] != 952]
    return config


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
    dt.check_entry(game, config, initial, 8115, 'complete', 3)
    require(initial['questJournal'].get('7383') == 'complete', 'Cannot re-equip rune platebody')
    expected = dict(layout=config['varps'].get(452, 0), kills=config['varps'].get(453, 0))
    require(initial['barrows'] == expected, 'Wrong starting layout or credits')
    steps = case['steps']
    stop, repeat = steps[-1], steps == ['bank', 'prepare']
    env = dict(RS_ACTIVITY='barrows', RS_PLANNED='1', RS_BENCH_STOP=stop,
               RS_BENCH_REPEAT_PREPARE='1' if repeat else '0')
    if case['fixture'].get('probe', {}).get('mode') in ('journal', 'standalone'):
        env['RS_BARROWS_PRIEST_COMPLETED'] = '1'
    probes, planned = bench_faults.launch(game, case, env, SCRIPT)
    rows = dt.events(game)
    if case['id'] == 'standalone':
        observed = standalone_effects(rows, probes)
    else:
        observed = effects(rows, case['fixture']['entry'], stop, repeat)
    handoffs = []
    checks = {'observed': observed}
    if case['id'] == 'standalone':
        checks['unmasked-progress'] = observed['standalone']
    for i, step in enumerate(steps, 1):
        event = observed['bank' if step == 'completion' else step]
        handoffs.append(dict(step=step, tick=event['tick'], evidence=event))
        checks[f'handoff-{i}'] = event['tick']
    state = game.state()
    faults = bench_faults.check(game, case, config, initial, state, rows, probes, observed)
    if case["fixture"].get("probe", {}).get("mode") == "journal":
        checks["journal-fallback"] = probes[0]
    if case['fixture'].get('stock'):
        stock_cases.check(case, config, rows, observed, checks, faults)
    elif 'supplyTarget' in case:
        source, faults = supply(case, config, rows, observed['prepare'])
        checks.update(source)
    if 'loss' not in case['fixture']:
        require(state['player']['lifeId'] == initial['player']['lifeId'], 'Unexpected death')
    require(not state['bank']['isOpen'], 'Bank left open')
    checks['progress'] = state['barrows']
    return dict(outcome='pass', handoffs=handoffs, checks=checks, faults=faults, plannedStops=planned)


def verify_reload(game, case, live, reloaded):
    stop = case['steps'][-1]
    dt.checked_completion(reloaded, 8115, 3)
    require(reloaded['questJournal'].get('7383') == 'complete', 'Lost Dragon Slayer access')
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
    if case['id'] == 'standalone':
        probes = bench_faults.records(game, 'task.log', 'BARROWS_PROBE ')
        last = [p['bank'] for p in probes if p['tag'] == 'raw' and p.get('bank')][-1]
        require(dict(bank) == {int(k): n for k, n in last.items()}, 'Raw post-chest bank changed on reload')
        receipt['standaloneBank'] = last
    if 'loss' in case['fixture'] and stop == 'prepare':
        from loss_checks import counts
        probes = bench_faults.records(game, 'task.log', 'BARROWS_PROBE ')
        last = [p for p in probes if p['tag'] == 'frame' and p.get('bank')][-1]
        require(counts(last['bank']) == bank, 'Restocked bank changed on reload')
        receipt['restockedBank'] = dict(bank)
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
    return {'saved-checkpoint': receipt, **stock_cases.reload(case, inventory, equipment, bank)}
