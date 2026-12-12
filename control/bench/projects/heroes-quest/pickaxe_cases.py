"""Build the tool portion of the Heroes ice-kit matrix. No controller result is synthesized."""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
from pickaxe_rolls import stimulus as roll_stimulus, verify_rolls, contested

PICKS = (1265, 1267, 1269, 1273, 1271, 1275)
HEADS = (480, 482, 484, 486, 488, 490)
BROKEN = (468, 470, 472, 474, 476, 478)
REPAIRS = (0, 0, 17, 43, 107, 1100)
BASE = (1, 140, 500, 1300, 3200, 32000)
TOOLS = {*PICKS, *HEADS, *BROKEN, 466, 1580}
MEALS = (379, 1891, 333, 329, 361, 373, 385, 2142, 2140, 1893, 1895)
STORES = dict(bob='axeshop', arhein='arheinstore', drogo='miningstore', aemad='adventurershop',
              kortan='adventurershop', khazard='khazardshop', bolkoy='gnomeshop', chadwell='upassgeneralshop',
              jiminua='junglestore', obli='shilojunglestore', taxfree='taxfree', nurmof='pickaxeshop')
KEEPERS = dict(bob=519, arhein=563, drogo=579, aemad=590, kortan=591, khazard=555, bolkoy=471,
               chadwell=971, jiminua=560, obli=516, taxfree=597, nurmof=594)
CASKETS = {1269: (2714, 3), 1271: (2802, 4), 1275: (2724, 5)}
# No ambient state, credentials or game outputs are injected. Only deny a route in the existing planner.
PICKAXE_PRELOAD = r"""import { mock } from 'bun:test';
import * as tools from '../../../tasks/mining-pickaxes';
import { race, type MapTarget } from './pickaxe-race';
import { auditEvent } from '../../../../sdk/audit-trace';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '')) throw new Error('Isolated engine only');
const opts = JSON.parse(process.env.RS_HEROES_PICKAXE_OPTIONS!) as {
    itemId: NonNullable<tools.PickaxeOptions['itemId']>; unavailable: string[]; trailCasketId?: number;
    watchShop?: string; watchSpawn?: MapTarget;
};
if (Object.keys(opts).length) {
    if (![1265, 1267, 1269, 1271, 1273, 1275].includes(opts.itemId) ||
        !Array.isArray(opts.unavailable) || opts.unavailable.some(k => !k.startsWith('i' + opts.itemId + '-')))
        throw new Error('Invalid isolation options');
    const resolve = tools.ensureUsablePickaxe;
    mock.module('../../../tasks/mining-pickaxes', () => ({
        ...tools,
        ensureUsablePickaxe: async (...[ctx, options]: Parameters<typeof resolve>) => {
            const unavailable = new Map(options?.unavailable);
            for (const key of opts.unavailable) unavailable.set(key, 'Isolated I02 route');
            auditEvent('check', 'heroes-pickaxe-isolation', { ...opts, tick: ctx.sdk.getState()?.tick });
            const args = { ...options, itemId: opts.itemId, unavailable, trailCasketId: opts.trailCasketId };
            if (opts.watchSpawn) return race(resolve, opts.watchSpawn, ctx, args);
            if (!opts.watchShop) return resolve(ctx, args);
            // Bolkoy's upstairs trade has no supply-shop-stock audit. Observe every selected shop equally.
            let previous = '', exhausted = false, available = false;
            const stop = ctx.sdk.onStateUpdate(s => {
                if (!s.inGame || !s.player || !s.shop.isOpen) return;
                const row = s.shop.shopItems.find(i => i.id === opts.itemId);
                if (!row || previous === [row.slot, row.count, row.buyPrice].join(':')) return;
                previous = [row.slot, row.count, row.buyPrice].join(':');
                exhausted ||= row.count === 0;
                available ||= row.count > 0;
                auditEvent('check', 'heroes-pickaxe-quote', {
                    source: opts.watchShop, tick: s.tick, lifeId: s.player.lifeId, level: s.player.level,
                    itemId: row.id, slot: row.slot, stock: row.count, price: row.buyPrice,
                });
            });
            try {
                return await resolve(ctx, { ...args, checkpoint: async () => {
                    await options?.checkpoint?.();
                    // The only expected setback is the first exhausted visit. Stop on unrelated failure.
                    if (!exhausted || available) throw new Error('Isolated pickaxe shop failed outside depletion');
                } });
            } finally { stop(); }
        },
    }));
}
"""


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def _routes(suite):
    return {r['itemId']: r['sources'] for r in suite['itemFallbacks']
            if r['cohort'] == 'ice-kit' and r['itemId'] in TOOLS}


def _isolate(routes, tool, source, allow_bank=False):
    # Carry/wear are observations, never denied by configuration. Keep a real bank lookup
    # when bank stock is required for a component. Force alternatives off during respawn.
    keep = {'pack', 'worn', source}
    if allow_bank:
        keep.add('bank')
    return dict(itemId=tool, unavailable=[r['case'] for r in routes[tool] if r['id'] not in keep])


def pickaxe_for_bob(suite):
    return _isolate(_routes(suite), 1265, 'bob')


def pickaxe_options(case):
    return deepcopy(case['fixture'].get('pickaxeOptions'))


def pickaxe_world(case):
    f = case['fixture']
    if f.get('group') == 'tool' and (roll := roll_stimulus(f['source'],f['itemId'])):
        require(f['stimulus'] == roll, 'Wrong controlled reward fixture')
        return roll
    if f.get('group') == 'tool' and f.get('source') == 'castle-wars':
        require(f['itemId']==1265 and f['stimulus']==dict(kind='active-match',table=4464), 'Wrong match setup')
        return f['stimulus']
    if f.get('group') == 'tool' and f.get('source') == 'lost-head':
        return dict(kind='loose-head', itemId=f['itemId'], tool=f['target'])
    if f.get('group') == 'tool' and f.get('source','').startswith('spawn-'):
        _, sx, sz = f['source'].split('-')
        target = dict(x=int(sx), z=int(sz), level=2 if int(sx) == 3229 else 0, itemId=f['itemId'])
        require(f['stimulus'] == dict(kind='spawn-release', **target) and
                f['pickaxeOptions']['watchSpawn'] == target, 'Unmatched map trial')
        return f['stimulus']
    if f.get('group') != 'tool' or f.get('source') not in STORES:
        return None
    src, item = f['source'], f['itemId']
    expect = dict(kind='restock', source=src, store=STORES[src], itemId=item)
    require(f['stimulus'] == expect and f['pickaxeOptions'].get('watchShop') == src, 'Unmatched stock trial')
    require(item in PICKS and (src == 'nurmof' or item == 1265), 'Unexpected shop item')
    return expect


def pickaxe_engine_events(path):
    prefix = '[heroes-pickaxe] '
    return [json.loads(line[len(prefix):]) for line in Path(path).read_text().splitlines() if line.startswith(prefix)]


def _item(i, n=1):
    return dict(id=i, count=n)


def _fixture(routes, item, row, previous):
    source = row['id']
    target = item if item in PICKS or item == 1580 else PICKS[(HEADS if item in HEADS else BROKEN).index(item)] if item != 466 else 1265
    result = source if item == target else 'repair' if item in BROKEN else 'reattach'
    initial = [] if item == 1580 or item in PICKS and source == 'worn' else [_item(i) for i in MEALS[:8]]
    bank = [_item(i) for i in MEALS[:8]] if item in PICKS and source == 'worn' else []
    f = dict(group='tool', item=item, itemId=item, force=source, source=source, disableEarlier=True,
             earlier=previous, target=target, targetSource=result, inventory=initial, equipment=[], bank=bank,
             skills={'Mining': 50, 'Prayer': 43}, position={'x': 2904, 'z': 3510, 'level': 0},
             varps={188: 1}, coins=0, unproven=[], stimulus=None)
    if source == 'pack':
        initial.append(_item(item))
    elif source == 'worn':
        f['equipment'].append(dict(id=item, count=1, slot=9 if item == 1580 else 3))
    elif source == 'bank':
        bank.append(_item(item))
    if item == 1580:
        return f
    tier = PICKS.index(target)
    if result == 'reattach':
        if item != 466:
            initial.append(_item(466))
        if item not in HEADS:
            initial.append(_item(HEADS[tier]))
    elif result == 'repair':
        if item not in BROKEN:
            initial.append(_item(BROKEN[tier]))
        f['coins'] = REPAIRS[tier]
    if item != target or source not in ('pack', 'worn', 'bank'):
        f['pickaxeOptions'] = _isolate(routes, target, result, allow_bank=source == 'bank')
    if source == 'lost-head':
        f['stimulus'] = dict(kind='loose-head', itemId=item)
        # The native proc separates the tool before launch. Keep the empty bank in range.
        f['position'] = dict(x=2807,z=3441,level=0)
        f['pickaxeOptions'] = _isolate(routes, target, result, allow_bank=True)
    elif source == 'castle-wars':
        f['stimulus'] = dict(kind='active-match', table=4464)
        f['position'] = dict(x=2438,z=3096,level=0)
    elif source == 'trail-reward':
        casket, progress = CASKETS[item]
        f['varps'][292] = progress
        f['pickaxeOptions']['trailCasketId'] = casket
        initial.append(_item(casket))
        f['stimulus'] = dict(kind='trail-award', itemId=item, casket=casket)
    elif source in STORES:
        f['coins'] = max(12, BASE[tier] * 2)
        f['stimulus'] = dict(kind='restock', source=source, store=STORES[source], itemId=item)
        f['pickaxeOptions']['watchShop'] = source
        if source == 'chadwell':
            f['varps'].update({165: 29, 68: 16})
        if source in ('jiminua', 'obli'):
            if source == 'obli':
                f['varps'].update({175: 12, 116: 15})
            f['position'] = dict(x=2902, z=3146, level=0)
            f['coins'] += 60
        if source == 'taxfree':
            # Local-only merchant. Do not relax the actual resolver's access check.
            f['position'] = dict(x=3025, z=3700, level=0)
    elif source.startswith('spawn-'):
        _, x, z = source.split('-')
        x, z = int(x), int(z)
        target_tile = dict(x=x, z=z, level=2 if x == 3229 else 0, itemId=item)
        f['stimulus'] = dict(kind='spawn-release', **target_tile)
        f['pickaxeOptions']['watchSpawn'] = target_tile
        if x == 3288:
            f['varps'][197] = 30
    elif source in ('dwarf', 'rock-crab', 'possessed'):
        f['stimulus'] = dict(kind=source, itemId=item)
    if source == 'possessed' or (source.startswith('spawn-') and 4400 < f['stimulus']['z'] < 4608):
        # Priest in Peril, Nature Spirit (entered swamp) for gate 3506, Haunted Mine.
        f['varps'].update({302: 60, 307: 10, 382: 11})
        # Synthetic local checkpoint. It does not establish the entrance route.
        f['position'] = dict(x=2792, z=4597, level=0)
    return f


def pickaxe_cases(suite):
    """Generate full, independent replacement rows, preserving IDs and all bench checks."""
    rows = _routes(suite)
    require(set(rows) == TOOLS, 'Review changed tool matrix')
    cases = {case['id']: case for case in suite['cohorts']['ice-kit']['cases']}
    result = []
    for item, sources in rows.items():
        earlier = []
        for source in sources:
            case = deepcopy(cases[source['case']])
            require(case['outcome'] == 'pass' and 'I02' in case['scenarios'], 'Unexpected case ' + case['id'])
            require({'source-' + source['id'], 'required-items'} <= set(case['checks']), case['id'])
            require('saved-checkpoint' in case['reloadChecks'], case['id'])
            case['fixture'] = _fixture(rows, item, source, list(earlier))
            result.append(case)
            earlier.append(source['id'])
    return result


def pickaxe_seed(case, make_seed):
    f = case['fixture']
    require(f['group'] == 'tool', 'Wrong fixture group')
    gang = case.get('values', {}).get('gang') or ('phoenix' if case['seed'] % 2 else 'black-arm')
    config = make_seed(gang)
    for key in ('bank', 'inventory', 'equipment', 'coins', 'position'):
        config[key] = deepcopy(f[key])
    if f['source'] == 'lost-head':
        config['inventory'].remove(_item(466))
        config['inventory'].append(_item(f['target']))
    config['skills'].update(f['skills'])
    config['varps'].update({int(k): v for k, v in f['varps'].items()})
    require(len(config['inventory']) + bool(config['coins']) <= 28, 'Backpack would truncate')
    require(config['varps'][188] == 1 and 101 not in config['varps'], 'Incorrect Heroes stage or forced QP')
    require(not any(i['id'] == 1583 for k in ('inventory','equipment','bank') for i in config[k]), 'Feather present')
    return config


def _counts(items):
    amounts = Counter()
    for obj in items:
        amounts[obj['id']] += obj['count']
    return amounts


def _equipped(eq):
    return sorted((i['slot'], i['id'], i['count']) for i in eq)


def _tile(state):
    return [state['player'][k] for k in ('worldX', 'worldZ', 'level')]


def _base(state):
    p = state['player']
    require(state['inGame'] and not p['isDead'] and p['hp'] > 0, 'Not alive')
    require(state['questJournal']['7363'] == 'in-progress' and state['questPoints'] >= 55, 'Quest prerequisites')
    require(all(state['questJournal'][k] == 'complete' for k in ('7345', '7367', '7368', '7383')), 'Missing prerequisite')
    require(not state['dialog']['isOpen'] and state['modalInterface'] == -1, 'Open UI')
    require(not _counts(state['inventory'])[1583], 'Unexpected feather')
    return {s['name']: s['level'] for s in state['skills']}


def verify_pickaxe_initial(case, initial):
    """Check the actual attached frame before launching any script."""
    f = case['fixture']
    stats = _base(initial)
    if f['source']=='possessed' or (f['source'].startswith('spawn-') and 4400 < f['stimulus']['z'] < 4608):
        journal = initial['questJournal']
        require(journal['8115']=='complete' and journal['8137']=='in-progress' and journal['11857']=='complete',
                'Missing mine or return route quests')
    require(_tile(initial) == [f['position'][k] for k in ('x','z','level')], 'Wrong starting tile')
    expected = _counts(f['inventory'])
    if f['coins']:
        expected[995] = f['coins']
    require(_counts(initial['inventory']) == expected and _equipped(initial['equipment']) == _equipped(f['equipment']),
            'Initial held / worn kit differs from the seed')
    require(stats['Mining'] == 50 and stats['Prayer'] == 43 and initial['player']['hp'] == 70, 'Unexpected skill or HP')
    for name in ('Attack', 'Strength', 'Defence'):
        require(stats[name] == 70, 'Unexpected ' + name)
    return dict(tick=initial['tick'], tile=_tile(initial), questPoints=initial['questPoints'],
                inventory=initial['inventory'], equipment=initial['equipment'])


def _end(f, state):
    stats = _base(state)
    pack, worn = _counts(state['inventory']), _counts(state['equipment'])
    have = pack[f['target']] + worn[f['target']]
    require(have >= 1, 'Missing tool at handoff')
    if f['target'] != 1580:
        require(_tile(state) == [2837,3517,0], 'Not at west slide approach')
        require(stats['Mining'] >= 50 and stats['Prayer'] >= 43, 'Missing stats at handoff')
        require(sum(pack[i] for i in MEALS) >= 8 and len(state['inventory']) < 28, 'Meals / room')
        require(not (pack[1580] or worn[1580]), 'Gloves bypassed the pickaxe case')
    return dict(itemId=f['target'], count=have, tile=_tile(state), questPoints=state['questPoints'],
                inventory=sorted(pack.items()), equipment=_equipped(state['equipment']))


def verify_pickaxe_reload(case, live, reloaded, stage):
    require(stage == 1, 'Wrong saved Heroes stage')
    checkpoint = _end(case['fixture'], live)
    require(checkpoint == _end(case['fixture'], reloaded), 'Saved kit, position or quest points changed')
    return {'saved-checkpoint': dict(checkpoint, stage=stage)}


def _verify_shop_engine(case, engine):
    fixture = pickaxe_world(case)
    require(fixture and [e['event'] for e in engine] ==
            ['depleted', 'empty-open', 'released', 'stocked-open', 'sold'], 'Missing shop phase')
    initial, empty, released, stocked, sold = engine
    base = initial['base']
    require(base > 0 and initial['slot'] >= 0 and initial['naturalRate'] > 0 and
            initial['otherPicks'] == 0 and initial['coins'] == case['fixture']['coins'], 'Bad initial stock')
    require(all(e['name'] == 'heroes-pickaxe-engine' and e['stage'] == 1 and
                all(e[k] == fixture[k] for k in ('itemId','store','source')) and
                all(e[k] == initial[k] for k in ('slot','base','naturalRate')) for e in engine), 'Wrong shop trial')
    require(all(type(e['tick']) is int for e in engine) and
            all(a['tick'] < b['tick'] for a,b in zip(engine,engine[1:])), 'Shop phases out of order')
    require([e['open'] for e in engine[:4]] == [False, True, False, True] and
            [e['quantity'] for e in engine] == [0,0,base,base,base-1], 'Invalid depletion or release')
    require(all(e['rate'] == 0 and e['packed'] == 0 for e in engine[:4]) and
            sold['rate'] == initial['naturalRate'] and sold['packed'] == 1, 'Stock or inventory change')
    require(empty['coins'] == released['coins'] == stocked['coins'] and
            stocked['coins'] - sold['coins'] == sold['spent'] > 0, 'No paid native purchase')
    return sold


def verify_pickaxe(case, initial, events, final):
    """Produce I02 evidence from actual SDK actions, audit receipts and attached states."""
    f = case['fixture']
    item, source = f['itemId'], f['source']
    tool, route = f['target'], f['targetSource']
    start = verify_pickaxe_initial(case, initial)
    end = _end(f, final)
    require(end['questPoints'] == start['questPoints'], 'Unexpected change in quest points')
    if 'supplyTarget' in case:
        require(case['supplyTarget'] == dict(id=item, count=1, source=source), 'Wrong I02 target')

    def named(name, **fields):
        return [e for e in events if e['name'] == name and all(e.get(k) == v for k, v in fields.items())]

    ready, = named('heroes-ice-kit-ready')
    require(start['tick'] <= ready['tick'] <= final['tick'] and
            initial['player']['lifeId'] == ready['lifeId'] == final['player']['lifeId'], 'Different life or stale handoff')
    require(ready['itemId'] == tool and ready['source'] == route and
            ready['next'] == ('entrana' if tool == 1580 else 'rockslide'), 'Wrong handoff')
    require([ready['position'][k] for k in ('x','z','level')] == end['tile'] and
            _counts(ready['state']['inventory']) == _counts(final['inventory']), 'Handoff differs from live state')
    require(end['count'] == 1, 'Unexpected extra tool')
    if source == 'worn' and item == tool:
        require(_equipped(final['equipment']) == _equipped(initial['equipment']), 'Worn tool changed')
    elif item == tool:
        require(_counts(final['inventory'])[item] == 1, 'Tool missing from inventory')

    def dispatch(name, **filters):
        actions = [e for e in named(name, kind='action', outcome='dispatched')
                   if start['tick'] <= e['before']['tick'] <= e['after']['tick'] <= ready['tick']
                   and all(e.get(key, {}).get('id') == value for key, value in filters.items())]
        require(len(actions) == 1, 'Expected one dispatched ' + name)
        return actions[0]

    opts = pickaxe_options(case)
    denied = named('heroes-pickaxe-isolation')
    if opts:
        require(denied and all(all(e.get(k) == v for k, v in opts.items()) and
                start['tick'] <= e['tick'] <= ready['tick'] for e in denied), 'Route restrictions missing')
    else:
        require(not denied, 'Unexpected route restriction')

    fault = dict(initial=start, earlier=f['earlier'], isolation=denied)
    source_proof = dict(source=source, itemId=item)
    if source == 'bank':
        require(_counts(f['bank'])[item] == 1, 'Missing bank seed')
        withdraw = dispatch('bankWithdraw')
        require(withdraw['parameters']['amount'] == 1, 'Not a single withdrawal')
        source_proof['withdrawal'] = withdraw
        supplied, = [i for e in named('quest-bank-loadout', outcome='complete')
                     for i in e['supplies'] if i.get('id') == item and i.get('carried') == i['count'] == 1]
        source_proof['bankItem'] = supplied
    if tool == 1580:
        acquired_at = start['tick']
        if source == 'bank':
            observation, = named('heroes-ice-bank', requested=item)
            require(_counts(observation['stock'])[item] == 1, 'Gloves absent in bank')
            require(start['tick'] <= observation['tick'] <= withdraw['before']['tick'], 'Withdrawal order')
            acquired_at = ready['tick']
            source_proof['stock'] = observation
    else:
        receipt = named('requirement-satisfied', goal='pickaxe')[0]
        require(receipt['source'] == route and receipt['itemId'] == tool and receipt['target'] == 1 and
                receipt['carried'] + int(receipt['equipped']) == 1, 'Wrong resolver receipt')
        require(start['tick'] <= receipt['tick'] <= ready['tick'], 'Receipt outside run')
        acquired_at = receipt['tick']
        source_proof['toolReceipt'] = receipt

        def gained(i, s):
            event, = named('requirement-source-outcome', goal='pickaxe', source=s, itemId=i, outcome='complete')
            require(event['requested'] == event['after'] == event['acquired'] == 1 and
                    event['before'] == event['remaining'] == 0, 'Missing exact gain')
            require(start['tick'] <= event['state']['tick'] <= event['resultState']['tick'] <= receipt['tick'],
                    'Acquisition order')
            return event

        if route not in ('pack', 'worn'):
            source_proof['gain'] = gained(tool, route)
        if route in ('repair', 'reattach'):
            tier = PICKS.index(tool)
            inputs = [BROKEN[tier]] if route == 'repair' else [466, HEADS[tier]]
            components = []
            for obj in inputs:
                part, = named('pickaxe-component', source=route, itemId=obj)
                require(part['count'] == 1 and start['tick'] <= part['tick'] <= receipt['tick'], 'Part absent before use')
                require(not (_counts(final['inventory'])[obj] or _counts(final['equipment'])[obj]), 'Part not consumed')
                components.append(part)
            source_proof['components'] = components
            if route == 'repair':
                exchange = dispatch('useItemOnNpc', item=inputs[0], target=594)
                require(_counts(initial['inventory'])[995] - _counts(final['inventory'])[995] == REPAIRS[tier],
                        'Unexpected repair fee')
            else:
                exchange = dispatch('useItemOnItem', item=466)
            require(max(p['tick'] for p in components) <= exchange['before']['tick'] <= receipt['tick'], 'Exchange order')
            source_proof['exchange'] = exchange
            if item != tool:
                acquired_at = next(p['tick'] for p in components if p['itemId'] == item)
                if source != 'pack':
                    part_gain = gained(item, source)
                    require(part_gain['resultState']['tick'] <= acquired_at, 'Part gained after exchange')
                    source_proof['partGain'] = part_gain
                if source == 'worn':
                    source_proof['unequip'] = dispatch('useEquipmentItem')
    if source == 'bank':
        require(withdraw['after']['tick'] <= acquired_at, 'Withdrawal after receipt')
    if source in STORES:
        engine = named('heroes-pickaxe-engine')
        sold = _verify_shop_engine(case, engine)
        buy = dispatch('shopBuy')
        require(buy['parameters']['slot'] == sold['slot'] and buy['parameters']['amount'] == 1, 'Wrong shop order')
        fail, = named('requirement-source-outcome', goal='pickaxe', source=source, itemId=item, outcome='failed')
        require(fail.get('reason') in ('zero-stock', 'Error: zero-stock') and
                fail['before'] == fail['after'] == fail['acquired'] == 0 and fail['remaining'] == 1,
                'Missing exhausted attempt')
        trades = [e for e in named('interactNpc', kind='action', outcome='dispatched')
                  if 'trade' in str(e.get('option')).lower() and e['before']['tick'] <= acquired_at]
        require(len(trades) == 2 and all(t['target']['id'] == KEEPERS[source] for t in trades), 'Wrong shopkeeper')
        quotes = [e for e in named('heroes-pickaxe-quote', source=source, itemId=item)
                  if e['tick'] <= buy['before']['tick']]
        first, second = quotes
        require(all(e['lifeId'] == ready['lifeId'] and e['slot'] == sold['slot'] for e in quotes), 'Wrong shop row')
        require(first['stock'] == 0 and second['stock'] == sold['base'] and second['price'] == sold['spent'] > 0,
                'Purchase differs from restored quote')
        require(start['tick'] <= trades[0]['before']['tick'] <= first['tick'] <= fail['resultState']['tick'] <=
                trades[1]['before']['tick'] <= second['tick'] <= buy['before']['tick'] <= acquired_at,
                'Invalid stock recovery order')
        if source == 'bolkoy':
            require(all(e['level'] == 1 for e in quotes), 'Wrong shop floor')
        else:
            bought, = named('supply-shop-purchase', source=source, itemId=item)
            require(bought['acquired'] == bought['quantity'] == bought['requested'] == 1 and
                    bought['coinsSpent'] == second['price'] and
                    buy['before']['tick'] <= bought['state']['tick'] <= acquired_at, 'Missing purchase effect')
            source_proof['bought'] = bought
        fault.update(engine=engine, depleted=first, restored=second, failed=fail)
        source_proof.update(action=buy, traders=trades)
    else:
        require(not named('heroes-pickaxe-engine'), 'Unexpected shop stimulus')
    if source.startswith('spawn-'):
        from pickaxe_race import verify_spawn
        fault['contest'] = verify_spawn(pickaxe_world(case), events, start['tick'], receipt, ready['lifeId'])
    if source == 'lost-head':
        from loose_head import verify
        trace = named('heroes-head-event')
        pickup, = named('pickaxe-pickup', itemId=item)
        empty, = named('requirement-source-outcome', source='bank', goal='pickaxe', outcome='failed')
        require(not f['bank'] and not empty['after'] and
                empty['resultState']['tick'] <= source_proof['partGain']['state']['tick'], 'Missing empty bank check')
        fault['lostHead'] = verify(item, tool, trace, dispatch('pickupItem'), pickup, source_proof['partGain'],
                                   start['tick'])
    if source == 'castle-wars':
        from castle_match import verify_match
        match = verify_match(named, initial, final, source_proof['gain'])
        source_proof['action'] = match['table']
        fault['match'] = match
    if source == 'trail-reward':
        casket = f['stimulus']['casket']
        require(_counts(initial['inventory'])[casket] == 1 and not _counts(final['inventory'])[casket], 'Casket unchanged')
        source_proof.update(action=dispatch('useInventoryItem', item=casket))
    if roll_stimulus(source,item):
        if contested(source,item):
            first, last = named('pickupItem',kind='action')
            source_proof.update(action=last, contested=first)
        elif source != 'trail-reward':
            source_proof['action'] = dispatch('pickupItem')
        fault['controlled'] = verify_rolls(source,item,events,source_proof['action'],source_proof['gain'])
        if contested(source,item):
            require(fault['controlled']['race']['delay']['lifeId'] == ready['lifeId'], 'Different life in drop race')
    elif f['unproven']:
        raise ValueError('World evidence missing for ' + case['id'] + ' — ' + ' '.join(f['unproven']))
    source_proof.update(tick=acquired_at)
    required = dict(id=item, count=end['count'] if item == tool else
                    next(p['count'] for p in source_proof['components'] if p['itemId'] == item))
    return dict(checks={'source-' + source: source_proof, 'required-items': required}, faults={'I02': fault})


def _main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('suite', nargs='?', type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--preload', action='store_true')
    mode.add_argument('--case')
    mode.add_argument('--emit', action='store_true')
    args = parser.parse_args()
    if args.preload:
        print(PICKAXE_PRELOAD, end='')
        return
    path = args.suite or Path(__file__).with_name('suite.json')
    if not path.exists() and not args.suite:
        path = Path(__file__).with_name('rs-sdk') / 'control/bench/projects/heroes-quest/suite.json'
    rows = pickaxe_cases(json.loads(path.read_text()))
    if args.case:
        print(json.dumps(next(c for c in rows if c['id'] == args.case), indent=2))
    elif args.emit:
        print(json.dumps(rows, indent=2))
    else:
        print(json.dumps(dict(total=len(rows), unresolved=sum(bool(c['fixture']['unproven']) for c in rows),
                              stockTrials=sum(c['fixture']['source'] in STORES for c in rows),
                              spawnTrials=sum(c['fixture']['source'].startswith('spawn-') for c in rows),
                              requiresOptions=sum(bool(pickaxe_options(c)) for c in rows),
                              stimuli=Counter((c['fixture']['stimulus'] or {'kind':'ordinary'})['kind'] for c in rows))))


if __name__ == '__main__':
    _main()
