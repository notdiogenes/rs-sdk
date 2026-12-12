"""Synthetic receipt regression tests. Run from the rs-sdk checkout."""
import json
import unittest
from copy import deepcopy
from pathlib import Path
from meal_cases import meal_cases, meal_world, verify_meal, MEALS
from meal_remote import DIALOGUE, SHOP_QUEST


def sample(case):
    d=case['fixture']
    item,site=d['itemId'],d['vessel']
    provider,shop,npc=site['provider'],site['shop'],site['npcId']
    slot=2
    coins=d['coins']
    def pack(*ids):
        return [dict(id=i,count=1) for i in ids]
    paid=dict(id=995,count=coins-2)
    q,progress=SHOP_QUEST.get(shop,(7363,'in-progress'))
    initial=dict(player=dict(worldX=d['position']['x'],worldZ=d['position']['z'],level=0,lifeId=3),
        questPoints=55,tick=1,questJournal={str(q):progress},equipment=d['equipment'],
        inventory=d['inventory']+[dict(id=995,count=coins)])
    final=deepcopy(initial)
    final.update(tick=99,inventory=[row for row in d['inventory'] if row['id'] in (*MEALS,1265,2149)]+
                 pack(1931,1925,1887,1891)+[paid])
    if npc==1436:
        final['equipment'][0]['id']=1381
        final['inventory']+=pack(4031)
    events=[]
    def add(name,**fields):
        events.append(dict(name=name,**fields))
    def frame(tick):return dict(tick=tick,player=dict(plane=0,x=3221,z=3218))
    def click(name,tick,args=None,**kw):
        add(name,kind='action',outcome='dispatched',parameters=args or {},before=frame(tick),**kw)
    def engine(event,tick,**kw):
        add('heroes-meal-engine',event=event,shop=shop,id=item,tick=tick,slot=slot,**kw)
    engine('entry',1,stage=1,bank=[],flour=0)
    engine('remote-access',2,valid=True,personal=npc==1436)
    engine('vessel',2,count=site['stock'],level=0)
    engine('stock',2,count=0)
    engine('release',17,count=1,closedAfter=15)
    engine('sold',31,count=0,carried=1,paid=2,level=0)
    engine('remote-landing',44,count=1,level=0,staff=1381,itemId=item,x=3221,z=3218)
    for key in d['unavailableMeals']:
        add('food-cake-skip' if key in site['earlier'] else 'requirement-source-skipped',
            source=key,goal='vessels' if key in site['excluded'] else 'food',
            itemId=item,state=frame(2),reason='Unavailable in isolated Heroes I02 fixture')
    for t in (10,23):
        if npc in DIALOGUE:
            click('talkToNpc',t,target=dict(id=npc if t==10 or npc==1208 else 1254))
            click('clickDialogOption',t+1,option=DIALOGUE[npc])
            add('cake-shop-dialogue',source=site['source'],shop=shop,state=frame(t+2))
        else:
            click('interactNpc',t,target=dict(id=npc),option='Trade')
        add('food-shop-stock',source=provider,itemId=item,rowPresent=True,stock=int(t==23),
            price=2,coins=coins,state=frame(t+3))
    add('vessel-shop-empty',source=provider,itemId=item,before=0,coins=coins,state=frame(14))
    click('shopBuy',30,dict(slot=slot,amount=1))
    add('heroes-meal-inventory',tick=31,lifeId=3,inventory=pack(item,557,563)+[paid])
    add('food-shop-purchase',source=provider,itemId=item,quantity=1,acquired=1,requested=1,coinsSpent=2,state=frame(32))
    add('requirement-source-outcome',source=provider,itemId=item,before=0,requested=1,acquired=1,after=1,
        remaining=0,outcome='complete')
    add('food-cake-source',source={1925:'cake-bucket',1931:'cake-pot',1933:'cake-flour-razmire'}[item],
        itemId=item,before=0,after=1,acquired=1,remaining=0,coinsSpent=2,state=frame(5),resultState=frame(33))
    if npc==1436:
        click('useEquipmentItem',35,dict(slot=3))
        click('useInventoryItem',36,item=dict(id=1381))
        add('cake-atoll-equipment',itemId=1925,staff=1381,greegree=4031,state=frame(37))
    click('clickComponent',40,dict(componentId=1167))
    add('cake-mainland-return',itemId=item,arrived=True,airStaff=True,runes=[0,1,1],remaining=[0,0,0],
        before=frame(38),after=frame(45))
    if item!=1933:
        x,z,product=(3166,3306,1933) if item==1931 else (3255,3288,1927)
        tile=dict(x=x,z=z,level=0)
        add('travel-route-outcome',outcome='complete',destination=tile,end=tile,tick=50)
        add('heroes-meal-inventory',tick=55,lifeId=3,inventory=pack(product))
        add('food-cake-source',source='cake-flour-mill' if item==1931 else 'cake-milk',itemId=product,
            before=0,after=1,acquired=1,remaining=0,state=frame(34),resultState=frame(56))
        if item==1931:
            add('requirement-source-outcome',itemId=1933,source=d['mill'],acquired=1,remaining=0)
            add('requirement-source-outcome',itemId=1933,source='lumbridge-flour-bin',acquired=0)
    add('food-cake-source',source='cake-mix',itemId=1889,acquired=1,remaining=0,
        state=frame(34 if item==1933 else 57),resultState=frame(60))
    add('heroes-meal-inventory',tick=60,lifeId=3,inventory=pack(1889,1931,1925))
    add('food-cooking',raw=1889,cooked=1891,consumed=1,acquired=1,burned=0,state=frame(70))
    add('requirement-source-outcome',goal='food',source='cake-mix',target=8,before=7,requested=1,acquired=1,
        after=8,remaining=0,outcome='complete',state=frame(2),resultState=frame(73))
    add('quest-meal-loadout',source='cake-mix',before=7,carried=8,remaining=0,requiredSlots=1,target=8,
        state=frame(76),freeSlots=10,retained=[dict(id=i,carried=1) for i in (2149,1265)])
    add('heroes-ice-kit-ready',next='rockslide',lifeId=3,tick=91)
    return initial,events,final


class RemoteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec=json.loads(Path('control/bench/projects/heroes-quest/suite.json').read_text())
        cls.cases=[c for c in meal_cases(spec) if (c['fixture'].get('vessel') or {}).get('remote')]
    def test_complete(self):
        self.assertEqual(len(self.cases),10)
        for c in self.cases:
            with self.subTest(c['id']):
                d=c['fixture']
                self.assertFalse(d['unproven'])
                self.assertEqual(meal_world(c)['remoteReturn'],d['itemId'])
                result=verify_meal(c,*sample(c))
                self.assertEqual(result['checks']['required-items'],dict(id=d['itemId'],count=1))
    def test_karamja_return_toll(self):
        c=next(c for c in self.cases if c['id']=='1931-karamja')
        initial,events,final=sample(c)
        # Keep the shop observation independent of the later post-toll balance.
        final=deepcopy(final)
        coins=next(i for i in final['inventory'] if i['id']==995)
        gate=dict(name='al-kharid-toll-crossed',kind='milestone',gate=2882,east=True,accepted=True,
                  start=80,tick=85,fromX=3263,toX=3268,before=coins['count'],after=coins['count']-10)
        coins['count']-=10
        verify_meal(c,initial,events+[gate],final)
        for crossing in ([],[gate,gate],[dict(gate,kind='check')],[dict(gate,start=40)],
                         [dict(gate,toX=3267)],[dict(gate,after=gate['after']-1)]):
            with self.subTest(crossing=crossing), self.assertRaises(ValueError):
                verify_meal(c,initial,events+crossing,final)

    def test_reject(self):
        for c in self.cases:
            with self.subTest(c['id']):
                def corrupt(name,selector=None,**kw):
                    initial,events,final=sample(c)
                    next(e for e in events if e['name']==name and (not selector or e.get('event')==selector)).update(kw)
                    with self.assertRaises(ValueError): verify_meal(c,initial,events,final)
                corrupt('heroes-meal-engine','remote-access',valid=False)
                corrupt('heroes-meal-engine','sold',paid=77)
                corrupt('heroes-meal-engine','release',closedAfter=90)
                corrupt('heroes-meal-engine','remote-landing',x=4000)
                corrupt('cake-mainland-return',remaining=[0,0,1])
                corrupt('shopBuy',parameters=dict(slot=9,amount=1))
                corrupt('food-cooking',acquired=0)
                npc=c['fixture']['vessel']['npcId']
                if npc==1436:corrupt('cake-atoll-equipment',staff=556)
                if npc in DIALOGUE:corrupt('clickDialogOption',option='Wrong store')
                else:corrupt('interactNpc',target=dict(id=0))

if __name__=='__main__':
    unittest.main()
