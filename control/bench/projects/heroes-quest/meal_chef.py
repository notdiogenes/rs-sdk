"""Isolate the hat source and require a real guild crossing, tin, mix and bake."""
DROPS = {
    'drop-goblin': ([100,101,102], 22, (3246,3246)),
    'drop-imp': ([708], 123, (2630,3210)),
    'drop-pirate': ([183], 107, (2796,3165)),
}
PROVIDERS = ['chef-bank','chef-varrock',*[k+'-1949' for k in DROPS]]


def chef_plan(d, order, meals):
    src = d['source']
    provider = 'held' if src=='held' else src+'-1949' if src in DROPS else 'chef-'+src
    denied = ['cake-bank','tin-arhein','tin-frenita']
    pos = (3143,3443)
    ids = [1265,2149,*[m for m in meals if m!=1891][:7],1933,1944,1927]
    if src=='held':
        ids.append(1949)
    elif src=='bank':
        pos = (2809,3441)
        d['bank'] = [dict(id=1949,count=1)]
        # The bank interruption probe retries the real withdrawal. Keep
        # alternate sources disabled across the failed and successful visits.
        d['deniedGear'] = denied + PROVIDERS[1:]
    else:
        denied += PROVIDERS[:PROVIDERS.index(provider)]
        if src=='varrock':
            pos = (3281,3398)
            d.update(coins=25,stock=[dict(shop='fancyclothesstore',id=1949,count=1)])
        else:
            _,_,pos = DROPS[src]
            d.update(directDrop=provider,coins=30 if src=='drop-pirate' else 0)
            d['skills'].update(Attack=99,Strength=99,Defence=99,Hitpoints=99,Prayer=99)
    d.update(chefSource=provider, raw=1889, output=1891, nested='tin-guild', mealRoute='cake-mix',
             position=dict(x=pos[0],z=pos[1],level=0), inventory=[dict(id=i,count=1) for i in ids],
             unavailableMeals=order[:order.index('cake-mix')]+denied)
    return d


def verify_chef(d, initial, final, first, rows, one, require, purchase, proof, fault):
    src,provider = d['source'],d.get('chefSource','worn')
    def actions(name, **fields):
        return [e for e in rows(name,kind='action',outcome='dispatched')
                if all(e['parameters'].get(k)==v for k,v in fields.items())]
    def has_hat(state):
        return any(e['id']==1949 and e.get('slot')==0 and e['count']==1 for e in state['equipment'])
    def coins(state):
        return sum(e['count'] for e in state['inventory'] if e['id']==995)
    def tile(frame):
        p=frame['player']
        return p['x'],p['z'],p['plane']
    start = one('food-chef-hat',source=provider,itemId=1949,slot=0,before=int(provider!='worn'),after=0)
    ready = start['state']['tick']
    require(has_hat(initial)==(provider=='worn') and has_hat(final) and
            not any(i['id']==1949 for i in final['inventory']) and
            any(s['name']=='Cooking' and s['level']>=40 for s in initial['skills']), 'Wrong hat or Cooking level')
    equip = [e for e in actions('useInventoryItem',optionIndex=2) if (e.get('item') or {}).get('id')==1949]
    require(len(equip)==int(provider!='worn') and first<=start['start']['tick']<=ready,
            'Missing or repeated hat equip')
    if equip:
        require(proof['tick']<=equip[0]['before']['tick']<=ready and
                any(has_hat(s) and equip[0]['before']['tick']<=s['tick']<=ready for s in rows('heroes-meal-inventory')),
                'Missing worn-slot transition')
        proof['wear'] = equip[0]
    if provider not in ('worn','held'):
        outcome=one('requirement-source-outcome',goal='chef hat',source=provider,itemId=1949,
                    before=0,requested=1,after=1,acquired=1,remaining=0)
        proof['supply']=outcome
    if src=='varrock':
        native=one('heroes-meal-engine',event='hat-surplus',shop='fancyclothesstore',id=1949,before=0)
        trade=purchase('food',provider,1949,coins(initial))
        npc=[e for e in actions('interactNpc') if (e.get('target') or {}).get('id')==554 and
             (e.get('option') or '').lower()=='trade']
        require(len(npc)==1 and trade['stock']['stock']==1 and coins(initial)-coins(final)==trade['sale']['coinsSpent'] and
                first<=npc[0]['before']['tick']<=trade['stock']['state']['tick']<=trade['sale']['state']['tick']
                <=equip[0]['before']['tick'], 'Unconfirmed Varrock hat purchase')
        proof.update(trade=trade,merchant=npc[0])
        fault['surplus']=native
    elif src in DROPS:
        ids,selected,_=DROPS[src]
        rolls=rows('heroes-meal-engine',event='direct-roll',source=provider)
        miss=one('food-drop-missing',source=provider,itemId=1949,evidence='server_credit')
        got=one('food-drop-received',source=provider,itemId=1949,evidence='server_credit',before=0,after=1)
        require([r['selected'] for r in rolls]==[0,selected] and miss['killTick']<got['attackTick'],
                'Missing credited miss and retry')
        for r,e in zip(rolls,(miss,got)):
            require(e['npcId'] in ids and 0<=r['rolled']<r['bound']==128 and
                    all(r[k]==e[k] for k in ('npcId','npcIndex','x','z','level')) and
                    first<=e['attackTick']<=e['killTick']<=e['state']['tick']<=ready, 'Wrong hat table or timing')
            kill=one('combat-kill',targetType='npc',evidence='server_credit',targetId=e['npcId'],targetIndex=e['npcIndex'],
                     tick=e['killTick'],serverTick=r['tick'],x=e['x'],z=e['z'],level=0)
            attacks=[a for a in actions('interactNpc',npcIndex=e['npcIndex'])
                     if (a.get('target') or {}).get('id')==e['npcId'] and (a.get('option') or '').lower()=='attack' and
                     e['attackTick']<=a['before']['tick']<=kill['tick']]
            require(attacks,'Missing credited hat encounter')
            proof.setdefault('credits',[]).append(dict(attack=attacks[0],kill=kill))
        pickup=actions('pickupItem',itemId=1949,x=got['x'],z=got['z'])
        require(len(pickup)==1 and got['killTick']<=pickup[0]['before']['tick']<=got['state']['tick']
                <=equip[0]['before']['tick'], 'No hat pickup from the credited tile')
        fault.update(rolls=rolls,miss=miss)
        proof.update(pickup=pickup[0],received=got)
        if src=='drop-pirate':
            ship=one('food-chef-ship',source=provider,spent=30)
            require(coins(initial)-coins(final)==30 and tile(ship['after'])==(2683,3271,0) and
                    ready<=ship['before']['tick']<=ship['after']['tick'], 'No Brimhaven return')
            ready=ship['after']['tick']
            proof['ship']=ship
    inside=one('food-chef-door',entering=True,hat=1949)
    outside=one('food-chef-door',entering=False,hat=1949)
    doors=actions('interactLoc',locId=2712,x=3143,z=3444,optionIndex=1)
    require(len(doors)==2, 'Missing guild door dispatch')
    for crossing,act,z1,z2 in [(inside,doors[0],3443,3444),(outside,doors[1],3444,3443)]:
        require(crossing['cooking']>=32 and tile(crossing['before'])==tile(act['before'])==(3143,z1,0) and
                tile(crossing['after'])==(3143,z2,0) and
                crossing['before']['tick']<=act['before']['tick']<=crossing['after']['tick'], 'Wrong guild crossing')
    stairs=rows('food-chef-stairs')
    climbs=[a for a in actions('interactLoc') if a['parameters'].get('locId') in (1738,1740)
            and a['parameters'].get('x')==3144 and a['parameters'].get('z') in (3447,3448)]
    require(len(stairs)==len(climbs)==2, 'Missing or repeated guild stairs')
    for index, (step,act) in enumerate(zip(stairs,climbs)):
        loc=1738 if index==0 else 1740
        require(step['up']==(index==0) and step['id']==loc and
                act['parameters']==dict(x=3144,z=3447+index,locId=loc,optionIndex=1) and
                tile(step['before'])==tile(act['before'])==(3143,3448,index) and
                tile(step['after'])==(3143,3448,1-index) and
                step['before']['tick']<=act['before']['tick']<step['after']['tick'],
                'Wrong guild stair dispatch or landing')
    up,down=stairs
    tin=actions('pickupItem',itemId=1887,x=3141,z=3452)
    guild,source=proof['guild'],proof['nested']
    require(len(tin)==1 and tile(tin[0]['before'])==(3141,3451,1) and
            guild['source']=='tin-guild' and guild['level']==1 and source['itemId']==1887 and
            source['before']==0 and source['after']==1 and
            ready<=inside['before']['tick']<=inside['after']['tick']<=up['before']['tick'] and
            up['after']['tick']<=tin[0]['before']['tick']<=guild['state']['tick']<=down['before']['tick'] and
            down['after']['tick']<=outside['before']['tick']<=outside['after']['tick']
            <=source['resultState']['tick']<=proof['mix']['state']['tick']<=proof['cooked']['state']['tick'],
            'Missing ordered guild tin pickup, exit or bake')
    observed=next((s for s in rows('heroes-meal-inventory') if
                   tin[0]['before']['tick']<=s['tick']<=guild['state']['tick'] and has_hat(s) and
                   sum(i['count'] for i in s['inventory'] if i['id']==1887)==1), None)
    require(observed, 'Missing equipped hat and tin after pickup')
    proof.update(hat=start,doors=doors,entered=inside,left=outside,stairs=stairs,climbs=climbs,
                 tinPickup=tin[0],tinObserved=observed)
