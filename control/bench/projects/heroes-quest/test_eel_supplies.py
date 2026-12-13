"""Offline replay tests for the ground and shop I02 evidence."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1]/'script-project'))
try:
    from main import verify_outcome
    from suite import plan
    import eel_cases as cases
    import heroes_eel as bench
finally:
    sys.path.pop(0)


FIRST, SECOND, ROD = 'spawn-m43-52-0-56-15','spawn-m43-52-0-57-14','spawn-m44-52-0-44-7'
GERRANT, HARRY, JATIX = 'shop-fishingshop','shop-fishingshop2','shop-herbloreshop'
SITES = {FIRST:(2808,3343),SECOND:(2809,3342),ROD:(2860,3335),GERRANT:(3013,3225),HARRY:(2834,3445),JATIX:(2899,3427)}
PATHS = {229:[FIRST,SECOND,JATIX],307:[ROD,GERRANT,HARRY],313:[GERRANT,HARRY]}


class EelSupplies(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        suite = json.loads((PROJECT/'suite.json').read_text())
        cls.cases = {r['id']:r for key in (cases.OIL,cases.ROD) for r in plan(suite,key,193)}

    def example(self,item,source):
        case = self.cases[f'eel-{item}-{source}']
        cfg = cases.seed(case)
        mode = case['fixture']['fault']
        bag = [dict(r,slot=i) for i,r in enumerate(cfg['inventory'])]
        quests = {k:'complete' for k in ('7345','7367','7368','7383')}
        quests['7363'] = 'in-progress'
        x,z = 3048,3234
        initial = dict(inGame=True,tick=1,player=dict(worldX=x,worldZ=z,level=0,hp=70,isDead=False,lifeId=3),
                       questJournal=quests,questPoints=55,dialog=dict(isOpen=False),modalInterface=-1,
                       prayers=dict(prayerPoints=99),skills=[dict(name=k,level=v) for k,v in cfg['skills'].items()],
                       inventory=deepcopy(bag),equipment=[])
        events = [dict(kind='check',name='heroes-preflight-result',tick=2,step='resume',questPoints=55,
                       journal='in-progress'),dict(kind='check',name='quest-journal-read',component=7363,
                       status='in-progress',outcome='complete'),dict(kind='milestone',name='heroes-accepted',
                       tick=3,lifeId=3,journal='in-progress')]
        trace = []
        tick = 4

        def state():
            return dict(tick=tick,player=dict(x=x,z=z,plane=0,hp=70),inventory=deepcopy(bag),equipment=[],
                        journal=list(quests.items()),questPoints=55,dialog=False,modal=-1)

        def emit(name,**fields):
            events.append(dict(kind='check',name=name,tick=tick,lifeId=3,state=state(),**fields))

        def action(name,params,**fields):
            events.append(dict(kind='action',name=name,parameters=params,before=state(),outcome='dispatched',**fields))

        def observe(**fields):
            trace.append(dict(event='stock',tick=tick+50,life=1,stage=1,qp=55,hp=70,x=x,z=z,level=0,herblore=25,
                              inventory=deepcopy(bag),equipment=[],bank=[],**fields))

        def travel(src):
            nonlocal x,z,tick
            x,z = SITES[src]
            tick += 5
            emit('quest-travel',outcome='complete',after=state(),
                 destination=dict(x=x,z=z,level=0,tolerance=2 if src.startswith('spawn') else 3))

        def result(src,id,amount,reason=None):
            emit('requirement-source-outcome',goal=f'Heroes lava eel {id}',itemId=id,source=src,before=0,after=amount,
                 acquired=amount,requested=1,target=1,remaining=1-amount,outcome='complete' if amount else 'failed',reason=reason)

        observe()
        emit('heroes-'+case['steps'][0])
        emit('heroes-eel-bank',ids=[227,229] if item==229 else [item],stock=[],taking=False)
        for earlier in PATHS[item][:PATHS[item].index(source)]:
            travel(earlier)
            attrs = dict(npcId=558,index=5) if earlier == GERRANT else dict(radius=8,reachable=True,count=1)
            emit('heroes-eel-unavailable',source=earlier,itemId=item,x=x,z=z,dispatched=False,**attrs)
            result(earlier,item,0,'Gerrant unavailable.' if earlier == GERRANT else 'No item gain observed')
        fault = dict(itemId=item,count=1,success=False,dispatched=False,fault=mode)
        if source.startswith('spawn'):
            travel(source)
            site = dict(x=x,z=z,source=source)
            emit('heroes-eel-fault',**site,**fault)
            emit('heroes-eel-pile',itemId=item,attempt=1,success=False,count=1,reachable=True,acquired=0,previous=tick-1,**site)
            tick += 2
            if item == 229:
                action('spellOnGroundItem',dict(x=x,z=z,itemId=item,spellComponent=1168))
                bag = [row for row in bag if row['id'] not in (556,563)]
                observe()
            else:
                action('pickupItem',dict(x=x,z=z,itemId=item))
            tick += 2
            bag.append(dict(id=item,slot=max(row['slot'] for row in bag)+1,count=1))
            observe(ground=dict(itemId=item,x=x,z=z,count=1,level=0,before=0,after=1,bank=0,active=False,respawn=20,tick=tick+49))
            method = {'method': 'telekinetic-grab'} if item == 229 else {}
            emit('heroes-eel-pile',itemId=item,attempt=2,success=True,count=1,reachable=True,acquired=1,
                 previous=tick-2,**site,**method)
        else:
            offer = dict(source=source,itemId=item,requested=1)
            for n in (0,1):
                travel(source)
                action('interactNpc',dict(npcIndex=10),target=dict(id=587 if item==229 else 576,x=x,z=z),option='Trade')
                tick += 2
                emit('supply-shop-stock',price=2,stock=5,coins=100,rowPresent=True,**offer)
                if n:
                    emit('heroes-eel-shop-order',itemId=item,stock=5,slot=2,price=2,amount=1)
                    action('shopBuy',dict(slot=2,amount=1))
                    tick += 2
                    next(r for r in bag if r['id']==995)['count'] -= 2
                    bag.append(dict(id=item,count=1,slot=len(bag)))
                    observe()
                else:
                    emit('heroes-eel-fault',stock=5,price=2,slot=2,**fault)
                emit('supply-shop-purchase',before=0,quantity=1,acquired=n,coinsSpent=2*n,**offer)
        result(source,item,1)
        for recipe in ({229:['fill','mix','brew'],307:['coat'],313:[]}[item]):
            tick += 1
            inputs,outputs,_ = bench.RECIPES[recipe]
            slots = [next(r['slot'] for r in bag if r['id']==i) for i in inputs]
            if recipe == 'fill':
                x,z = 3221,3226
                action('useItemOnLoc',dict(itemSlot=slots[0],locId=879,x=x,z=z))
            else:
                action('useItemOnItem',dict(sourceSlot=slots[0],targetSlot=slots[1]))
            bag = [r for r in bag if r['slot'] not in slots] + [dict(id=i,count=1,slot=s) for i,s in zip(outputs,slots)]
            tick += 2
            observe()
            emit('heroes-eel-recipe',source=recipe,ids=inputs+outputs,done=True,previous=tick-2,
                 before=[1]*len(inputs)+[0]*len(outputs),after=[0]*len(inputs)+[1]*len(outputs))
            if recipe == 'fill':
                result('fill',227,1)
        ready = dict(count=1,position=dict(x=x,z=z,level=0),questPoints=55)
        if item == 229:
            emit('heroes-eel-oil-ready',source='brew',itemId=1582,next='eel-rod',**ready)
        else:
            emit('heroes-eel-rod-ready',source='coat' if item==307 else 'held',itemId=1585,next='eel-entry',
                 bait=1,baitSource='held' if item==307 else source,**ready)
        live = deepcopy(initial)
        live.update(tick=tick+1,inventory=deepcopy(bag))
        live['player'].update(worldX=x,worldZ=z)
        return case,initial,live,events,trace,[],[],0

    def test_earned_source_and_handoff(self):
        for item,path in PATHS.items():
            for source in path:
                if source == GERRANT:
                    continue
                with self.subTest(item=item,source=source):
                    args = self.example(item,source)
                    result = bench.verify(*args)
                    verify_outcome(result,args[0])
                    proof = result['checks']['source-'+source]
                    self.assertEqual(proof['tick'],result['faults']['I02']['gained'])
                    self.assertLess(proof['dispatch'],proof['tick'])

    def test_every_prior_source_and_the_exact_receipt_are_required(self):
        for item,source,name,change in (
                (229,SECOND,'heroes-eel-bank',dict(stock=[dict(id=229,count=1)])),
                (229,SECOND,'heroes-eel-unavailable',dict(x=2809)),
                (229,SECOND,'spellOnGroundItem',dict(outcome='failed')),
                (229,SECOND,'spellOnGroundItem',dict(parameters=dict(x=2809,z=3342,itemId=229,spellComponent=1169))),
                (229,SECOND,'ground',dict(active=True)),
                (307,ROD,'ground',dict(x=2861)),
                (307,HARRY,'requirement-source-outcome',dict(acquired=1)),
                (307,HARRY,'interactNpc',dict(target=dict(id=558,x=2834,z=3445))),
                (313,HARRY,'heroes-eel-unavailable',dict(npcId=576)),
                (313,HARRY,'supply-shop-purchase',dict(coinsSpent=2)),
                (313,HARRY,'shopBuy',dict(parameters=dict(slot=3,amount=1))),
                (229,JATIX,'heroes-eel-shop-order',dict(itemId=227)),
                (229,JATIX,'useItemOnLoc',dict(outcome='failed'))):
            with self.subTest(item=item,source=source,name=name):
                args = self.example(item,source)
                row = next(frame['ground'] for frame in args[4] if 'ground' in frame) if name=='ground' else bench.named(args[3],name)[0]
                row.update(change)
                with self.assertRaises((AssertionError,ValueError,IndexError)):
                    bench.verify(*args)
