"""Local native cake ingredient encounters. No quest progress or ingredients supplied by the probe."""
from collections import Counter

# NPC types, initial tile, random bound, first satisfying roll.
# See drop tables/scripts/{imp,white_knight,black_knight,tribesman}.rs2 and
# area_canifis/scripts/canafis_citizen.rs2, quest_viking/scripts/viking_citizen.rs2.
CAKE_DROPS = {
    (1944,'drop-imp'): ((708,), (2630,3210),128,36),
    (1933,'drop-imp'): ((708,), (2630,3210),128,89),
    (1933,'drop-white-knight'): ((19,), (2976,3339),128,124),
    (1933,'drop-black-knight'): ((178,179), (3028,3514),128,36),
    (1933,'drop-tribesman'): ((191,), (2731,3161),138,133),
    (1931,'drop-imp'): ((708,), (2630,3210),128,87),
    (1925,'drop-canafis-citizen'): (tuple(range(1024,1030)), (3497,3497),512,464),
    (1925,'drop-imp'): ((708,), (2630,3210),128,77),
    (1925,'drop-viking-citizen'): ((1306,1307,1308,1310,1311,1312), (2674,3675),512,483),
}
FLOUR_SHOPS = ['cake-flour-khazard','cake-flour-frenita','cake-flour-wydin','cake-flour-hudo','cake-flour-razmire']
PRECEDING = {
    1944: ['cake-egg', *['cake-egg-spawn-'+s for s in ('3229-3299','2851-3372','2852-3369',
           '2853-3370','3016-3295','3017-3295','3221-9596')], 'cake-egg-rellekka'],
    1933: [*FLOUR_SHOPS,'cake-flour-mill'],
    1931: [*FLOUR_SHOPS,'cake-pot'],
    1925: ['cake-bucket'],
}


def restrictions(item, provider, order):
    alternatives = [f'{src}-{item}' for i,src in CAKE_DROPS if i==item]
    earlier = ['cake-bank', *PRECEDING[item], *alternatives[:alternatives.index(provider)]]
    denied = [s for s in order if s!='cake-mix'] + earlier + alternatives[alternatives.index(provider)+1:]
    return denied, earlier


def cake_drop_plan(d, src, order):
    """Start with seven meals plus the OTHER recipe inputs and an empty bank."""
    item = d['itemId']
    _, (x,z), _, _ = CAKE_DROPS[item,src]
    provider = f'{src}-{item}'
    denied, _ = restrictions(item,provider,order)
    d.update(source=src, force=src, directDrop=provider, cakeDrop=True, nested=provider,
             unavailableMeals=denied, position=dict(x=x,z=z,level=0), stock=[])
    d['inventory'] = [r for r in d['inventory'] if r['id']!=item]
    d['skills'].update(Attack=99,Strength=99,Hitpoints=99,Defence=99,Prayer=99)
    hand = 1333
    if src=='drop-canafis-citizen':
        d['varps'].update({'302':60,'31':0})
        hand = 2952  # Required to keep the citizen's drop table on the first hit.
    if src=='drop-viking-citizen':
        d['varps'].update({'347':10,'17':0,'31':0})
    if src=='drop-tribesman':
        hand = 1381
        d['inventory'] += [dict(id=i,count=1) for i in (557,563)]
        d['remoteReturn'] = item
    d['equipment'] = [dict(slot=k,id=i,count=1) for k,i in
                      ((0,1163),(2,1725),(3,hand),(4,1127),(5,1201),(7,1079))]
    return d


def cake_drop_restrictions(d, order, first, last, rows, require):
    provider = f"{d['source']}-{d['itemId']}"
    denied, earlier = restrictions(d['itemId'],provider,order)
    require(d['directDrop']==d['nested']==provider and set(d['unavailableMeals'])==set(denied),
            'Incomplete encounter restrictions')
    restricted = {e['source'] for e in rows('food-cake-skip',reason='Unavailable in isolated Heroes I02 fixture')
                  if first<=e['state']['tick']<=last}
    require(set(earlier)<=restricted and all(e['source']=='cake-mix' for e in rows('requirement-source-outcome',goal='food')),
            'Unconfirmed ingredient restrictions or a different meal provider')
    return order[:order.index('cake-mix')], restricted


def verify_cake_drop(d, initial, final, first, last, snapshots, rows, one, require, proof, fault, end):
    item, src, provider = d['itemId'], d['source'], d['nested']
    ids, (x,z), bound, hit = CAKE_DROPS[item,src]
    p = initial['player']
    require((p['worldX'],p['worldZ'],p['level'])==(x,z,0) and not d['bank'] and
            not rows('food-cake-bank') and len(rows('food-cake-source', itemId=item))==1,
            'Unexpected initial position, bank or ingredient acquisition')
    if src=='drop-canafis-citizen':
        require(initial['questJournal']['8115']=='complete' and
                any(i['slot']==3 and i['id']==2952 for i in initial['equipment']), 'Unconfirmed Canifis form')
    def pack(event):
        counts=Counter()
        for r in event['inventory']:
            counts[r['id']] += r['count']
        return counts
    def actions(name, **params):
        return [e for e in rows(name,kind='action',outcome='dispatched')
                if all(e['parameters'].get(k)==v for k,v in params.items())]
    gain, mix, bake = proof['nested'], proof['mix'], proof['cooked']
    require(gain['itemId']==item and gain['before']==0 and gain['after']==gain['requested']==1 and
            not gain.get('reason') and not mix.get('reason'), 'Unconfirmed ingredient gain or recipe')
    miss = one('food-drop-missing',source=provider,itemId=item,evidence='server_credit')
    retry = one('cake-drop-retry',source=provider,itemId=item,before=0)
    loot = one('food-drop-received',source=provider,itemId=item,before=0,after=1,evidence='server_credit')
    rolls = rows('heroes-meal-engine',event='direct-roll',source=provider)
    require([r['selected'] for r in rolls]==[0,hit] and
            gain['state']['tick']<=miss['attackTick'] and miss['killTick']<loot['attackTick'] and
            miss['state']['tick']<=retry['state']['tick']<=loot['attackTick'], 'Missing real miss and retry')
    credits = []
    for event,r in zip((miss,loot),rolls):
        require(event['initialNpcId']==event['npcId'] in ids and event['level']==0 and
                all(event[k]==r[k] for k in ('npcId','npcIndex','x','z','level')) and
                0<=r['rolled']<r['bound']==bound and first<=event['attackTick']<=event['killTick']<=event['state']['tick']<=last,
                'Wrong NPC form, local drop roll, credited tile or timing')
        kill = one('combat-kill',targetType='npc',evidence='server_credit',targetId=event['npcId'],
                   targetIndex=event['npcIndex'],x=event['x'],z=event['z'],level=0,tick=event['killTick'],serverTick=r['tick'])
        attacks = [a for a in actions('interactNpc',npcIndex=event['npcIndex'])
                   if (a.get('target') or {}).get('id')==event['npcId'] and (a.get('option') or '').lower()=='attack'
                   and event['attackTick']<=a['before']['tick']<=kill['tick']]
        require(attacks, 'Missing attack on credited NPC')
        credits.append(dict(attack=attacks[0],kill=kill))
    pickups = actions('pickupItem',itemId=item)
    require(len(pickups)==1 and pickups[0]['before']['player']['plane']==0 and all(pickups[0]['parameters'][k]==loot[k] for k in ('x','z')) and
            loot['killTick']<=pickups[0]['before']['tick']<=proof['tick']<=loot['state']['tick']<=gain['resultState']['tick'],
            'Unconfirmed single pickup at credited tile')
    completed = gain['resultState']['tick']
    if item in (1931,1925):
        product, source = (1933,'cake-flour-mill') if item==1931 else (1927,'cake-milk')
        convert = one('food-cake-source',source=source,itemId=product,before=0,after=1,acquired=1,remaining=0)
        observed = [e for e in snapshots if convert['state']['tick']<=e['tick']<=convert['resultState']['tick']
                    and pack(e)[product]==1 and not pack(e)[item]]
        require(observed and completed<=convert['state']['tick'] and not convert.get('reason'),
                'Missing empty container consumption and conversion')
        proof.update(conversion=convert,converted=observed[0])
        completed = convert['resultState']['tick']
    if src=='drop-tribesman':
        landing = one('heroes-meal-engine',event='remote-landing',itemId=item,count=1,level=0)
        returned = one('cake-mainland-return',itemId=item,arrived=True,airStaff=True,runes=[0,1,1],remaining=[0,0,0])
        casts = actions('clickComponent',componentId=1167)
        require(len(casts)==1 and any(i['slot']==3 and i['id']==1381 for i in initial['equipment']) and
                [pack(proof['observation'])[i] for i in (556,557,563)]==[0,1,1] and not any(end[i] for i in (556,557,563)) and
                completed<=returned['before']['tick']<=casts[0]['before']['tick']<=returned['after']['tick']<=mix['resultState']['tick']
                and max(abs(landing['x']-3221),abs(landing['z']-3218))<=2, 'Missing paid return with flour')
        proof.update(landing=landing,cast=casts[0],mainland=returned)
    require(completed<=mix['state']['tick']<=mix['resultState']['tick']<=bake['state']['tick']<=last and
            end[1931]==end[1925]==end[1887]==end[1891]==1 and not any(end[k] for k in (1933,1927,1944,1889,1947)),
            'Incomplete mix, bake or returned containers')
    expected = pack(initial)
    for i in (1927,1933,1944,1947,557,563):
        expected.pop(i,None)
    expected.update([1925,1931,1891])
    gear = lambda s: sorted((e['slot'],e['id'],e['count']) for e in s['equipment'])
    require(end==expected and gear(initial)==gear(final), 'Unexpected inventory or equipment change')
    proof.update(credits=credits,drop=loot,pickup=pickups[0])
    fault.update(rolls=rolls,miss=miss,retry=retry)
