"""Ice-kit I02 meals and purchase funding. Generate cases without writing the suite.

Run from the repository root. Import meal_cases, meal_seed and verify_meal in the
adapter. The caller verifies the final rockslide approach, prayer, J1 and reload.
All availability changes belong to the isolated probes, never the controller.
"""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path

MEALS = (379, 1891, 333, 329, 361, 373, 385, 2142, 2140, 1893, 1895)
RAW = {2132:2142, 2138:2140, 331:329, 335:333, 359:361, 371:373,
       377:379, 383:385, 2134:2142, 2136:2142}
CAKE = (1887, 1933, 1944, 1927)
RELATED = {309, 314, 311, 301, 1889, 1949, 1947, 1925, 1931, 995, *CAKE, *RAW, *MEALS}
# Cross-check with food-merchants.ts. A zero-stock item is released only after a real failed trade.
FISH = (331, 335, 359, 371, 377, 383)
RAW_STORES = {'canifis': (2132, 2138, 2134, 2136, 331, 335, 383), 'catherby': (359, 371, 377, 383),
              'guild': (359, 371, 377), 'shilo': (331, 335), 'rellekka': FISH, 'misc': FISH, 'etc': FISH}
RAW_LOCAL = [f'{name}-{item}' for name, ids in RAW_STORES.items() for item in ids]
COOKED_LOCAL = ['guild-361', 'guild-379', 'guild-373', 'gnomeshop-2142']
LOCAL = {
    'canifis': ('werewolfstore1', 1038, 3507, 3496, 0),
    'catherby': ('fishingshop2', 576, 2835, 3445, 0),
    'guild': ('fishingguild', 592, 2596, 3400, 0),
    'shilo': ('shilofishingshop', 517, 2870, 2972, 0),
    'rellekka': ('viking_fishmonger', 1315, 2646, 3675, 0),
    'misc': ('misc_fishmonger', 1393, 2518, 3866, 0),
    'etc': ('etc_fishmonger', 1369, 2605, 3876, 0),
    'gnomeshop': ('gnomeshop', 471, 2527, 3161, 1),
}
# Exact iteration order of food.ts, food-cooking.ts and food-cake.ts.
ORDER = ['bank','baker','bakery-stall','aemad','kortan','ground-meat','ground-meat-east',
         'brimhaven-361','brimhaven-379','brimhaven-373', *[f'cook-{n}' for n in RAW],
         'wydin-2132','wydin-2138', *[f'gerrant-{n}' for n in (335,331,359,377,371)],
         *RAW_LOCAL, 'cow','chicken','cake-oven','cake-mix','west-ardougne-2142','west-ardougne-329',
         'jiminua','shilo','rellekka', *COOKED_LOCAL]
COINS = ['bank','citizens','farmer','warrior','rogue','guard','fremennik','knight','watchman',
         'paladin','gnome','hero','ground-local','ground-varrock-west','ground-varrock-east']
NPCS = {'citizens':[1,2,3,4,5,6,16,24,25], 'farmer':[7], 'warrior':[15,18],
        'rogue':[187], 'guard':[9,10,32], 'fremennik':list(range(1305,1315)), 'knight':[23,26],
        'watchman':[34], 'paladin':[20], 'gnome':[66,67,68,159,160,161,168,169], 'hero':[21]}
BANK = [2809,3441]
OVEN = [2817,3444]
SHOPS = {'baker':[2654,3312], 'bakery-stall':[2668,3312], 'aemad':[2613,3295], 'kortan':[2613,3295],
         'ground-meat':[3078,3441], 'ground-meat-east':[3080,3444], 'cow':[3243,3295], 'chicken':[3228,3298],
         'west-ardougne-2142':[2464,3287], 'west-ardougne-329':[2464,3287], 'jiminua':[2767,3122],
         'shilo':[2824,2959], 'rellekka':[2641,3680]}
# Nested cake providers. Remove earlier stock only for the missing ingredient.
CAKE_ROUTES = {
    (1887,'arhein'):('tin-arhein', [], [2803,3430]),
    (1887,'frenita'):('tin-frenita', ['arheinstore'], [2566,3098]),
    (1887,'guild'):('tin-guild', ['arheinstore','cookeryshop'], [3143,3443]),
    (1933,'khazard'):('cake-flour-khazard', [], [2641,3171]),
    (1933,'frenita'):('cake-flour-frenita', ['khazardshop'], [2566,3098]),
    (1933,'wydin'):('cake-flour-wydin', ['khazardshop','cookeryshop'], [3014,3204]),
    (1944,'spawn-3226-3301'):('cake-egg', [], [3226,3301]),
    (1944,'spawn-3229-3299'):('cake-egg', [], [3229,3299]),
    (1927,'milk'):('cake-milk', [], [3255,3288]),
    (1927,'heck'):('cake-milk-heck', [], [2493,3488]),
    (1927,'hudo'):('cake-milk-hudo', [], [2448,3509]),
    (1933,'hudo'):('cake-flour-hudo', [], [2448,3509]),
    (1925,'spawn-m50-51-0-25-30'):('cake-bucket', [], [3225,3293]),
    (1949,'worn'):('tin-guild', ['arheinstore','cookeryshop'], [3143,3443]),
}
FLOUR_STOCK = ['khazardshop','cookeryshop','wydinstore']


def items(ids):
    return [dict(id=i, count=1) for i in ids]


def _plan(item, source):
    """Use a real one-meal deficit. Return the reason when no provider exists."""
    src = source['id']
    d = dict(group='coins' if item == 995 else 'meal', itemId=item, source=src,
             item=item, force=src, disableEarlier=True, bank=[], equipment=[], coins=0,
             varps={'188':1}, skills={'Cooking':99,'Thieving':99}, unavailableMeals=[],
             unavailableCoins=[], stock=[], burn=None, unproven=None, nested=None)
    if item == 995:
        d['position'] = dict(x=3231,z=3203,level=0)
        d['inventory'] = items([2149, *MEALS[:8]])
        if src == 'inventory':
            d['coins'] = 12
        else:
            d['unavailableCoins'] = COINS[:COINS.index(src)]
            if src == 'bank':
                d['bank'] = [dict(id=995,count=12)]
            if src == 'rogue':
                d['unproven'] = 'Rogue 187 is local only. Its mapped spawns in m48_61 and m51_61 require a Wilderness detour from Bob.'
            if src in ('ground-local', 'ground-varrock-west'):
                # Keep the first western visit available. Local uses it only to reach the piles.
                d['unavailableCoins'].append('ground-varrock-east')
            if src == 'watchman':
                d['skills']['Agility'] = 18
            if src == 'fremennik':
                d['varps'].update({'347':10,'17':0,'31':0})
        return d
    output = item if item in MEALS else RAW.get(item,1891)
    route = src if item in MEALS and src in ORDER else None
    pack, raw, pos = [], None, source.get('position', BANK)
    if item in MEALS:
        if src == 'held':
            route = 'inventory'
            pack.append(item)
        elif src == 'bank':
            d['bank'] = items([item])
        elif f'{src}-{item}' in COOKED_LOCAL:
            route = f'{src}-{item}'
        elif not route:
            return _gap(d,'Retained cake needs an observed bite and replan.' if src == 'retained' else
                        'No matching direct meal provider in food.ts.')
    elif item in RAW:
        if src in ('bank','held'):
            route = f'cook-{item}'
            if src == 'bank':
                d['bank'] = items([item])
            else:
                pack.append(item)
        elif f'{src}-{item}' in RAW_LOCAL or src in ('gerrant','wydin') and f'{src}-{item}' in ORDER:
            route = f'{src}-{item}'
        elif src in ('drop-cow','drop-chicken'):
            route = src[5:]
        else:
            return _gap(d,'Raw stock provider missing from food-cooking.ts. Require a genuine input gain and conversion.')
    elif item in (309,314,311,301):
        return _gap(d,'No fishing route in cookingSources. Require the tool, a real catch and a verified cooked output.')
    elif item == 1889:
        if src == 'held':
            route,pack = 'cake-oven',[1889]
        elif src == 'bank':
            route,d['bank'] = 'cake-mix',items([1889])
        else:
            route,pack = 'cake-mix',list(CAKE)
            d['nested'] = 'cake-mix'
    else:
        route,pack = 'cake-mix',list(CAKE)
        missing = {1925:1927,1949:1887,1947:1933,1931:1933}.get(item,item)
        pack.remove(missing)
        if item == 1949 and src != 'worn':
            return _gap(d,'Guild tin checks a worn chef’s hat. No acquisition or equip route for this hat.')
        if item in (1947,1931) or (item == 1933 and src in ('mill','bin')):
            if src not in ('held','bank','pick','spawn-3210-3212','mill','bin'):
                return _gap(d,'collectFlour only picks up a nearby Lumbridge pot. No provider for this pot source.')
            d['nested'] = 'cake-flour-mill'
            d['mill'] = 'lumbridge-flour-bin' if src == 'bin' else 'lumbridge-grain-and-hopper'
            pos = [3209,3212] if src.startswith('spawn-') else [3166,3306]
            if item != 1931:
                pack.append(1931)
            if item != 1947 and src != 'bin':
                pack.append(1947)
            if src == 'bin':
                d['varps']['203'] = 1
            d['stock'] = [dict(shop=s,id=1933,count=0) for s in FLOUR_STOCK]
        elif (item,src) in CAKE_ROUTES:
            d['nested'],shops,pos = CAKE_ROUTES[item,src]
            d['stock'] = [dict(shop=s,id=missing,count=0) for s in shops]
            if d['nested'] == 'tin-guild':
                d['equipment'] = [dict(id=1949,count=1,slot=0)]
            if src == 'milk':
                pack.append(1925)
        elif src not in ('held','bank'):
            return _gap(d,'No matching ingredient provider in food-cake.ts. Require an isolated route and downstream bake.')
        if src == 'held':
            pack.append(item)
        elif src == 'bank':
            d['bank'] = items([item])
        if item == 1925 and not d['nested']:
            d['nested'] = 'cake-milk'
    if route != 'inventory':
        d['unavailableMeals'] = ORDER[:ORDER.index(route)]
    level = 0
    if (item,src) in CAKE_ROUTES and src in ('hudo','heck'):
        level = 1
        earlier = ['cake-bank']
        if item == 1933:
            earlier += ['cake-flour-khazard','cake-flour-frenita','cake-flour-wydin']
        else:
            earlier += ['cake-milk'] + (['cake-milk-heck'] if src=='hudo' else [])
        d['unavailableMeals'] += earlier
        d['grocery'] = dict(shop='gnomeshop_'+src, id=item, npc=600 if src=='hudo' else 603, earlier=earlier)
    if route in RAW_LOCAL or route in COOKED_LOCAL:
        shop, npc, x, z, level = LOCAL[src]
        pos = [x,z]
        d.update(coins=500, localNpc=npc)
        if src=='canifis':
            d['varps'].update({'302':60,'31':0})
        if src=='guild':
            d['skills']['Fishing'] = 68
        if src=='shilo':
            d['varps'].update({'116':15,'175':12,'17':0,'31':0})
        if src in ('rellekka','misc','etc'):
            d['varps'].update({'347':10,'17':0,'31':0})
        if route in RAW_LOCAL:
            raw = item
            if src!='canifis':
                d['stock'] = [dict(shop=shop,id=item,count=1)]
        else:
            d['stock'] = [dict(shop=shop,id=item,count=0)]
            d['restock'] = True
            d['unavailableMeals'] = [r for r in ORDER if r != route]
    elif route.startswith(('cook-','gerrant-','wydin-')) or route in ('cow','chicken'):
        raw = {'cow':2132, 'chicken':2138}.get(route)
        if not raw:
            raw = int(route.split('-')[1])
        if route.startswith('cook-'):
            if raw not in pack and not d['bank']:
                pack.append(raw)
            if not d['bank']:
                pos = OVEN
            if item == 2142 and raw in (2134,2136):
                d['burn'] = raw
                d['bank'] = items([raw])
                d['unavailableMeals'] = [r for r in ORDER if r != route]
        elif route.startswith('gerrant-'):
            pos = [3013,3225]
            d['stock'] = [dict(shop='fishingshop',id=raw,count=1)]
        elif route.startswith('wydin-'):
            pos = [3014,3204]
    elif route.startswith('cake-'):
        raw = 1889
        if item == 1891:
            pack = [1889] if route == 'cake-oven' else list(CAKE)
        if not d['bank'] and not d['nested']:
            pos = OVEN
    if route.startswith('brimhaven-'):
        pos = [2793,3188]
    if route in SHOPS:
        pos = SHOPS[route]
    if route.startswith('west-ardougne-'):
        d['varps'].update({'165':29,'68':16,'17':0,'31':0,'29':0})
    if route == 'shilo':
        d['varps'].update({'116':15,'175':12,'17':0,'31':0})
    if route == 'rellekka':
        d['varps'].update({'347':10,'17':0,'31':0})
    if route.startswith(('brimhaven-', 'west-ardougne-', 'gerrant-', 'wydin-')) or route in (
            'baker','kortan','aemad','shilo','rellekka','jiminua','cake-mix'):
        d['coins'] = 500
    # A second egg spawn is explicitly targeted, never give credit for the first.
    if item == 1944 and src.startswith('spawn-'):
        d['ground'] = [int(i) for i in src.split('-')[1:]]
    if item == 1931 and src.startswith('spawn-'):
        d['ground'] = [3210,3212]
    if item == 1925 and src.startswith('spawn-'):
        d['ground'] = [3225,3294]
    d.update(position=dict(x=pos[0],z=pos[1],level=level), mealRoute=route, output=output, raw=raw,
             inventory=items([1265,2149,*[m for m in MEALS if m != output][:7],*pack]))
    return d


def _gap(d, reason):
    d['unproven'] = reason
    return d


def meal_cases(suite):
    """Return full case objects. The adapter refuses unimplemented routes."""
    definitions = {c['id']: c for c in suite['cohorts']['ice-kit']['cases']}
    rows = []
    for row in suite['itemFallbacks']:
        item = row['itemId']
        if row['cohort'] != 'ice-kit' or item not in RELATED:
            continue
        earlier = []
        for src in row['sources']:
            case = deepcopy(definitions[src['case']])
            case['fixture'] = {**(case.get('fixture') or {}), **_plan(item, src)}
            d = case['fixture']
            d.update(earlier=list(earlier), stimulus=src['fault'],
                     unproven=[d['unproven']] if d['unproven'] else [])
            earlier.append(src['id'])
            if (d['group']=='meal' and d['source']=='bank' and item != 1891 and not d['unproven']):
                d['interrupt'] = item
                d['unavailableMeals'] = [m for m in ORDER if m != d['mealRoute']]
            if case['outcome']!='pass' or 'I02' not in case['scenarios'] or 'source-'+src['id'] not in case['checks']:
                raise ValueError('Unexpected case '+case['id'])
            rows.append(case)
    return rows


def meal_seed(case, make_seed):
    d = case['fixture']
    if d['unproven']:
        raise ValueError(case['id'] + ' remains pending. ' + ' '.join(d['unproven']))
    # Use the campaign seed for legal gang variation unless pinned by a dimension.
    gang = case.get('values',{}).get('gang') or ('phoenix' if case['seed'] % 2 else 'black-arm')
    cfg = make_seed(gang)
    cfg['skills'].update(d['skills'])
    cfg['varps'].update({int(k):v for k,v in d['varps'].items()})
    for key in ('inventory','bank','equipment','coins','position'):
        cfg[key] = deepcopy(d[key])
    if len(cfg['inventory']) + bool(cfg['coins']) >= 28 or cfg['varps'][188]!=1 or 101 in cfg['varps']:
        raise ValueError('Bad starting quest or inventory in ' + case['id'])
    return cfg


def meal_options(case):
    d = case['fixture']
    return dict(group=d['group'],unavailableMeals=d['unavailableMeals'],unavailableCoins=d['unavailableCoins'],
                contestWest=d['group']=='coins' and d['source']=='ground-local',
                interrupt=d.get('interrupt'), itemId=d['itemId'], ground=d.get('ground'), npcIds=NPCS.get(d['source']))


def meal_world(case):
    d = case['fixture']
    return dict(stock=d['stock'],burn=d['burn'],grocery=d.get('grocery'))


def meal_engine_events(path):
    prefix = '[heroes-meals] '
    return [json.loads(row[len(prefix):]) for row in Path(path).read_text().splitlines() if row.startswith(prefix)]


def _counts(entries):
    stock = Counter()
    for row in entries:
        stock[row['id']] += row['count']
    return stock


def verify_meal(case, initial, events, final):
    """Prove the source at the moment of acquisition, including items subsequently consumed."""
    d = case['fixture']
    item, src = d['itemId'], d['source']
    start, end = _counts(initial['inventory']), _counts(final['inventory'])
    worn = _counts(initial['equipment'])
    life = initial['player']['lifeId']

    def require(ok, description):
        if not ok:
            raise ValueError(case['id'] + ' — ' + description)

    def rows(name, **fields):
        return [e for e in events if e.get('name') == name and all(e.get(k)==v for k,v in fields.items())]

    def one(name, **fields):
        found = rows(name, **fields)
        require(len(found)==1, 'Expected one ' + name + ' ' + str(fields))
        return found[0]

    def dispatch(name, **fields):
        found = [e for e in rows(name, kind='action', outcome='dispatched')
                 if all(e['parameters'].get(k)==v for k,v in fields.items())]
        require(found, 'Missing dispatch ' + name)
        return found[-1]

    ready = one('heroes-ice-kit-ready', next='rockslide')
    first, last = initial['tick'], ready['tick']
    require(not d['unproven'] and first <= last <= final['tick'] and
            ready['lifeId']==life==final['player']['lifeId'], 'Unavailable case or changed life')
    expected = _counts(d['inventory'])
    expected[995] += d['coins']
    require(start == +expected and worn == _counts(d['equipment']), 'Starting supplies differ')
    require(start[2149]==end[2149]==end[1265]==1 and sum(end[m] for m in MEALS)==8, 'Incomplete kit')
    entry = one('heroes-meal-engine',event='entry',stage=1)
    require(_counts(entry['bank']) == _counts(d['bank']), 'Unexpected opening bank')
    actual = rows('heroes-meal-engine', event='stock')
    require([{k:e[k] for k in ('shop','id','count')} for e in actual] == d['stock'], 'Unexpected shop adjustment')
    goal = 'coins' if item==995 else 'food'
    route = src if item==995 else d['mealRoute']
    denied = d['unavailableCoins'] if item==995 else d['unavailableMeals']
    skipped = {e['source'] for e in rows('requirement-source-skipped',goal=goal,
        reason='Unavailable in isolated Heroes I02 fixture') if first<=e['state']['tick']<=last}
    if d.get('grocery'):
        restricted = {e['source'] for e in rows('food-cake-skip',reason='Unavailable in isolated Heroes I02 fixture')
                      if first<=e['state']['tick']<=last}
        require(set(d['grocery']['earlier'])<=restricted, 'Missing ingredient restrictions')
        skipped.update(restricted)
    require(set(denied)<=skipped, 'Missing restriction evidence for ' + str(sorted(set(denied)-skipped)))
    fault = dict(entry=entry, stock=actual, excluded=sorted(skipped), initialCount=start[item], worn=worn[item])
    proof = dict(source=src, route=route, tick=first)
    achieved = start[item] + worn[item]
    if route != 'inventory':
        outcomes = rows('requirement-source-outcome',goal=goal)
        gains = [e for e in outcomes if e['acquired']>0]
        repeated = item==995 and route.startswith('ground-')
        require(gains and (repeated or len(gains)==1) and all(e['source']==route for e in gains),
                'Wrong provider or mixed gains')
        before, target = (0,12) if item==995 else (7,8)
        for partial in gains[:-1]:
            require(partial['before']==before and partial['requested']==target-before and
                    partial['target']==target and partial['outcome']=='partial' and
                    partial['after']==before+partial['acquired']<target and
                    partial['remaining']==target-partial['after'] and
                    proof['tick']<=partial['state']['tick']<=partial['resultState']['tick']<=last,
                    'Unconfirmed partial balance or wrong provider order')
            before, proof['tick'] = partial['after'], partial['resultState']['tick']
        gain = gains[-1]
        require(gain['target']==target and gain['before']==before and gain['requested']==target-before and
                gain['outcome']=='complete' and gain['remaining']==0 and gain['after']>=target and
                gain['after']-before==gain['acquired'] and
                proof['tick']<=gain['state']['tick']<=gain['resultState']['tick']<=last, 'Wrong deficit or gain')
        if repeated:
            proof['partial'] = gains[:-1]
        proof.update(gain=gain,tick=gain['resultState']['tick'])
    else:
        require(not rows('requirement-source-outcome',goal=goal), 'Replaced a held supply')
    if src=='bank' or d['burn']:
        require(entry['bank'] and len(entry['bank'])==1, 'Ambiguous bank supply')
        action = dispatch('bankWithdraw',slot=0,amount=entry['bank'][0]['count'])
        require(first<=action['before']['tick']<=proof['tick'], 'Unexpected withdrawal timing')
        proof['withdraw'] = action
    if d.get('interrupt'):
        miss = one('heroes-bank-interruption', id=item, requested=1,stock=1,closed=True,
                   success=False,carried=0,reason='bank_not_open')
        failures = rows('requirement-source-outcome',goal='food',source=route,outcome='failed',acquired=0)
        require(failures and first<=miss['tick']<=failures[0]['resultState']['tick']<
                action['before']['tick']<=proof['tick'], 'No confirmed withdrawal retry')
        fault.update(interrupted=miss, retryAfter=failures[0])
    loadout = rows('quest-meal-loadout',target=8,carried=8,remaining=0,requiredSlots=1,
                   before=8 if item==995 or route=='inventory' else 7,source='inventory' if item==995 else route)
    require(loadout and proof['tick']<=loadout[0]['state']['tick']<=last and loadout[0]['freeSlots']>=1,
            'Missing meal loadout')
    proof['loadout'] = loadout[0]
    require({x['id'] for x in loadout[0]['retained'] if x['carried']==1}>={2149,1265}, 'Missing protected kit')

    def purchase(prefix, merchant, sku, balance):
        sale = one(prefix+'-shop-purchase',source=merchant,itemId=sku,quantity=1,acquired=1,requested=1)
        stocks = rows(prefix+'-shop-stock',source=merchant,itemId=sku,rowPresent=True,coins=balance)
        require(stocks and stocks[-1]['stock']>=1 and stocks[-1]['price']==sale['coinsSpent']>0 and
                first<=stocks[-1]['state']['tick']<=sale['state']['tick']<=last, 'Unconfirmed sale')
        return dict(stock=stocks[-1],sale=sale,dispatch=dispatch('shopBuy'))

    if item==995:
        isolation = rows('heroes-pickaxe-isolation',itemId=1265)
        require(isolation and 'i1265-bank' in isolation[0]['unavailable'] and
                'i1265-bob' not in isolation[0]['unavailable'] and not start[1265], 'Bob restriction absent')
        fault['pickaxe'] = isolation[0]
        if route!='inventory':
            achieved = gain['after']
            require(rows('supply-shop-stock', source='bob', itemId=1265,coins=0), 'No actual funding deficit')
        if src.startswith('ground-'):
            piles = {(3228,3504):3, (3232,3500):4}
            coords = {'ground-varrock-west':(3228,3504), 'ground-varrock-east':(3232,3500)}
            picked = [e for e in rows('quest-coin-pickup') if e['after']>e['before']]
            clicks = [e for e in rows('pickupItem',kind='action',outcome='dispatched')
                      if e['parameters'].get('itemId')==995]
            previous, balance = {}, 0
            for e in picked:
                tile, tick = (e['x'],e['z']), e['state']['tick']
                require(e['source']==src and tile in piles and (src not in coords or tile==coords[src]) and
                        first<=tick<=proof['tick'] and e['state']['player']['plane']==0 and
                        e['before']==balance and e['after']==balance+piles[tile] and
                        e['remaining']==max(0,12-e['after']), 'Unverified pile or balance')
                click = next((a for a in clicks if (a['parameters']['x'],a['parameters']['z'])==tile and
                              previous.get(tile,first-1)<a['before']['tick']<=tick),None)
                require(click, 'Missing separate coin pickup dispatch')
                previous[tile], balance = tick, e['after']
            require(balance==achieved and len(picked)>len(previous) and proof['partial'],
                    'No repeated gain at a real pile')
            if src=='ground-local':
                hold = one('heroes-coin-contested', x=3228,z=3504)
                dry = rows('requirement-source-outcome',goal='coins',source='ground-varrock-west',acquired=0)
                require(dry and hold['count']==3 and first<=hold['tick']<=dry[0]['resultState']['tick']<
                        picked[0]['state']['tick'], 'Missing contested western visit before the local retry')
                fault.update(contested=hold,dry=dry[0])
            proof['pickups'] = picked
        if src in NPCS:
            queries = rows('heroes-npc-filter')
            require(queries and not queries[0]['released'] and queries[-1]['released'] and
                    first<=queries[0]['tick']<queries[-1]['tick']<=proof['tick'] and
                    all(e['types'] and set(e['types'])<=set(NPCS[src]) for e in queries), 'No NPC release')
            paid = [e for e in rows('quest-coin-pickpocket',source=src) if e['after']>e['before']]
            require(paid and all(e['npc'] in NPCS[src] for e in paid) and
                    paid[0]['state']['tick']>=queries[-1]['tick'] and
                    sum(e['after']-e['before'] for e in paid)==achieved, 'Unexpected coin gain')
            fault['release'] = [queries[0],queries[-1]]
            proof['paid'] = paid
            if src=='watchman':
                climb = one('bread-watchman-entry',id=2299,arrived=True)
                descent = one('bread-watchman-return',returned=True)
                require(first<=climb['state']['tick']<=paid[0]['state']['tick']<=
                        descent['state']['tick']<=proof['tick'] and climb['state']['player']['plane']==1 and
                        paid[0]['state']['player']['plane']==1 and descent['state']['player']['plane']==0 and
                        achieved==60 and end[2309]==start[2309]+1, 'Unverified Watchtower trip or loot')
                proof.update(climb=climb,descent=descent)
        receipt = one('requirement-satisfied',goal='pickaxe',itemId=1265,source='bob',carried=1)
        trade = purchase('supply','bob',1265,achieved)
        from coin_proof import return_balance
        require(achieved>=12 and proof['tick']<=trade['stock']['state']['tick']<=
                trade['sale']['state']['tick']<=receipt['tick']<=last, 'Coin balance or Bob purchase mismatch')
        proof['returnGates'] = return_balance(achieved-trade['sale']['coinsSpent'], receipt['tick'], last,
                                               end[995], rows('al-kharid-toll-crossed'))
        if src.startswith('ground-'):
            crossings = rows('quest-coin-varrock-crossing', arrived=True)
            require([(e['id'],e['x'],e['z'],e['toZ']) for e in crossings]==[
                (882,3237,3458,9859), (1755,3230,9904,3503),
                (1754,3230,3504,9903), (1755,3237,9858,3459)] and
                all(e['state']['player']['x']==e['x'] and e['state']['player']['z']==e['toZ'] and
                    e['state']['player']['plane']==0 for e in crossings) and
                first<=crossings[0]['state']['tick']<=crossings[1]['state']['tick']<=
                proof['pickups'][0]['state']['tick']<=proof['tick']<=crossings[2]['state']['tick']<=
                crossings[3]['state']['tick']<=trade['stock']['state']['tick'],
                'Missing Varrock room entry or the return to the shop')
            proof['crossings'] = crossings
        proof.update(receipt=receipt, trade=trade)
    else:
        output, raw, nested = d['output'], d['raw'], d['nested']
        snapshots = rows('heroes-meal-inventory')
        require(snapshots and all(e['lifeId']==life and first<=e['tick']<=last for e in snapshots),
                'Missing same-life inventory trace')
        require(end[output]==1 and start[output]==int(route=='inventory'), 'Wrong final meal')
        if src in ('held','worn'):
            require(achieved==1 and (worn[item] if src=='worn' else start[item])==1, 'Missing held input')
            proof.update(tick=first,origin='worn' if worn[item] else 'pack')
        else:
            require(not achieved, 'Ingredient already held')
            match = next((e for e in snapshots if _counts(e['inventory'])[item]==1),None)
            require(match and match['tick']<=proof['tick'], 'Missing observed inventory gain')
            proof.update(tick=match['tick'], observation=match)
            achieved = _counts(match['inventory'])[item]
        if route in ('baker','aemad','kortan','shilo','rellekka','jiminua') or route.startswith(
                ('west-ardougne-','brimhaven-','wydin-','gerrant-')):
            proof['trade'] = purchase('food',route,raw or output,start[995])
        if d.get('localNpc'):
            proof['trade'] = trade = purchase('food',route,item,start[995])
            views = [e for e in rows('interactNpc',kind='action',outcome='dispatched')
                     if (e.get('target') or {}).get('id')==d['localNpc'] and (e.get('option') or '').lower()=='trade']
            require(views and first<=views[-1]['before']['tick']<=trade['stock']['state']['tick'] and
                    trade['stock']['state']['player']['plane']==d['position']['level'], 'Missing exact merchant or floor')
            proof['merchant'] = views[-1]
            if src=='guild':
                require(any(s['name']=='Fishing' and s['level']>=68 for s in initial['skills']), 'Missing Fishing Guild access')
            quest = {'canifis':8115,'shilo':7376,'rellekka':10115}.get(src)
            if quest:
                require(initial['questJournal'][str(quest)]=='complete', 'Missing trade prerequisite')
            if src in ('misc','etc'):
                arrival = one('food-longship-return',source=route,itemId=item)
                player = arrival['after']['player']
                require([player['x'],player['z'],player['plane']]==[2629,3692,0] and
                        trade['sale']['state']['tick']<=arrival['after']['tick']<=gain['resultState']['tick'],
                        'Unproven return from fish market')
                proof['return'] = arrival
            if src=='shilo':
                require(start[995] - trade['sale']['coinsSpent']>=40, 'No return fare')
            if d.get('restock'):
                empty = rows('food-shop-stock',source=route,itemId=item,rowPresent=True,stock=0)
                failed = rows('requirement-source-outcome',goal='food',source=route,outcome='failed',acquired=0)
                release = one('heroes-meal-engine',event='release',shop=d['stock'][0]['shop'],id=item,count=1)
                require(len(views)>=2 and empty and failed and release['closedAfter']<release['tick'] and
                        empty[0]['state']['tick']<=failed[0]['resultState']['tick']<trade['stock']['state']['tick']
                        and trade['stock']['stock']==1, 'Missing failed purchase and real release')
                fault.update(empty=empty[0], failure=failed[0], release=release)
            elif src!='canifis':
                require(trade['stock']['stock']==1, 'Missing surplus')
        if route.startswith('ground-meat'):
            x,z = (3077,3441) if route=='ground-meat' else (3080,3443)
            taken = one('food-ground-pickup',itemId=2142,x=x,z=z)
            require(taken['result']['success'], 'Cooked meat pickup failed')
            proof['pickup'] = taken
        if route=='bakery-stall':
            steals = [e for e in rows('cake-stall',itemId=1891) if e['after']==e['before']+1]
            require(steals and steals[0]['action']['success'], 'Missing stall gain')
            proof['stall'] = steals[0]
        if raw:
            cooked = one('food-cooking',raw=raw,cooked=output,consumed=1,acquired=1,burned=0)
            require(any(_counts(e['inventory'])[raw]==1 and e['tick']<=cooked['state']['tick']
                        for e in snapshots) and not end[raw], 'Raw input not observed or consumed')
            proof['cooked'] = cooked
            if raw!=1889:
                supplies = rows('food-cooking-input',source=route,raw=raw,cooked=output,after=1)
                require(supplies and supplies[-1]['state']['tick']<=cooked['state']['tick'], 'Missing input')
                proof['input'] = supplies[-1]
                if route in ('cow','chicken'):
                    pickup = dispatch('pickupItem',itemId=raw)
                    kills = [k for k in rows('combat-kill',targetType='npc',evidence='server_credit')
                             if k.get('targetName','').lower()==route and k['level']==0 and
                             k['x']==pickup['parameters']['x'] and k['z']==pickup['parameters']['z'] and
                             first<=k['tick']<=pickup['before']['tick']]
                    require(kills, 'No credited farm drop on this tile')
                    attack = dispatch('interactNpc',npcIndex=kills[-1]['targetIndex'])
                    require(attack['target']['id']==kills[-1]['targetId'] and attack['option'].lower()=='attack'
                            and attack['before']['tick']<=kills[-1]['tick'], 'Farm encounter mismatch')
                    proof.update(attack=attack,kill=kills[-1],pickup=pickup)
            else:
                require(end[1887]==1, 'Tin not recovered')
                if route=='cake-mix' and not (src=='bank' and item==1889):
                    proof['mix'] = one('food-cake-source',source='cake-mix',itemId=1889,acquired=1,remaining=0)
                if src=='bank':
                    banks=[e for e in rows('food-cake-bank') if item in e['planned'] and _counts(e['carried'])[item]==1]
                    require(banks, 'Cake withdrawal unconfirmed')
                    proof['ingredients'] = banks[-1]
        if d['burn']:
            failed = one('food-cooking',raw=raw,cooked=output,burned=1,consumed=1,acquired=0)
            require(failed['state']['tick']<=action['before']['tick']<=cooked['state']['tick'] and
                    end[failed['burnt']]==1, 'No replacement after burn')
            fault.update(roll=one('heroes-meal-engine',event='burn',raw=raw),burned=failed)
        if nested:
            proof['nested'] = one('food-cake-source',source=nested,acquired=1,remaining=0)
            if grocery := d.get('grocery'):
                entry_row = one('heroes-meal-engine',event='grocery',shop=grocery['shop'],id=item,level=1,count=5)
                trade = purchase('food',nested,item,start[995])
                seller = [e for e in rows('interactNpc',kind='action',outcome='dispatched')
                          if (e.get('target') or {}).get('id')==grocery['npc'] and (e.get('option') or '').lower()=='trade']
                stock, sale = trade['stock'], trade['sale']
                require(len(seller)==1 and first<=seller[0]['before']['tick']<=stock['state']['tick'] and
                        stock['stock']==entry_row['count'] and stock['state']['player']['plane']==1 and
                        sale['state']['player']['plane']==1 and sale['coinsSpent']==proof['nested']['coinsSpent'] and
                        proof['nested']['itemId']==item and proof['nested']['before']==0 and
                        sale['state']['tick']<=proof['mix']['state']['tick']<=cooked['state']['tick']<=last,
                        'Unverified upstairs merchant, ingredient, payment or sequence')
                require(cooked['level']==cooked['state']['player']['plane']==1 and
                        cooked['tile'] in ([2448,3510],[2482,3479]) and end[1931]==end[1925]==1 and
                        not any(end[i] for i in (1933,1927,1944,1889)), 'Missing bake or recovered containers')
                proof.update(trade=trade,merchant=seller[0])
                fault['grocery'] = entry_row
            stores = {(1887,'arheinstore'):'tin-arhein', (1887,'cookeryshop'):'tin-frenita',
                      (1933,'khazardshop'):'cake-flour-khazard', (1933,'cookeryshop'):'cake-flour-frenita',
                      (1933,'wydinstore'):'cake-flour-wydin'}
            for supply in actual:
                if supply['count']!=0:
                    continue
                trader = stores[(supply['id'],supply['shop'])]
                misses = rows('food-cake-source',source=trader,itemId=supply['id'],acquired=0)
                require(misses and misses[0]['resultState']['tick']<=proof['nested']['state']['tick'],
                        'Earlier ingredient provider was not attempted')
                fault.setdefault('depleted',[]).append(misses[0])
            if nested in ('tin-arhein','tin-frenita','cake-flour-khazard','cake-flour-frenita','cake-flour-wydin'):
                proof['trade'] = purchase('food',nested,item,start[995])
            if nested=='tin-guild':
                proof['guild'] = one('quest-ground-item-picked',id=1887,x=3141,z=3452)
            if nested in ('cake-bucket','cake-milk'):
                proof['milk'] = one('food-cake-source',source='cake-milk',itemId=1927,acquired=1,remaining=0)
            if d.get('mill'):
                require(entry['flour']==int(src=='bin'), 'Wrong flour bin start')
                proof['flour'] = one('requirement-source-outcome',itemId=1933,source=d['mill'],acquired=1,remaining=0)
                if src!='bin':
                    fault['emptyBin'] = one('requirement-source-outcome',itemId=1933,source='lumbridge-flour-bin',acquired=0)
                if src=='pick':
                    require(any(e.get('target',{}).get('name','').lower()=='wheat'
                                for e in rows('interactLoc',kind='action',outcome='dispatched')), 'No wheat action')
        if d.get('ground'):
            x,z = d['ground']
            proof['ground'] = one('quest-ground-item-picked',id=item,x=x,z=z)
            scans = rows('heroes-ground-filter',id=item)
            require(scans and any([x,z] in e['kept'] for e in scans) and
                    all(all(t==[x,z] for t in e['kept']) for e in scans), 'Incorrect spawn restriction')
            if item==1925:
                miss = one('heroes-ground-filter',id=item,hold=True,kept=[])
                require(any(e['tick']>miss['tick'] and e['kept'] for e in scans), 'No bucket release')
                fault['miss'] = miss
            fault['visible'] = next(e for e in scans if e['kept'])
    return dict(checks={'source-'+src:proof, 'required-items':dict(id=item,count=achieved)},faults={'I02':fault})


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('suite',nargs='?',type=Path)
    parser.add_argument('--case')
    parser.add_argument('--emit',action='store_true')
    args = parser.parse_args()
    path = args.suite or Path(__file__).with_name('suite.json')
    if not path.exists() and not args.suite:
        path = Path(__file__).with_name('rs-sdk')/'control/bench/projects/heroes-quest/suite.json'
    cases = meal_cases(json.loads(path.read_text()))
    if args.case:
        print(json.dumps(next(c for c in cases if c['id']==args.case),indent=2))
    elif args.emit:
        print(json.dumps(cases,indent=2))
    else:
        print(json.dumps(dict(total=len(cases),pending=sum(bool(c['fixture']['unproven']) for c in cases),
            prepared=Counter(c['fixture']['group'] for c in cases if not c['fixture']['unproven']))))
