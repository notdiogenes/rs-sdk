"""Ice-kit cake supplies. Only the actual egg or milk source is eligible for credit."""

EGGS = [(3226,3301),(3229,3299),(2851,3372),(2852,3369),(2853,3370),(3016,3295),(3017,3295),(3221,9596)]
SITES = {(1944,f'spawn-{x}-{z}'):('cake-egg' if x==3226 else f'cake-egg-spawn-{x}-{z}',x,z)
         for x,z in EGGS}
SITES[1944,'rellekka'] = ('cake-egg-rellekka',2641,3680)
SITES[1927,'spawn-2685-3683'] = ('cake-milk-spawn-2685-3683',2685,3683)


def ingredient_plan(d, src):
    """Start with the ordinary held recipe, then remove the ingredient under test."""
    item = d['itemId']
    provider,x,z = SITES[item,src]
    earlier = ['cake-bank']
    if item==1944:
        for name,_,_ in SITES.values():
            if name==provider:
                break
            earlier.append(name)
    else:
        earlier += ['cake-milk','cake-milk-heck','cake-milk-hudo']
    region = 'entrana' if 2851<=x<=2853 else 'zanaris' if z==9596 else 'mainland'
    d.update(source=src,force=src,nested=provider,ingredient=dict(earlier=earlier,region=region),
             position=dict(x=x,z=z-1 if region=='zanaris' else z,level=0))
    d['unavailableMeals'] += earlier
    d['inventory'] = [row for row in d['inventory'] if row['id']!=item]
    if src=='rellekka':
        d['varps'].update({'347':10,'17':0,'31':0})
        d['eggStore'] = dict(shop='viking_general_store',id=1944)
    else:
        d['ground'] = [x,z]
    if region=='entrana':
        # No pickaxes on the inbound ship. Collect the banked tool after returning to Port Sarim.
        d['bank'] = [row for row in d['inventory'] if row['id']==1265]
        d['inventory'] = [row for row in d['inventory'] if row['id']!=1265]
    return d


def verify_entrana_kit(start, first_loadout, last, dispatch, one, require):
    withdrawal = dispatch('bankWithdraw',slot=0,amount=1)
    tool = one('requirement-satisfied',goal='pickaxe',itemId=1265,source='bank',carried=1)
    final = one('quest-meal-loadout',target=8,before=8,carried=8,remaining=0,requiredSlots=1,source='inventory')
    require(not start[1265] and first_loadout['state']['tick']<=withdrawal['before']['tick']<=tool['tick']
            <=final['state']['tick']<=last and final['freeSlots']>=1 and
            {r['id'] for r in first_loadout['retained'] if r['carried']==1}>={2149} and
            {r['id'] for r in final['retained'] if r['carried']==1}>={2149,1265}, 'No banked tool after island meal')
    return dict(withdrawal=withdrawal,tool=tool,recount=final)


def verify_ingredient(d, initial, end, snapshots, rows, one, dispatch, require, counts, purchase, proof, fault):
    item, src = d['itemId'], d['source']
    provider,x,z = SITES[item,src]
    gain, mix, cooked = proof['nested'], proof['mix'], proof['cooked']
    start, first = counts(initial['inventory']), initial['tick']
    tick = proof['tick']
    require(gain['source']==provider and gain['itemId']==item and gain['requested']==1 and gain['before']==0 and
            gain['after']==1 and not gain.get('reason') and len(rows('food-cake-source',itemId=item))==1 and
            first<=gain['state']['tick']<=tick<=gain['resultState']['tick']<=mix['state']['tick'],
            'Unexpected ingredient gain or replacement')
    seen = counts(proof['observation']['inventory'])
    recipe = [1944,1927,1933,1887]
    require(all(seen[i]==1 for i in recipe) and not seen[1889] and not seen[1891], 'Unconfirmed recipe inventory')
    mixes = [e for e in rows('useItemOnItem',kind='action',outcome='dispatched') if (e.get('item') or {}).get('id')==1944]
    raw = [e for e in snapshots if mix['state']['tick']<=e['tick']<=mix['resultState']['tick']
           and counts(e['inventory'])[1889]==1 and not any(counts(e['inventory'])[k] for k in recipe)]
    oven = dispatch('useItemOnLoc',locId=2728,x=cooked['tile'][0],z=cooked['tile'][1])
    require(raw and len(mixes)==1 and (oven.get('item') or {}).get('id')==1889 and not mix.get('reason')
            and mix['state']['tick']<=mixes[0]['before']['tick']<=raw[0]['tick']<=mix['resultState']['tick']
            <=oven['before']['tick']<=cooked['state']['tick']<=proof['loadout']['state']['tick'] and
            end[1931]==end[1925]==end[1887]==end[1891]==1 and not any(end[k] for k in (1933,1927,1944,1889)),
            'Missing observed mix, range use, bake or recovered containers')
    proof.update(mixAction=mixes[0],uncooked=raw[0],range=oven)
    if src=='rellekka':
        store = 'viking_general_store'
        native = one('heroes-meal-engine',event='egg-stock',id=item,shop=store,count=10,level=0)
        trade = purchase('food',provider,item,start[995])
        stock,sale,buy = trade['stock'],trade['sale'],trade['dispatch']
        sold = one('heroes-meal-engine',event='egg-sale',id=item,shop=store,count=9,slot=native['slot'],
                   carried=1,paid=sale['coinsSpent'],level=0)
        seller = [e for e in rows('interactNpc',kind='action',outcome='dispatched')
                  if (e.get('target') or {}).get('id')==1282 and (e.get('option') or '').lower()=='trade']
        require(initial['questJournal']['10115']=='complete' and native['tick']<sold['tick'] and len(seller)==1
                and len(rows('shopBuy',kind='action',outcome='dispatched'))==1 and stock['stock']==10
                and buy['parameters']==dict(slot=native['slot'],amount=1) and
                first<=seller[0]['before']['tick']<=stock['state']['tick']<=buy['before']['tick']<=tick
                <=sale['state']['tick']<=gain['resultState']['tick'] and sale['coinsSpent']==gain['coinsSpent']==start[995]-seen[995]
                and stock['state']['player']['plane']==sale['state']['player']['plane']==0,
                'No verified Fremennik trade and egg payment')
        proof.update(merchant=seller[0],trade=trade,native=native,sold=sold)
        return
    pickup = dispatch('pickupItem',itemId=item,x=x,z=z)
    received = proof['ground']
    require(d['ground']==[x,z] and received['source']==provider and received['level']==pickup['before']['player']['plane']==0
            and received['gained']==1 and first<=fault['visible']['tick']<=pickup['before']['tick']<=tick
            <=received['state']['tick']<=gain['resultState']['tick'], 'Wrong pickup tile, plane or inventory timing')
    proof['pickup'] = pickup
    region = d['ingredient']['region']
    if region=='mainland':
        return
    back = one('cake-egg-return',source=provider,carried=1)['state']
    if region=='entrana':
        destination = (3048,3234)
        monk = [e for e in rows('interactNpc',kind='action',outcome='dispatched')
                if (e.get('target') or {}).get('id')==658 and e['parameters'].get('optionIndex')==1]
        leave = dispatch('interactLoc',locId=2413,x=3048,z=3232)
        require(len(monk)==1 and tick<=monk[0]['before']['tick']<=leave['before']['tick']
                and leave['before']['player']['plane']==1, 'No Entrana sailing and gangplank')
        proof['ship'] = monk[0]
    else:
        destination = (3260,3171)
        leave = dispatch('interactLoc',locId=2410,x=3253,z=9591)
        require(initial['questJournal']['7367']=='complete' and leave['before']['player']['plane']==0,
                'No Zanaris ladder access')
    require(tick<=leave['before']['tick']<=back['tick']<=gain['resultState']['tick'] and back['player']['plane']==0 and
            (back['player']['x'],back['player']['z'])==destination, 'Missing egg at the mainland landing')
    proof.update(leave=leave,landing=back)
