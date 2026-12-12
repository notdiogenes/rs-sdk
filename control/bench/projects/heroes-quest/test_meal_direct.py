"""Synthetic evidence validation only. Execute this file from the rs-sdk checkout."""
from copy import deepcopy
from collections import Counter
from pathlib import Path
import json
import unittest
from meal_cases import meal_cases, meal_options, meal_world, verify_meal, ORDER, MEALS
from meal_direct import DIRECT_ROUTES, RUNES


def sample(case):
    d=case['fixture']
    src,item=d['source'],d['itemId']
    player=dict(lifeId=4,hp=70,worldX=d['position']['x'],worldZ=d['position']['z'],level=d['position']['level'])
    initial=dict(tick=1,inventory=d['inventory'],equipment=d['equipment'],player=player)
    held=[dict(i) for i in initial['inventory'] if i['id'] not in RUNES and i['id']!=d.get('bite')]
    held.append(dict(id=item,count=1))
    final=dict(tick=90,inventory=held,equipment=d['equipment'],player=dict(player,worldX=2837,worldZ=3517,level=0))
    events=[]
    def add(name,**kw):
        events.append(dict(name=name,**kw))
    def click(name,tick,params,**kw):
        add(name,kind='action',outcome='dispatched',parameters=params,
            before=dict(tick=tick,player=dict(plane=d['position']['level'],hp=47)),**kw)
    def stock(tick,before,source):
        add('quest-meal-loadout',target=8,carried=8,remaining=0,requiredSlots=1,before=before,source=source,
            retained=[dict(id=x,carried=1) for x in (2149,1265)],state=dict(tick=tick),freeSlots=10)
    add('heroes-meal-engine',event='entry',stage=1,bank=[])
    add('heroes-meal-inventory',lifeId=4,tick=2,inventory=initial['inventory'])
    for excluded in d['unavailableMeals']:
        add('requirement-source-skipped',goal='food',source=excluded,
            reason='Unavailable in isolated Heroes I02 fixture',state=dict(tick=2))
    if d.get('bite'):
        bite=d['bite']
        add('heroes-meal-engine',event='injury',before=70,after=47,bite=bite)
        stock(4,8,'inventory')
        add('heroes-bite-miss',tick=5,id=bite,lifeId=4,hp=47,slot=2,dispatched=False)
        add('heroes-ice-heal',id=bite,before=47,after=47)
        stock(9,8,'inventory')
        click('useInventoryItem',10,dict(optionIndex=1,slot=2),item=dict(id=bite))
        add('heroes-ice-heal',id=bite,before=47,after=51)
        add('heroes-meal-inventory',lifeId=4,tick=14,inventory=held)
        stock(14,8,'inventory')
    else:
        if d['direct']=='spawn':
            x,z = d['ground']
            add('heroes-ground-filter',tick=4,id=item,hold=True,kept=[],candidates=[[x,z]])
            add('requirement-source-outcome',goal='food',source=src,outcome='failed',acquired=0,resultState=dict(tick=5))
            add('heroes-ground-filter',tick=45,id=item,hold=False,kept=[[x,z]])
            add('food-direct-pickup',source=src,itemId=item,x=x,z=z,level=d['position']['level'],before=0,
                after=1,state=dict(tick=52,player=dict(plane=d['position']['level'])))
        else:
            x,z=d['position']['x'],d['position']['z']
            for n,roll in enumerate([0,d['roll']]):
                npc,idx,t=d['types'][0],97+n,10+30*n
                click('interactNpc',t,dict(npcIndex=idx),target=dict(id=npc),option='Attack')
                add('combat-kill',targetType='npc',targetIndex=idx,targetId=npc,
                    evidence='server_credit',tick=t+5,serverTick=t+500,x=x,z=z,level=0)
                add('heroes-meal-engine',event='direct-roll',tick=t+500,source=src,bound=128,rolled=19,selected=roll,
                    npcId=npc,npcIndex=idx,x=x,z=z,level=0)
                add('food-drop-received' if n else 'food-drop-missing',source=src,itemId=item,npcId=npc,npcIndex=idx,
                    x=x,z=z,level=0,attackTick=t,killTick=t+5,evidence='server_credit',
                    state=dict(tick=t+12),before=0,after=n)
        click('pickupItem',50,dict(x=x,z=z,itemId=item))
        add('heroes-meal-inventory',lifeId=4,tick=51,inventory=held)
        if d['position']['level'] or d['position']['z']>=6400:
            click('clickComponent',53,dict(componentId=1170))
            add('food-direct-return',source=src,arrived=True,after=dict(tick=57,player=dict(x=2965,z=3378,plane=0)))
        add('requirement-source-outcome',goal='food',source=src,outcome='complete',remaining=0,target=8,
            before=7,after=8,requested=1,acquired=1,state=dict(tick=38),resultState=dict(tick=60))
        stock(61,7,src)
    add('heroes-ice-kit-ready',next='rockslide',lifeId=4,tick=84)
    return initial,events,final


class MealCaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        suite=json.loads(Path('control/bench/projects/heroes-quest/suite.json').read_text())
        cls.cases=[c for c in meal_cases(suite) if c['fixture'].get('direct') in ('bite','spawn','drop')]

    def test_isolation_and_verification(self):
        self.assertEqual(Counter(c['fixture']['direct'] for c in self.cases),dict(bite=2,spawn=3,drop=6))
        self.assertEqual(len(set(DIRECT_ROUTES)),9)
        for c in self.cases:
            with self.subTest(c['id']):
                d=c['fixture']
                self.assertFalse(d['unproven'])
                self.assertFalse(d['bank'])
                self.assertNotIn(d['itemId'],[i['id'] for i in d['inventory']])
                self.assertEqual(sum(i['id'] in MEALS for i in d['inventory']),8 if d.get('bite') else 7)
                if d.get('bite'):
                    self.assertEqual(meal_world(c)['bite'],d['inventory'][2]['id'])
                else:
                    self.assertEqual(meal_options(c)['unavailableMeals'],ORDER[:ORDER.index(d['source'])])
                result=verify_meal(c,*sample(c))
                self.assertEqual(result['checks']['required-items'],dict(id=d['itemId'],count=1))
                self.assertIn('miss',result['faults']['I02'])

    def test_separate_raw_hook_ids(self):
        for route in ['drop-imp-2138','drop-werewolf-2138','drop-werewolf-2132','drop-werewolf-2136']:
            entry={'fixture': dict(stock=[],burn=None,directDrop=route)}
            self.assertEqual(meal_world(entry)['directDrop'],route)

    def test_reject_mismatched_evidence(self):
        for c in self.cases:
            d=c['fixture']
            with self.subTest(c['id']):
                initial,events,final=sample(c)
                def corrupt(name,**changes):
                    broken=deepcopy(events)
                    next(e for e in broken if e['name']==name).update(changes)
                    with self.assertRaises(ValueError):
                        verify_meal(c,initial,broken,final)
                corrupt('heroes-meal-inventory',lifeId=5)
                corrupt('heroes-meal-engine',bank=[dict(id=d['itemId'],count=1)])
                if d['direct']=='bite':
                    corrupt('heroes-bite-miss',dispatched=True)
                    corrupt('heroes-ice-heal',after=51)
                    corrupt('useInventoryItem',item=dict(id=2142))
                elif d['direct']=='spawn':
                    corrupt('heroes-ground-filter',hold=False)
                    corrupt('food-direct-pickup',x=14)
                    corrupt('pickupItem',parameters=dict(x=0,z=0,itemId=d['itemId']))
                else:
                    corrupt('combat-kill',evidence='observed-defeat')
                    corrupt('combat-kill',serverTick=123)
                    corrupt('food-drop-received',npcId=1)
                    corrupt('food-drop-missing',x=123)
                if d['position']['level'] or d['position']['z']>=6400:
                    corrupt('food-direct-return',arrived=False)

if __name__=='__main__':
    unittest.main()
