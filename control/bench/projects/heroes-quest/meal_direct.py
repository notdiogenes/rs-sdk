"""Seed and verify cooked drops, exact ground food and retained bites in meal_cases."""
from collections import Counter

# id, spawn tile, nearby starting tile, plane
GROUND = {
    'spawn-2975-3381': (2140, (2975,3381), (2975,3382), 1),
    'spawn-2691-3203': (1895, (2691,3203), (2691,3204), 0),
    'spawn-2691-3218': (1895, (2691,3218), (2691,3217), 0),
}
# id, NPC types, starting tile, first satisfying random(128) result.
# See server/content/scripts/drop tables/scripts and the matching *.jm2 zones.
DROPS = {
    'drop-viking-guard': (1891, [1317,1318], (2644,3676), 79),
    'drop-barbarian': (2142, [12,17], (3078,3418), 89),
    'drop-imp': (2142, [708], (3013,3314), 59),
    'drop-greater-demon': (361, [83], (2615,9424), 115),
    'drop-black-demon': (379, [84], (2703,9484), 116),
    'drop-fire-giant': (379, [110], (2659,9482), 110),
}
DIRECT_ROUTES = [*GROUND, *DROPS]
BITE = {1893:1891, 1895:1893}
RUNES = {555:1,563:1}


def direct_plan(d, order):
    item, src = d['itemId'], d['source']
    # Keep all other edible IDs constant. Every retained cake begins with one
    # predecessor at the first edible slot, never its requested remainder.
    ids = [1265,2149]
    extra = []
    level = 0
    if src == 'retained':
        bite = BITE[item]
        x,z = 2837,3517
        ids.append(bite)
        d.update(direct='bite', bite=bite, mealRoute='inventory')
    else:
        d.update(mealRoute=src, unavailableMeals=order[:order.index(src)])
        if src in GROUND:
            target, tile, (x,z), level = GROUND[src]
            d.update(direct='spawn', ground=list(tile))
        else:
            target, n, (x,z), roll = DROPS[src]
            d.update(direct='drop', types=n, roll=roll)
            d['skills'].update(Attack=99,Strength=99,Hitpoints=99,Defence=99,Prayer=99)
            d['equipment'] = [dict(slot=k,id=i,count=1) for k,i in
                              ((0,1163),(2,1725),(3,1333),(4,1127),(5,1201),(7,1079))]
            if src=='drop-viking-guard':
                d['varps'].update({'347':10,'17':0,'31':0})
        if target != item:
            raise ValueError('Direct source does not produce the requested meal')
        if level or z>=6400:
            d['equipment'] = [i for i in d['equipment'] if i['slot'] != 3]
            d['equipment'].append(dict(id=1381, count=1, slot=3))
            extra = [dict(id=i,count=n) for i,n in RUNES.items()]
    ids.extend(i for i in (379,333,329,361,373,385,2142,2140) if i!=item)
    d.update(inventory=[dict(id=i,count=1) for i in ids[:9+int(src=='retained')]]+extra,
             position=dict(x=x,z=z,level=level),output=item,raw=None)
    return d

def verify_direct(d, initial, final, first, last, rows, one, require, proof, fault):
    """Caller separately checks inventory traces, quest state, loadout, reload and invocation count."""
    src, item = d['source'], d['itemId']
    def bag(entries):
        counts = Counter()
        for i in entries:
            counts[i['id']] += i['count']
        return counts
    def actions(name, **args):
        return [e for e in rows(name,kind='action',outcome='dispatched')
                if all(e['parameters'].get(k)==v for k,v in args.items())]
    initial_items = bag(initial['inventory'])
    require(all(initial['player'][field]==d['position'][key] for field,key in
                [('worldX','x'),('worldZ','z'),('level','level')]), 'Wrong direct starting tile')
    expected = initial_items.copy()
    expected[item] += 1
    require(initial_items[item]==0 and not d['bank'], 'Target available before direct source')
    if d['direct']=='bite':
        bite = d['bite']
        expected[bite] -= 1
        hp = one('heroes-meal-engine',event='injury',before=70,after=47,bite=bite)
        miss = one('heroes-bite-miss',id=bite,dispatched=False)
        action, = [e for e in actions('useInventoryItem',optionIndex=1)
                   if (e.get('item') or {}).get('id')==bite]
        loadouts = rows('quest-meal-loadout',target=8,carried=8,before=8,remaining=0,
                        source='inventory',requiredSlots=1)
        failed, actual = rows('heroes-ice-heal',id=bite)
        require(len(loadouts)==3 and not rows('requirement-source',goal='food') and
                not rows('requirement-source-outcome',goal='food'), 'Unexpected food route or missing recount')
        t0,t1,t2 = [v['state']['tick'] for v in loadouts]
        require(all(v['freeSlots']>=1 and {i['id'] for i in v['retained'] if i['carried']==1}>={1265,2149}
                    for v in loadouts), 'Missing protected supplies after bite')
        require(first<=t0<=miss['tick']<t1<=action['before']['tick']<=proof['tick']<=t2<=last and
                miss['lifeId']==initial['player']['lifeId'] and action['parameters']['slot']==miss['slot']==2 and
                failed['before']==failed['after']==miss['hp'] and
                actual['before']==action['before']['player']['hp']<=49 and actual['after']==actual['before']+4>49,
                'Missing failed bite, successful healing, or later recount')
        require(initial_items[bite]==1 and not bag(proof['observation']['inventory'])[bite] and
                final['player']['hp']>49 and not rows('pickupItem',kind='action'), 'Wrong retained cake')
        proof.update(bite=action,heal=actual,recount=loadouts[-1])
        fault.update(miss=miss,injury=hp,unchanged=failed)
    else:
        gain = proof['gain']
        require(gain['source']==src and gain['before']==7 and gain['after']==8 and
                gain['state']['tick']<=proof['tick']<=gain['resultState']['tick']<=last,
                'Wrong direct gain or tick')
        pickup, = actions('pickupItem',itemId=item)
        pos = pickup['parameters']
        level = d['position']['level']
        require(pickup['before']['player']['plane']==level and
                gain['state']['tick']<=pickup['before']['tick']<=proof['tick'], 'Pickup order or floor')
        proof['pickup'] = pickup
        if d['direct']=='spawn':
            x,z = d['ground']
            hidden = one('heroes-ground-filter',id=item,hold=True,kept=[])
            released = [v for v in rows('heroes-ground-filter',id=item,hold=False) if v['kept']]
            failed = rows('requirement-source-outcome',source=src,goal='food',outcome='failed',acquired=0)
            taken = one('food-direct-pickup',source=src,itemId=item,x=x,z=z,level=level,before=0,after=1)
            require(failed and released and [x,z] in hidden['candidates'] and
                    all(v['kept']==[[x,z]] for v in released) and
                    first<=hidden['tick']<=failed[0]['resultState']['tick']<released[0]['tick']<=
                    pickup['before']['tick']<=taken['state']['tick']<=gain['resultState']['tick'] and
                    (pos['x'],pos['z'])==(x,z) and taken['state']['player']['plane']==level,
                    'No confirmed contested spawn, retry and exact pickup')
            fault.update(miss=hidden,retry=failed[0])
            proof.update(released=released[0],taken=taken)
        else:
            rolls = rows('heroes-meal-engine', event='direct-roll', source=src)
            missing = one('food-drop-missing',source=src,itemId=item,evidence='server_credit')
            received = one('food-drop-received',source=src,itemId=item,before=0,after=1,evidence='server_credit')
            require([e['selected'] for e in rolls]==[0,d['roll']] and
                    missing['killTick']<received['attackTick'] and
                    (pos['x'],pos['z'])==(received['x'],received['z']) and
                    received['killTick']<=pickup['before']['tick']<=received['state']['tick']<=gain['resultState']['tick'],
                    'Missing real miss and recovery on credited tile')
            credits=[]
            for e,r in zip((missing,received),rolls):
                require(e['npcId'] in d['types'] and e['npcId']==r['npcId'] and
                        e['level']==r['level']==level and (e['x'],e['z'])==(r['x'],r['z']) and
                        e['npcIndex']==r['npcIndex'] and 0<=r['rolled']<r['bound']==128 and
                        first<=e['attackTick']<=e['killTick']<=e['state']['tick']<=last,
                        'Wrong NPC, drop location, roll or timing')
                kill = one('combat-kill',targetType='npc',targetIndex=e['npcIndex'],targetId=e['npcId'],
                           evidence='server_credit',tick=e['killTick'],serverTick=r['tick'],x=e['x'],z=e['z'],level=level)
                views = [v for v in actions('interactNpc',npcIndex=e['npcIndex'])
                         if (v.get('target') or {}).get('id')==e['npcId'] and
                         v.get('option','').lower()=='attack' and
                         e['attackTick']<=v['before']['tick']<=e['killTick']]
                require(views,'No live engagement for credited drop')
                credits.append(dict(kill=kill,attack=views[0]))
            fault.update(rolls=rolls,miss=missing)
            proof.update(credits=credits,received=received)
        if level or d['position']['z']>=6400:
            escape = one('food-direct-return',source=src,arrived=True)
            after=escape['after']['player']
            cast, = actions('clickComponent',componentId=1170)
            require(proof['tick']<=cast['before']['tick']<=escape['after']['tick']<=gain['resultState']['tick']
                    and after['plane']==0 and max(abs(after['x']-2965),abs(after['z']-3378))<=2,
                    'Falador return not verified')
            expected.subtract(RUNES)
            proof.update(escape=escape,cast=cast)
    require((final['player']['worldX'],final['player']['worldZ'],final['player']['level'])==(2837,3517,0),
            'Missing direct return to the slide')
    require(bag(final['inventory'])==+expected and bag(final['equipment'])==bag(initial['equipment']),
            'Unexpected inventory or equipment change after direct meal')
