"""Ice-kit I02 meals and purchase funding. Generate cases without writing the suite.

Run from the repository root. Import meal_cases, meal_seed and verify_meal in the
adapter. The caller verifies the final rockslide approach, prayer, J1 and reload.
All availability changes belong to the isolated probes, never the controller.
"""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
from meal_remote import remote_plan, verify_remote
from coin_proof import return_balance, verify_rogue_reserve
from meal_chef import chef_plan, verify_chef
from meal_ingredients import SITES, ingredient_plan, verify_entrana_kit, verify_ingredient
from meal_cake_drops import CAKE_DROPS, cake_drop_plan, cake_drop_restrictions, verify_cake_drop
from meal_direct import DIRECT_ROUTES, direct_plan, verify_direct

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
# Credited NPC ids and an adjacent local start. Citizens become werewolves on the same index.
DROP_FOOD = {
    'drop-imp-2138': ((708,), [2630,3210]),
    'drop-giant-rat-2134': ((86,87), [3192,3207]),
    'drop-bear-2136': ((105,106), [2965,3465]),
    **{f'drop-werewolf-{raw}': (tuple(range(1030,1036)), [3497,3497]) for raw in (2132,2138,2136)},
}
# Loc id, loc x/z, interaction tile x/z.
FISH_STALL = {'stall-viking': (4277,2638,3672,2637,3672), 'stall-misc': (4705,2519,3866,2521,3866),
              'stall-etc': (4707,2606,3876,2607,3878)}
RARE_DROP = {'drop-imp-2138': 41, 'drop-werewolf-2138': 118, 'drop-werewolf-2132': 128, 'drop-werewolf-2136': 138}
THEFT = [f'{src}-{i}' for src in FISH_STALL for i in (331,359,377)] + ['castle-383']
# Exact iteration order of the shared meal providers in food.ts.
ORDER = ['bank','baker','bakery-stall','aemad','kortan','ground-meat','ground-meat-east',
         'brimhaven-361','brimhaven-379','brimhaven-373', *[f'cook-{n}' for n in RAW],
         'wydin-2132','wydin-2138', *[f'gerrant-{n}' for n in (335,331,359,377,371)],
         *RAW_LOCAL, 'cow','chicken', *DROP_FOOD, 'cake-oven','cake-mix','west-ardougne-2142','west-ardougne-329',
         'jiminua','shilo','rellekka', *COOKED_LOCAL, *[f'fish-{n}' for n in FISH], *THEFT, *DIRECT_ROUTES]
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
    (1927,'milk'):('cake-milk', [], [3255,3288]),
    (1927,'heck'):('cake-milk-heck', [], [2493,3488]),
    (1927,'hudo'):('cake-milk-hudo', [], [2448,3509]),
    (1933,'hudo'):('cake-flour-hudo', [], [2448,3509]),
    (1949,'worn'):('tin-guild', ['arheinstore','cookeryshop'], [3143,3443]),
}
FLOUR_STOCK = ['khazardshop','cookeryshop','wydinstore']


def items(ids):
    return [dict(id=i, count=1) for i in ids]


TACKLE_SHOPS = {
    **LOCAL, 'gerrant':('fishingshop',558,3013,3225,0), 'shantay':('shantayshop',836,3304,3123,0),
}
NORTH = ['rellekka','misc','etc']
TACKLE = {
    309: ['bank','gerrant','shilo',*NORTH],
    314: ['bank','gerrant','shilo','shantay','guild','drop-chicken',*NORTH],
    311: ['bank','gerrant','catherby',*NORTH,'spawn-2605-3396'],
    301: ['bank','gerrant','catherby',*NORTH,'spawn-2608-3397'],
}


def _fish_plan(d, item, src):
    raw = {309:335,314:335,311:359,301:377}.get(item,item)
    route = f'fish-{raw}'
    tool = 309 if raw in (331,335) else 301 if raw == 377 else 311
    gear = [tool,314] if tool == 309 else [tool]
    pos = [2716,3531] if tool == 309 else [2845,3433]
    denied = ORDER[:ORDER.index(route)]
    if item in TACKLE and src != 'held':
        gear.remove(item)
        d['provider'] = f'tackle-{item}-{src}'
        rank = TACKLE[item].index(src)
        denied += [f'tackle-{item}-{key}' for key in TACKLE[item][:rank]]
        if src == 'bank':
            pos, d['bank'] = BANK, items([item])
            # Interrupt just the bank withdrawal. Keep all other gear sources
            # unavailable so an unrelated purchase or farm pickup cannot pass.
            d['deniedGear'] = [f'tackle-{item}-{key}' for key in TACKLE[item][1:]]
        elif src.startswith('spawn-'):
            d['ground'] = list(map(int,src.split('-')[1:]))
            pos = [2606,3396] if item==311 else [2608,3397]
        elif src=='drop-chicken':
            pos = SHOPS['chicken']
        else:
            shop,npc,x,z,_ = TACKLE_SHOPS[src]
            pos = [x,z]
            d.update(coins=500, tackle=dict(shop=shop,id=item,npc=npc))
            if src=='shilo':
                d['varps'].update({'116':15,'175':12,'17':0,'31':0})
            if src in NORTH:
                d['varps'].update({'347':10,'17':0,'31':0})
    d['skills']['Fishing'] = 76 if raw==383 else 68 if src=='guild' or src.startswith('spawn-') else 53
    # Both catches are eligible for a one-feather gear case. A raw-material
    # case requires its exact fish, even after a run of other catches.
    excluded = {329,333} if tool==309 else {RAW[raw]}
    inv = items([1265,2149,*[m for m in MEALS if m not in excluded][:7],*gear])
    if item in (331,335):
        next(e for e in inv if e['id']==314)['count'] = 12
    d.update(fishingTool=tool, position=dict(x=pos[0],z=pos[1],level=0), raw=raw, output=RAW[raw],
             mealRoute=route, unavailableMeals=denied, inventory=inv)
    return d


VESSELS = json.loads((Path(__file__).resolve().parents[3]/'tasks'/'food-vessels.json').read_text())


# Avoid starting on a blocked object. Preserve the original source square for pickup proof.
VESSEL_START = {(3210,3212):(3210,3211), (3232,3399):(3232,3400), (3144,3449):(3144,3448),
                (3216,9625):(3216,9624), (2518,3035):(2518,3036)}
# Starts with no confirmed walk back to the mill or cow. Supply exactly one Lumbridge teleport.
VESSEL_RETURN = {(2309,9801),(2371,3127),(2371,3128),(2428,3079),(2428,3080),(2633,9908),
                 (3355,9760),(3356,9755),(3358,9757),(3355,9824),(3356,9819),(3358,9821),
                 (2518,3035),(2509,3639),(2199,3257)}


def _vessel(item, src):
    """Keep seven existing meals and remove just the empty container from the held-input case."""
    d = _plan(item, {'id':'held'})
    d.update(source=src, force=src, stock=[])
    sites = [s for s in VESSELS if s['itemId']==item]
    if item == 1925:
        sites.append(dict(itemId=1925, source='empty', tile=[3255,3288], level=0))
    keys = [s['source'] for s in sites]
    if src not in keys:
        if src.startswith('drop-'):
            return _gap(d,'Require credited loot, exact pickup, vessel use and recovered containers.')
        return _gap(d,'No supported access and verified purchase for this merchant.')
    i = keys.index(src)
    site = sites[i]
    prefix = 'vessel-' + str(item) + '-'
    earlier = ['cake-bank']
    if item in (1931,1933):
        earlier += ['cake-flour-khazard','cake-flour-frenita','cake-flour-wydin','cake-flour-hudo']
    else:
        d['nested'] = 'cake-bucket'
    if item == 1931:
        earlier.append('cake-flour-razmire')
    excluded = [prefix + k for k in keys[:i]]
    d['unavailableMeals'] += earlier + excluded
    d['vessel'] = dict(site, provider=prefix+src, earlier=earlier, excluded=excluded)
    d['inventory'] = [row for row in d['inventory'] if row['id']!=item]
    if site.get('remote'):
        return remote_plan(d)
    tile = tuple(site['tile'])
    x,z = VESSEL_START.get(tile,site.get('approach',site['tile']))
    if tile in VESSEL_RETURN:
        d['inventory'] += [dict(id=557,count=1),dict(id=563,count=1)]
        d['returnSpell'] = item
        d['equipment'].append(dict(id=1381, count=1, slot=3))
    d['position'] = dict(x=x,z=z,level=site['level'])
    if site.get('hat'):
        d['equipment'].append(dict(id=1949,count=1,slot=0))
    if site.get('quest'):
        extra = {7367:{}, 8115:{'302':60,'31':0}, 10115:{'347':10,'17':0,'31':0},
                 7352:{'165':29,'68':16,'17':0,'31':0,'29':0}, 10135:{'351':10,'17':0},
                 8576:{'328':15,'161':10,'144':0,'178':0}}
        d['varps'].update(extra[site['quest']])
        if site['quest']==8576:
            d['skills']['Agility'] = 70
    if site.get('shop'):
        d['stock'] = [dict(shop=site['shop'],id=item,count=0)]
    elif src=='empty':
        d['inventory'] += items([1929,1935])
    else:
        d['ground'] = site['tile']
    return d


def _plan(item, source):
    """Use a real one-meal deficit. Return the reason when no provider exists."""
    src = source['id']
    if (item,src) in CAKE_DROPS:
        return cake_drop_plan(_plan(item, {'id':'held'}), src, ORDER)
    if (item in (1925,1931) and src not in ('held','bank')) or (item,src)==(1933,'razmire'):
        return _vessel(item, src)
    d = dict(group='coins' if item == 995 else 'meal', itemId=item, source=src,
             item=item, force=src, disableEarlier=True, bank=[], equipment=[], coins=0,
             varps={'188':1}, skills={'Cooking':99,'Thieving':99}, unavailableMeals=[],
             unavailableCoins=[], stock=[], burn=None, unproven=None, nested=None)
    if item==1949 and src!='worn':
        return chef_plan(d, ORDER, MEALS)
    if item in TACKLE or item in FISH and src=='fish':
        return _fish_plan(d,item,src)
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
                # m48_61, local tile (7, 5). Only the trip OUT to Bob belongs to this fixture.
                d['position'] = dict(x=3079,z=3909,level=0)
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
    if (item,src) in SITES:
        return ingredient_plan(_plan(item, {'id':'held'}),src)
    if item in MEALS and (src in DIRECT_ROUTES or src=='retained'):
        return direct_plan(d, ORDER)
    if item in MEALS:
        if src == 'held':
            route = 'inventory'
            pack.append(item)
        elif src == 'bank':
            d['bank'] = items([item])
        elif f'{src}-{item}' in COOKED_LOCAL:
            route = f'{src}-{item}'
        elif not route:
            return _gap(d,'No matching direct meal provider in food.ts.')
    elif item in RAW:
        if src in ('bank','held'):
            route = f'cook-{item}'
            if src == 'bank':
                d['bank'] = items([item])
            else:
                pack.append(item)
        elif f'{src}-{item}' in RAW_LOCAL or src in ('gerrant','wydin') and f'{src}-{item}' in ORDER:
            route = f'{src}-{item}'
        elif f'{src}-{item}' in DROP_FOOD or f'{src}-{item}' in THEFT:
            route = f'{src}-{item}'
        elif src in ('drop-cow','drop-chicken'):
            route = src[5:]
        else:
            return _gap(d,'Raw stock provider missing from food-cooking.ts. Require a genuine input gain and conversion.')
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
        if item in (1947,1931) or (item == 1933 and src in ('mill','bin')):
            if src not in ('held','bank','pick','mill','bin'):
                return _gap(d,'No matching mill provider.')
            d['nested'] = 'cake-flour-mill'
            d['mill'] = 'lumbridge-flour-bin' if src == 'bin' else 'lumbridge-grain-and-hopper'
            pos = [3166,3306]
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
                d['equipment'].append(dict(id=1949,count=1,slot=0))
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
    if route in DROP_FOOD or route in THEFT:
        d['unavailableMeals'] = [r for r in ORDER if r != route]
        raw = item
        if route in DROP_FOOD:
            pos = DROP_FOOD[route][1]
            d['skills'].update(Attack=99, Strength=99, Defence=99, Hitpoints=99, Prayer=99)
            if route in RARE_DROP:
                d['directDrop'] = route
            if src == 'drop-werewolf':
                d['varps'].update({'302':60,'31':0})
        elif src == 'castle':
            pos, level = [2589,3291], 1
        else:
            pos = FISH_STALL[src][-2:]
            d['stallRoll'] = dict(loc=FISH_STALL[src][0],raw=item)
            d['varps'].update({'347':10,'17':0,'31':0})
    elif route in RAW_LOCAL or route in COOKED_LOCAL:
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
            if d['group'] == 'coins':
                # Bind Bob's bronze pickaxe exclusions to the targeted replay.
                from pickaxe_cases import pickaxe_for_bob
                d['pickaxeOptions'] = pickaxe_for_bob(suite)
            d.update(earlier=list(earlier), stimulus=src['fault'],
                     unproven=[d['unproven']] if d['unproven'] else [])
            earlier.append(src['id'])
            if (d['group']=='meal' and d['source']=='bank' and item != 1891 and not d['unproven']):
                d['interrupt'] = item
                d['unavailableMeals'] = [m for m in ORDER if m != d['mealRoute']] + d.get('deniedGear',[])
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
    denied = d['unavailableMeals']
    if d.get('chefSource'):
        # Keep nested exclusions and prevent a failed guild attempt from
        # funding or gathering an unrelated meal in this isolated fixture.
        later = ORDER[ORDER.index(d['mealRoute']) + 1:]
        denied = list(dict.fromkeys([*denied, *later]))
    return dict(group=d['group'],unavailableMeals=denied,unavailableCoins=d['unavailableCoins'],
                contestWest=d['group']=='coins' and d['source']=='ground-local',
                bite=d.get('bite'), direct=d.get('direct'),
                interrupt=d.get('interrupt'), itemId=d['itemId'], ground=d.get('ground'), npcIds=NPCS.get(d['source']))


def meal_world(case):
    d = case['fixture']
    return dict(stock=d['stock'],burn=d['burn'],grocery=d.get('grocery') or d.get('eggStore'),tackle=d.get('tackle'),returnSpell=d.get('returnSpell'),
                remoteReturn=d.get('remoteReturn'),
                stallRoll=d.get('stallRoll'), bite=d.get('bite'), directDrop=d['source'] if d.get('direct')=='drop' else d.get('directDrop'))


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
    if d.get('chefSource'):
        require(all(e['source']==route for e in rows('requirement-source-outcome',goal='food')),
                'Unrelated meal attempt during guild recipe')
        skipped.update(e['source'] for e in rows('food-cake-skip',reason='Unavailable in isolated Heroes I02 fixture')
                       if first<=e['state']['tick']<=last)
        skipped.update(e['source'] for e in rows('requirement-source-skipped',goal='chef hat',itemId=1949,
                       reason='Unavailable in isolated Heroes I02 fixture'))
    if d.get('cakeDrop'):
        denied, restricted = cake_drop_restrictions(d,ORDER,first,last,rows,require)
        skipped.update(restricted)
    if d.get('fishingTool'):
        skipped.update(e['source'] for e in rows('food-tackle-skip',reason='Unavailable in isolated Heroes I02 fixture')
                       if first<=e['state']['tick']<=last)
    if site := d.get('vessel'):
        blocked = {e['source'] for e in rows('requirement-source-skipped',itemId=item,
                   reason='Unavailable in isolated Heroes I02 fixture')}
        require(set(site['excluded'])<=blocked, 'Earlier vessel providers were not excluded')
        skipped.update(blocked)
    if ingredient := d.get('ingredient'):
        restricted = {e['source'] for e in rows('food-cake-skip',reason='Unavailable in isolated Heroes I02 fixture')
                      if first<=e['state']['tick']<=last}
        require(set(ingredient['earlier'])<=restricted, 'Missing earlier egg or milk restrictions')
        skipped.update(restricted)
    if d.get('grocery') or d.get('vessel'):
        restricted = {e['source'] for e in rows('food-cake-skip',reason='Unavailable in isolated Heroes I02 fixture')
                      if first<=e['state']['tick']<=last}
        require(set((d.get('grocery') or d['vessel'])['earlier'])<=restricted, 'Missing ingredient restrictions')
        skipped.update(restricted)
    if route in DROP_FOOD or route in THEFT:
        require(set(denied)==set(ORDER)-{route} and
                all(e['source']==route for e in rows('requirement-source-outcome',goal='food')),
                'Non-isolated food encounter')
        denied = ORDER[:ORDER.index(route)]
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
    if d.get('ingredient',{}).get('region')=='entrana':
        proof['mainlandTool'] = verify_entrana_kit(start,loadout[0],last,dispatch,one,require)
    else:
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
            if src!='rogue':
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
        if src=='rogue':
            proof['reserve'] = verify_rogue_reserve(initial,start,end,rows,one,require,_counts,proof,fault,trade)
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
        if item in (309,314) and end[329]==1:
            raw,output = 331,329
        if d.get('direct')=='bite':
            proof['tick']=last  # the retained item appears on the post-heal recount
        require(end[output]==1 and start[output]==int(route=='inventory' and not d.get('bite')), 'Wrong final meal')
        if src in ('held','worn'):
            require(achieved==1 and (worn[item] if src=='worn' else start[item])==1, 'Missing held input')
            proof.update(tick=first,origin='worn' if worn[item] else 'pack')
        else:
            require(not achieved, 'Ingredient already held')
            expected_gain = (5,15) if (item,src)==(314,'drop-chicken') else (1,)
            match = next((e for e in snapshots if _counts(e['inventory'])[item] in expected_gain),None)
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
        if tool := d.get('fishingTool'):
            # Verify the selected provider, cast and resulting raw inventory
            # independently. A dispatched action or fishing XP alone is insufficient.
            lure = tool == 309
            expected_npc = (317 if src=='shilo' else 315) if lure else (
                312 if d.get('ground') else 322 if raw==383 else 321)
            option,index = ('Lure',1) if lure else ('Cage',1) if tool==301 else ('Harpoon',3)
            catches = rows('food-fishing-catch',source=route,tool=tool,raw=d['raw'])
            require(catches and catches[-1]['caught']==raw and
                    (item in TACKLE or raw==item), 'Requested fish missing')
            first_cast = catches[0]['before']['tick']
            require(gain['state']['tick']<=first_cast<=gain['resultState']['tick'], 'Cast outside successful attempt')
            for gear in ([tool,314] if lure else [tool]):
                provider = d.get('provider','held') if gear==item else 'held'
                held = [e for e in rows('food-tackle',itemId=gear,source=provider)
                        if gain['state']['tick']<=e['state']['tick']<=first_cast]
                have = achieved if gear==item else start[gear]
                require(len(held)==1 and held[0]['before']==start[gear] and held[0]['after']==have and
                        held[0]['acquired']==have-start[gear] and have>=1, 'Missing exact fishing gear')
                proof.setdefault('gear',[]).append(held[0])
            supply = (achieved if item==314 else start[314])
            require(end[tool]==1 and end[314]==supply-int(lure)*len(catches) and end[1583]==start[1583],
                    'Tackle or bait balance changed')
            last_tick = first_cast
            totals = Counter()
            for c in catches:
                caught, t, u = c['caught'], c['before']['tick'], c['after']['tick']
                require(caught in ({331,335} if lure else {359,371} if d['raw'] in (359,371) else {raw}) and
                        c['npcId']==expected_npc and c['option']==option and c['opIndex']==index and
                        c['baitBefore']==supply and c['baitAfter']==supply-int(lure) and
                        last_tick<=t<=u<=gain['resultState']['tick'], 'Wrong spot, catch or bait')
                actions = [a for a in rows('interactNpc',kind='action',outcome='dispatched')
                           if (a.get('target') or {}).get('id')==expected_npc and a.get('option')==option and
                           a['parameters'].get('npcIndex')==c['npcIndex'] and a['parameters'].get('optionIndex')==index
                           and t<=a['before']['tick']<=u and a['before']['player']['plane']==0]
                supply -= int(lure)
                totals[caught] += 1
                observed = [e for e in snapshots if t<=e['tick']<=u and
                            _counts(e['inventory'])[caught]==totals[caught] and
                            _counts(e['inventory'])[314]==supply and _counts(e['inventory'])[tool]==1]
                require(actions and observed, 'Cast or independent catch snapshot missing')
                proof.setdefault('casts',[]).append(dict(action=actions[-1],result=c,inventory=observed[0]))
                last_tick = u
            require(totals[raw]==1 and all(end[k]==v-int(k==raw) for k,v in totals.items()), 'Unexplained bycatch')
            if sale := d.get('tackle'):
                native = one('heroes-meal-engine',event='tackle',shop=sale['shop'],id=item,level=0)
                trade = purchase('food',d['provider'],item,start[995])
                merchant = [a for a in rows('interactNpc',kind='action',outcome='dispatched')
                            if (a.get('target') or {}).get('id')==sale['npc'] and (a.get('option') or '').lower()=='trade']
                require(merchant and first<=merchant[-1]['before']['tick']<=trade['stock']['state']['tick'] and
                        trade['stock']['stock']==native['count']>0 and trade['sale']['state']['tick']<=first_cast,
                        'Unproven native tackle sale')
                proof.update(trade=trade,merchant=merchant[-1],native=native)
                if src in ('misc','etc'):
                    arrival = one('food-longship-return',source=d['provider'],itemId=item)
                    p = arrival['after']['player']
                    require([p['x'],p['z'],p['plane']]==[2629,3692,0] and trade['sale']['state']['tick']<=
                            arrival['after']['tick']<=first_cast, 'Missing return with gear')
                    proof['return'] = arrival
                if src=='shilo':
                    require(initial['questJournal']['7376']=='complete' and
                            start[995]-trade['sale']['coinsSpent']>=40, 'Missing village access or fare')
                if src=='rellekka':
                    require(initial['questJournal']['10115']=='complete','Missing Fremennik access')
            if src=='guild' or d.get('ground'):
                require(any(s['name']=='Fishing' and s['level']>=68 for s in initial['skills']), 'Missing guild access')
            if d.get('ground'):
                x,z = d['ground']
                pickup = dispatch('pickupItem',itemId=item,x=x,z=z)
                took = one('food-tackle-pickup',source=d['provider'],itemId=item,x=x,z=z)
                scans = rows('heroes-ground-filter',id=item)
                require(took['result']['success'] and pickup['before']['player']['plane']==0 and
                        first<=pickup['before']['tick']<=took['state']['tick']<=first_cast and
                        any([x,z] in e['kept'] for e in scans) and all(t==[x,z] for e in scans for t in e['kept']),
                        'Missing exact Guild spawn')
                proof.update(pickup=pickup,ground=took)
                fault['visible'] = next(e for e in scans if e['kept'])
            if src=='drop-chicken':
                pickup = dispatch('pickupItem',itemId=314)
                kills = [k for k in rows('combat-kill',targetType='npc',evidence='server_credit')
                         if k.get('targetName','').lower()=='chicken' and k['level']==0 and
                         k['x']==pickup['parameters']['x'] and k['z']==pickup['parameters']['z'] and
                         first<=k['tick']<=pickup['before']['tick']<=first_cast]
                require(kills and achieved in (5,15), 'Missing credited chicken feather drop')
                attack = dispatch('interactNpc',npcIndex=kills[-1]['targetIndex'])
                require(attack['target']['id']==kills[-1]['targetId'] and attack['option'].lower()=='attack'
                        and attack['before']['tick']<=kills[-1]['tick'], 'Missing chicken attack')
                proof.update(attack=attack,kill=kills[-1],pickup=pickup)
        if raw:
            cooked = one('food-cooking',raw=raw,cooked=output,consumed=1,acquired=1,burned=0)
            require(any(_counts(e['inventory'])[raw]==1 and e['tick']<=cooked['state']['tick']
                        for e in snapshots) and not end[raw], 'Raw input not observed or consumed')
            proof['cooked'] = cooked
            if raw!=1889:
                supplies = rows('food-cooking-input',source=route,raw=raw,cooked=output,after=1)
                require(supplies and supplies[-1]['state']['tick']<=cooked['state']['tick'], 'Missing input')
                proof['input'] = supplies[-1]
                if route in DROP_FOOD:
                    loot = one('food-drop-received',source=route,itemId=raw,evidence='server_credit',before=0,after=1)
                    require(loot['npcId'] in DROP_FOOD[route][0] and loot['level']==0, 'Unexpected drop target')
                    if src=='drop-werewolf':
                        require(initial['questJournal']['8115']=='complete' and
                                loot['initialNpcId'] in (loot['npcId'],loot['npcId']-6), 'Wrong Canifis encounter')
                    kill = one('combat-kill',targetType='npc',evidence='server_credit',targetId=loot['npcId'],
                               targetIndex=loot['npcIndex'],x=loot['x'],z=loot['z'],level=0,tick=loot['killTick'])
                    pickup = dispatch('pickupItem',itemId=raw,x=loot['x'],z=loot['z'])
                    attacks = [e for e in rows('interactNpc',kind='action',outcome='dispatched')
                               if e['parameters'].get('npcIndex')==loot['npcIndex'] and
                               (e.get('target') or {}).get('id')==loot['initialNpcId'] and
                               (e.get('option') or '').lower()=='attack' and
                               first<=loot['attackTick']<=e['before']['tick']<=kill['tick']]
                    require(attacks and kill['tick']<=pickup['before']['tick']<=loot['state']['tick']
                            <=supplies[-1]['state']['tick'], 'Missing ordered attack, credit and pickup')
                    if route in RARE_DROP:
                        rolls = rows('heroes-meal-engine',event='direct-roll',source=route)
                        miss = one('food-drop-missing',source=route,itemId=raw,evidence='server_credit')
                        miss_kill = one('combat-kill',targetType='npc',evidence='server_credit',targetId=miss['npcId'],
                                        targetIndex=miss['npcIndex'],x=miss['x'],z=miss['z'],level=0,tick=miss['killTick'])
                        retry = rows('requirement-source-outcome',goal='food',source=route,outcome='failed',acquired=0)
                        require([r['selected'] for r in rolls]==[0,RARE_DROP[route]] and
                                [r['tick'] for r in rolls]==[miss_kill['serverTick'],kill['serverTick']] and
                                all(0<=r['rolled']<r['bound']==(512 if src=='drop-werewolf' else 128) for r in rolls) and
                                all(all(r[k]==e[k] for k in ('npcId','npcIndex','x','z','level'))
                                    for r,e in zip(rolls,(miss,loot))) and
                                any(miss['state']['tick']<=r['resultState']['tick']<=loot['attackTick'] for r in retry),
                                'Missing credited miss and subsequent retry')
                        fault.update(rolls=rolls,miss=miss,missKill=miss_kill)
                    proof.update(attack=attacks[0],kill=kill,pickup=pickup,drop=loot)
                if route in THEFT:
                    castle = src=='castle'
                    loc,x,z,sx,sz = (2570,2588,3291,2589,3291) if castle else FISH_STALL[src]
                    theft = one('food-theft',source=route,itemId=raw,loc=loc,x=x,z=z,level=int(castle),acquired=1)
                    click = dispatch('interactLoc',locId=loc,x=x,z=z,optionIndex=2)
                    player = click['before']['player']
                    require([player['x'],player['z'],player['plane']]==[sx,sz,int(castle)] and
                            first<=theft['before']['tick']<=click['before']['tick']<=theft['after']['tick']
                            <=supplies[-1]['state']['tick'], 'Wrong theft tile or dispatch order')
                    require(any(s['name']=='Thieving' and s['level']>=(72 if castle else 42)
                                for s in initial['skills']), 'Insufficient Thieving level')
                    if castle:
                        landing = theft['after']['player']
                        require([landing['x'],landing['z'],landing['plane']]==[2696,3281,0] and
                                [theft['coins'],theft['ore'],theft['gem']]==[1000,1,1] and
                                [end[i]-start[i] for i in (995,449,1623)]==[1000,1,1], 'Missing chest rewards or landing')
                    else:
                        require(initial['questJournal']['10115']=='complete', 'Missing Fremennik access')
                        rolls = rows('heroes-meal-engine',event='stall-roll',loc=loc,raw=raw,x=x,z=z)
                        expected_rolls = ({331:[(20,6)],359:[(20,0),(6,1)],377:[(20,0),(6,0)]} if loc==4277 else
                                          {377:[(20,19)],359:[(20,0),(19,14)],331:[(20,0),(19,0)]})
                        require([(r['bound'],r['selected']) for r in rolls]==expected_rolls[raw] and
                                all(0<=r['rolled']<r['bound'] for r in rolls), 'Unconfirmed native stall rolls')
                        fault['rolls'] = rolls
                        if src in ('stall-misc','stall-etc'):
                            arrival = one('food-longship-return',source=route,itemId=item)
                            player = arrival['after']['player']
                            require([player['x'],player['z'],player['plane']]==[2629,3692,0] and
                                    theft['after']['tick']<=arrival['after']['tick']<=supplies[-1]['state']['tick'],
                                    'Missing return voyage from stall')
                            proof['return'] = arrival
                    proof.update(theft=theft,click=click)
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
                if src=='bank' and item!=1949:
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
            if d.get('cakeDrop'):
                verify_cake_drop(d,initial,final,first,last,snapshots,rows,one,require,proof,fault,end)
            if d.get('vessel') and d.get('remoteReturn'):
                verify_remote(d,initial,final,first,last,rows,one,require,proof,fault,purchase,snapshots,cooked)
            elif site := d.get('vessel'):
                provider = site['provider']
                outcome = one('requirement-source-outcome',itemId=item,source=provider,before=0,requested=1,
                              acquired=1,after=1,remaining=0,outcome='complete')
                gain = one('food-cake-source',source='cake-pot' if item==1931 else 'cake-bucket',
                           itemId=item,before=0,after=1,acquired=1,remaining=0)
                require(len(rows('requirement-source-outcome',itemId=item))==1 and not entry['bank']
                        and not gain.get('reason') and gain['state']['tick']<=proof['tick']<=gain['resultState']['tick'],
                        'Mixed vessel routes, bank stock or unmatched container gain')
                if site.get('quest'):
                    require(initial['questJournal'][str(site['quest'])]=='complete', 'Missing access quest')
                if site.get('hat'):
                    require(any(e['slot']==0 and e['id']==1949 for e in initial['equipment']), 'Missing chef’s hat')
                convert = one('food-cake-source',source='cake-flour-mill' if item==1931 else 'cake-milk',
                              itemId=1933 if item==1931 else 1927,before=0,after=1,acquired=1,remaining=0)
                converted = [e for e in snapshots if convert['state']['tick']<=e['tick']<=convert['resultState']['tick']
                             and _counts(e['inventory'])[convert['itemId']]==1 and not _counts(e['inventory'])[item]]
                require(converted and gain['resultState']['tick']<=convert['state']['tick'] and
                        not convert.get('reason') and not proof['mix'].get('reason') and
                        convert['resultState']['tick']<=proof['mix']['state']['tick']<=
                        proof['mix']['resultState']['tick']<=cooked['state']['tick']<=loadout[0]['state']['tick'] and
                        end[1931]==end[1925]==end[1887]==1 and not any(end[k] for k in (1933,1927,1944,1889,1947)),
                        'Incomplete vessel conversion, mix, bake or returned kit')
                proof.update(container=gain,provider=outcome,conversion=convert,converted=converted[0])
                destination = (3166,3306,4) if item==1931 else (3255,3288,5)
                x,z,tolerance = destination
                arrivals = [e for e in rows('travel-route-outcome',outcome='complete',
                            destination=dict(x=x,z=z,level=0))
                            if convert['state']['tick']<=e['tick']<=converted[0]['tick'] and
                            e['end']['level']==0 and max(abs(x-e['end']['x']),abs(z-e['end']['z']))<=tolerance]
                require(arrivals,'No arrival at the mill or cow with an empty container')
                proof['arrival'] = arrivals[0]
                if d.get('returnSpell'):
                    runes = [557,563]
                    cast = dispatch('clickComponent',componentId=1167)
                    landing = one('heroes-meal-engine',event='landing',id=item,count=1,level=0)
                    require([_counts(proof['observation']['inventory'])[k] for k in runes]==[1,1]
                            and all(any(i['id']==1381 and i['slot']==3 for i in s['equipment']) for s in (initial,final))
                            and not any(_counts(converted[0]['inventory'])[k] for k in runes)
                            and convert['state']['tick']<=cast['before']['tick']<=arrivals[0]['tick']
                            and max(abs(landing['x']-3221),abs(landing['z']-3218))<=2,
                            'Missing return cast, exact rune debit or live landing')
                    proof.update(cast=cast,landing=landing)
                if 'shop' in site:
                    shop, level = site['shop'], site['level']
                    native = one('heroes-meal-engine',event='vessel',shop=shop,id=item,count=site['stock'],level=level)
                    dry = one('food-shop-stock',source=provider,itemId=item,rowPresent=True,stock=0,coins=start[995])
                    closed = one('vessel-shop-empty',source=provider,itemId=item,before=0,coins=start[995])
                    release = one('heroes-meal-engine',event='release',shop=shop,id=item,count=1,slot=native['slot'])
                    require(len(actual)==1 and native['tick']<=actual[0]['tick']<=release['closedAfter']<release['tick']
                            and native['slot']==actual[0]['slot'], 'Unverified depletion or restock')
                    trade = purchase('food',provider,item,start[995])
                    stock,sale,buy = trade['stock'],trade['sale'],trade['dispatch']
                    sold = one('heroes-meal-engine',event='sold',shop=shop,id=item,slot=native['slot'],count=0,
                               carried=1,paid=sale['coinsSpent'],level=level)
                    require(release['tick']<sold['tick'], 'No observed depletion after release')
                    views = [e for e in rows('interactNpc',kind='action',outcome='dispatched')
                             if (e.get('target') or {}).get('id')==site['npcId'] and
                             (e.get('option') or '').lower()=='trade']
                    require(len(views)==2 and len(rows('food-shop-stock',itemId=item))==2 and
                            len(rows('shopBuy',kind='action',outcome='dispatched'))==1 and
                            stock['stock']==1 and buy['parameters']==dict(slot=native['slot'],amount=1) and
                            first<=views[0]['before']['tick']<=dry['state']['tick']<=closed['state']['tick']<
                            views[1]['before']['tick']<=stock['state']['tick']<=buy['before']['tick']<=proof['tick']<=
                            sale['state']['tick']<=gain['resultState']['tick'] and
                            all(e['player']['plane']==level for e in [views[0]['before'],views[1]['before'],
                                dry['state'],closed['state'],stock['state'],buy['before'],sale['state']]) and
                            sale['coinsSpent']==gain['coinsSpent']==start[995]-_counts(proof['observation']['inventory'])[995],
                            'Wrong seller, plane, debit, retry or purchase sequence')
                    proof.update(trade=trade,merchant=views,sold=sold)
                    fault.update(native=native,empty=dry,closed=closed,release=release)
                elif src=='empty':
                    transfer = one('vessel-transfer',source=provider,itemId=item,ids=[1929,1935,1925,1937],
                                   before=[1,1,0,0],after=[0,0,1,1])
                    action = dispatch('useItemOnItem',sourceSlot=transfer['sourceSlot'],targetSlot=transfer['targetSlot'])
                    seen = _counts(proof['observation']['inventory'])
                    require((action.get('item') or {}).get('id')==1929 and start[1929]==start[1935]==seen[1937]==1
                            and not start[1937] and not seen[1929] and not seen[1935] and
                            first<=action['before']['tick']<=proof['tick']<=transfer['state']['tick']<=convert['state']['tick'],
                            'No water transfer before spare bucket use')
                    proof.update(transfer=transfer,action=action)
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
                if supply['count']!=0 or supply['id'] in (1925,1931) or supply['shop']=='razmiregeneralstore':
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
                verify_chef(d,initial,final,first,rows,one,require,purchase,proof,fault)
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
        if d.get('direct'):
            verify_direct(d,initial,final,first,last,rows,one,require,proof,fault)
        elif d.get('ground') and not d.get('fishingTool'):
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
            if site := d.get('vessel'):
                pickup = dispatch('pickupItem',itemId=item,x=x,z=z)
                received = proof['ground']
                require(received['source']==site['provider'] and received['gained']==1 and
                        received['level']==site['level']==pickup['before']['player']['plane'] and
                        first<=fault['visible']['tick']<=pickup['before']['tick']<=proof['tick']<=received['state']['tick']
                        and (item!=1925 or [x,z] in fault['miss']['candidates'] and
                             first<=fault['miss']['tick']<fault['visible']['tick']), 'Wrong spawn, floor or miss sequence')
                proof['pickup'] = pickup
        if d.get('ingredient'):
            verify_ingredient(d,initial,end,snapshots,rows,one,dispatch,require,_counts,purchase,proof,fault)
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
