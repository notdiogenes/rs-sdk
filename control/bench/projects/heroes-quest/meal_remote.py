"""Isolated traveller starts, active shop checks and measured Lumbridge returns."""
from collections import Counter
from coin_proof import return_balance

# Start beside the actual merchant. Fixed actor coordinates remain in food-vessels.json.
STARTS={532:(2902,3145), 516:(2823,2959), 560:(2767,3121), 1208:(2194,3141),
        1253:(3488,3297), 1436:(2756,2775)}
SHOP_QUEST={'shilojunglestore':(7376,'complete'), 'regicide_general_shop':(8576,'in-progress'),
            'regicide_general_shop_2':(8576,'complete'),'razmiregeneralstore':(8969,'complete'),
            'mm_general_shop':(11132,'complete')}
DIALOGUE={1208:'Yes please. What are you selling?',1253:'Can I see the general store please?'}


def remote_plan(d):
    site=d['vessel']
    shop=site['shop']
    item=d['itemId']
    x,z=STARTS[site['npcId']]
    d['position']=dict(x=x,z=z,level=0)
    d['stock']=[dict(shop=shop,id=item,count=0)]
    d['remoteReturn']=item
    d['inventory'] += [dict(id=i,count=1) for i in (557,563)]
    d['equipment'] = [dict(id=1381,count=1,slot=3)]
    if item==1933:
        d['nested']='cake-flour-razmire'
    # Preserve 55 points via the normal quest recount. The access flags below
    # are checked against live journals, engine state and actual seller/stock.
    if shop=='shilojunglestore':
        d['varps'].update({'116':15,'175':12,'17':0,'31':0})
    if shop.startswith('regicide_general_shop'):
        d['skills']['Agility']=70
        d['varps'].update({'165':29,'68':16,'161':10,'328':3,'144':0,'32':0})
        if shop.endswith('_2'):
            d['varps'].update({'328':15,'178':0})
    if shop=='razmiregeneralstore':
        # Restless Ghost, Priest in Peril, Nature Spirit, Shades of Mort'ton.
        # In particular, the serum is permanent (bit 6), not a timed cure.
        d['varps'].update({'107':5,'302':60,'307':110,'339':85,'340':(1<<29)|229,'144':0,'17':0})
    if shop=='mm_general_shop':
        d['varps'].update({'111':9,'365':9,'144':0})
        d['inventory'].append(dict(id=1381,count=1))
        d['equipment']=[dict(id=4031,count=1,slot=3),dict(id=4021,count=1,slot=2)]
    return d


def verify_remote(d, initial, final, first, last, rows, one, require, proof, fault, purchase, snapshots, cooked):
    item=d['itemId']
    site=d['vessel']
    provider=site['provider']
    shop=site['shop']
    npc=site['npcId']
    def bag(items):
        result=Counter()
        for i in items:
            result[i['id']]+=i['count']
        return result
    def clicks(key,**params):
        return [e for e in rows(key,kind='action',outcome='dispatched')
                if all(e['parameters'].get(k)==v for k,v in params.items())]
    start=bag(initial['inventory'])
    end=bag(final['inventory'])
    require(not d['bank'] and not start[item] and start[556]==0 and start[557]==start[563]==1 and
            (initial['player']['worldX'],initial['player']['worldZ'])==STARTS[npc] and
            initial['player']['level']==0 and initial['questPoints']==final['questPoints']==55,
            'Unexpected remote supplies, position or quest points')
    if shop in SHOP_QUEST:
        key,progress=SHOP_QUEST[shop]
        require(all(s['questJournal'].get(str(key))==progress for s in (initial,final)), 'Missing shop access journal')
    start_worn={i['slot']:i['id'] for i in initial['equipment']}
    require(start_worn.get(3)==(4031 if npc==1436 else 1381) and
            any(i['id']==1381 and i['slot']==3 for i in final['equipment']),'Missing return staff')
    access=one('heroes-meal-engine',event='remote-access',shop=shop,id=item,valid=True,
               personal=shop=='mm_general_shop')
    native=one('heroes-meal-engine',event='vessel',shop=shop,id=item,count=site['stock'],level=0)
    empty=one('heroes-meal-engine',event='stock',shop=shop,id=item,count=0,slot=native['slot'])
    release=one('heroes-meal-engine',event='release',shop=shop,id=item,count=1,slot=native['slot'])
    dry=one('food-shop-stock',source=provider,itemId=item,rowPresent=True,stock=0,coins=start[995])
    closed=one('vessel-shop-empty',source=provider,itemId=item,before=0,coins=start[995])
    trade=purchase('food',provider,item,start[995])
    stock,sale,buy=trade['stock'],trade['sale'],trade['dispatch']
    sold=one('heroes-meal-engine',event='sold',shop=shop,id=item,slot=native['slot'],count=0,
             carried=1,paid=sale['coinsSpent'],level=0)
    require(access['tick']<=native['tick']<=empty['tick']<=release['closedAfter']<release['tick']<sold['tick'],
            'Incomplete native stock, depletion, reload or sale sequence')
    outcome=one('requirement-source-outcome',itemId=item,source=provider,before=0,requested=1,
                acquired=1,after=1,remaining=0,outcome='complete')
    gain=one('food-cake-source',source={1925:'cake-bucket',1931:'cake-pot',1933:'cake-flour-razmire'}[item],
             itemId=item,before=0,after=1,acquired=1,remaining=0)
    require(len(rows('requirement-source-outcome',itemId=item))==1 and not gain.get('reason'),
            'Unexpected second source or ambiguous ingredient gain')
    if npc in DIALOGUE:
        ids=[1253,1254] if npc==1253 else [1208]
        views=[v for v in clicks('talkToNpc') if (v.get('target') or {}).get('id') in ids]
        options=[e for e in clicks('clickDialogOption') if e.get('option')==DIALOGUE[npc]]
        opened=rows('cake-shop-dialogue',source=site['source'],shop=shop)
        require(len(views)==len(options)==len(opened)==2 and all(
            t['before']['tick']<=o['before']['tick']<=a['state']['tick']<=k['state']['tick']
            for t,o,a,k in zip(views,options,opened,(dry,stock))), 'Missing exact store dialogue on both attempts')
        proof.update(options=options,opened=opened)
    else:
        views=[e for e in clicks('interactNpc') if (e.get('target') or {}).get('id')==npc and
               (e.get('option') or '').lower()=='trade']
    require(len(views)==len(rows('food-shop-stock',itemId=item))==2 and len(clicks('shopBuy'))==1 and
            stock['stock']==1 and buy['parameters']==dict(slot=native['slot'],amount=1) and
            first<=gain['state']['tick']<=views[0]['before']['tick']<=dry['state']['tick']<=closed['state']['tick']<
            views[1]['before']['tick']<=stock['state']['tick']<=buy['before']['tick']<=proof['tick']<=
            sale['state']['tick']<=gain['resultState']['tick'] and
            all(s['player']['plane']==0 for s in (views[0]['before'],views[1]['before'],dry['state'],closed['state'],
                stock['state'],buy['before'],sale['state'])) and
            sale['coinsSpent']==gain['coinsSpent']==start[995]-bag(proof['observation']['inventory'])[995],
            'Remote merchant, order, floor, debit or inventory mismatch')
    cast,=clicks('clickComponent',componentId=1167)
    receipt=one('cake-mainland-return',itemId=item,arrived=True,runes=[0,1,1],remaining=[0,0,0],airStaff=True)
    landing=one('heroes-meal-engine',event='remote-landing',itemId=item,count=1,staff=1381,level=0)
    after=receipt['after']['player']
    require([bag(proof['observation']['inventory'])[i] for i in (556,557,563)]==[0,1,1] and
            not any(end[i] for i in (556,557,563)) and after['plane']==0 and
            max(abs(after['x']-3221),abs(after['z']-3218),abs(landing['x']-3221),abs(landing['z']-3218))<=2 and
            sold['tick']<landing['tick'] and
            gain['resultState']['tick']<=receipt['before']['tick']<=cast['before']['tick']<=receipt['after']['tick'],
            'No independent landing with the purchased row or incorrect rune debit')
    # The merchant debit is measured at purchase. Post-landing travel can cross the Al Kharid toll.
    proof['returnGates'] = return_balance(start[995]-sale['coinsSpent'], receipt['after']['tick'], last,
                                          end[995], rows('al-kharid-toll-crossed',kind='milestone'))
    if npc==1436:
        remove,=clicks('useEquipmentItem',slot=3)
        equip,=[e for e in clicks('useInventoryItem') if (e.get('item') or {}).get('id')==1381]
        swap=one('cake-atoll-equipment',itemId=1925,staff=1381,greegree=4031)
        require(start_worn.get(2)==4021 and start[1381]==1 and end[4031]==1 and not end[1381] and
                any(i['id']==4021 and i['slot']==2 for i in final['equipment']) and
                gain['resultState']['tick']<=remove['before']['tick']<=equip['before']['tick']<=
                swap['state']['tick']<=cast['before']['tick'], 'Missing restored Magic tab equipment sequence')
        proof.update(remove=remove,equip=equip,swap=swap)
    mix=proof['mix']
    if item!=1933:
        convert=one('food-cake-source',source='cake-flour-mill' if item==1931 else 'cake-milk',
                    itemId=1933 if item==1931 else 1927,before=0,after=1,acquired=1,remaining=0)
        converted=[e for e in snapshots if receipt['after']['tick']<=e['tick']<=convert['resultState']['tick']
                   and bag(e['inventory'])[convert['itemId']]==1 and not bag(e['inventory'])[item]]
        x,z,tolerance=(3166,3306,4) if item==1931 else (3255,3288,5)
        arrivals=[e for e in rows('travel-route-outcome',outcome='complete',destination=dict(x=x,z=z,level=0))
                  if receipt['after']['tick']<=e['tick']<=convert['resultState']['tick'] and
                  e['end']['level']==0 and max(abs(e['end']['x']-x),abs(e['end']['z']-z))<=tolerance]
        require(converted and arrivals and not convert.get('reason') and
                convert['state']['tick']<=receipt['before']['tick'] and arrivals[0]['tick']<=converted[0]['tick'] and
                convert['resultState']['tick']<=mix['state']['tick'], 'Missing mill or cow use after return')
        proof.update(conversion=convert,converted=converted[0],arrival=arrivals[0])
    else:
        require(mix['state']['tick']<=receipt['before']['tick'],'Flour return outside mix')
    require(not mix.get('reason') and receipt['after']['tick']<=mix['resultState']['tick']<=cooked['state']['tick']<=last
            and end[1931]==end[1925]==end[1887]==end[1891]==1 and not any(end[i] for i in (1933,1927,1944,1889,1947)),
            'No verified cake and restored containers')
    proof.update(container=gain,provider=outcome,cast=cast,landing=landing,receipt=receipt,trade=trade,merchant=views,sold=sold)
    fault.update(native=native,empty=dry,closed=closed,release=release,access=access)
