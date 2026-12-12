"""Offline replay shapes for web scouting, a real cast and the return journey."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0,str(PROJECT.parents[1]/'script-project'))
try:
    from suite import plan
    from main import verify_outcome
    import eel_finish_cases as cases
    import heroes_eel_finish as bench
finally:
    sys.path.pop(0)


class MazeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rows = plan(json.loads((PROJECT/'suite.json').read_text()),'eel-fish',193)
        cls.rows = {r['id']:r for r in rows}

    def example(self,loss=False):
        case = self.rows['eel-2148-lava-maze' if loss else 'eel-946-held']
        cfg = cases.seed(case)
        quests = {k:'complete' for k in ('7345','7367','7368','7383')}
        quests['7363']='in-progress'
        bag = deepcopy(cfg['inventory'])
        gear = cfg['equipment']
        knife = next(i for i,r in enumerate(bag) if r['id']==946)
        initial = dict(inGame=True,tick=1,player=dict(worldX=3029,worldZ=3852,level=0,hp=70,isDead=False,lifeId=3),
                       questJournal=quests,questPoints=55,dialog=dict(isOpen=False),modalInterface=-1,
                       prayers=dict(prayerPoints=99),skills=[dict(name=k,level=v) for k,v in cfg['skills'].items()],
                       inventory=deepcopy(bag),equipment=gear)
        journal = dict(name='quest-journal-read',kind='check',component=7363,status='in-progress',outcome='complete')
        events = [dict(kind='check',name='heroes-preflight-result',tick=2,step='resume',questPoints=55,
                       journal='in-progress'),journal.copy(),dict(kind='milestone',name='heroes-accepted',
                       tick=3,lifeId=3,journal='in-progress')]
        tick,x,z = 4,3029,3852
        trace = []

        def state():
            return dict(tick=tick,questPoints=55,journal=list(quests.items()),modal=-1,dialog=False,
                        player=dict(x=x,z=z,plane=0,hp=70,inCombat=False),inventory=deepcopy(bag),equipment=gear)

        def event(name,**data):
            events.append(dict(name='heroes-eel-'+name,kind='check',tick=tick,lifeId=3,questPoints=55,
                               position=dict(x=x,z=z,level=0),state=state(),**data))

        def packet(name,params,**data):
            events.append(dict(name=name,kind='action',parameters=params,before=state(),outcome='dispatched',**data))

        def observe():
            trace.append(dict(event='stock',tick=tick+90,stage=1,qp=55,level=0,hp=70,x=x,z=z,
                              inventory=deepcopy(bag),equipment=gear,bank=[]))

        def cross(inbound,missed=False):
            nonlocal tick,x,z
            x,z = (3029 if inbound else 3031),3852
            tick += 4
            cut = dict(id=733,x=3030,z=3852,itemSlot=knife,inbound=inbound)
            if missed:
                events.append(dict(name='heroes-dungeon-fault',kind='setback',fault='fish-web',state=state(),
                                   tick=tick,lifeId=3,dispatched=False,success=False,itemId=946,slot=knife,**cut))
                event('web-cut',success=False,**cut)
                tick += 5
            packet('useItemOnLoc',dict(locId=733,x=3030,z=3852,itemSlot=knife),item=dict(id=946))
            event('web-cut',success=True,**cut)
            tick += 2
            to = 3031 if inbound else 3029
            packet('walkTo',dict(x=to,z=3852,running=True))
            event('web-walk',id=734,x=to,z=3852,inbound=inbound)
            x = to
            tick += 1
            event('web-through',inbound=inbound,dispatch=tick-1)

        observe()
        for trip in range(1+int(loss)):
            event('fish')
            cross(True,missed=not loss)
            x,z = 3070,3838
            tick += 35
            event('maze-site',id=2630,x=3070,z=3839,optionIndex=1)
            cross(False)
            cross(True)
            x,z = 3070,3838
            tick += 35
            cast = dict(x=3070,z=3839,tick=tick)
            packet('interactLoc',dict(locId=2630,x=3070,z=3839,optionIndex=1),option='Bait',
                   target=dict(id=2630,x=3070,z=3839,reachable=True))
            event('cast',cast=cast,locId=2630,optionIndex=1)
            tick += 5
            stack = next(i for i in bag if i['id']==313)
            stack['count'] -= 1
            if not stack['count']:
                bag.remove(stack)
            bag.append(dict(id=2148,count=1))
            observe()
            event('caught',source='lava-maze',cast=cast,itemId=2148,acquired=1,spent=1)
            cross(False)
            if loss and not trip:
                fault = dict(name='heroes-dungeon-fault',kind='setback',fault='fish-loss',tick=tick,
                             state=state(),lifeId=3,dispatched=False,itemId=2148,drop=dict(x=x,z=z,id=2148))
                tick += 2
                bag.pop()
                observe()
                fault.update(after=dict(lifeId=3,tick=tick,state=state()))
                events.append(fault)
                event('resupply',reason='lost eel before handoff')
        packet('clickComponent',dict(componentId=7363))
        events.append(journal.copy())
        tick += 2
        event('maze-retreat',x=3015,z=3825)
        packet('walkTo',dict(x=3015,z=3825))
        tick += 20
        x,z = 3015,3825
        event('walk',x=x,z=z,tolerance=0,success=True)
        since = tick
        for tick in range(since,since+17):
            event('maze-clear',since=since,lastDamageTick=since-3)
        event('fish-ready',next='eel-cook',source='lava-maze',itemId=2148,count=1,bait=0,spent=1,rod=1,
              page='Entranan firebird feather - I now have one! I now have a raw lava eel.')
        live = dict(initial,tick=tick+1,inventory=deepcopy(bag),player=dict(initial['player'],worldX=x,worldZ=z,
                    combat=dict(inCombat=False,lastDamageTick=since-3)))
        return case,initial,live,events,trace,[],[],0

    def test_web_and_replacement_require_complete_round_trips(self):
        for loss in (False,True):
            with self.subTest(loss=loss):
                args = self.example(loss)
                result = bench.verify(*args)
                verify_outcome(result,args[0])
                self.assertEqual(len(result['checks']['handoff-1']['effect']['web']),4)
                retreat = result['checks']['handoff-1']['retreat']
                self.assertEqual(retreat['confirmed']-retreat['clearSince'],16)

    def test_retreat_needs_real_travel_and_the_whole_quiet_interval(self):
        for label in ('packet','landing','skipped','combat','damage','moved','life','ready','live','late-damage'):
            with self.subTest(label=label):
                args = self.example()
                live,events = args[2:4]
                sample = bench.named(events,'heroes-eel-maze-clear')[8]
                if label=='packet':
                    bench.named(events,'walkTo')[-1]['outcome']='failed'
                elif label=='landing':
                    bench.single(events,'heroes-eel-walk')['state']['player']['x']=3029
                elif label=='skipped':
                    events.remove(sample)
                elif label=='combat':
                    sample['state']['player']['inCombat']=True
                elif label=='damage':
                    sample['lastDamageTick']=sample['tick']
                elif label=='moved':
                    sample['state']['player']['z']+=1
                elif label=='life':
                    sample['lifeId']+=1
                elif label=='ready':
                    bench.single(events,'heroes-eel-fish-ready')['state']['player']['inCombat']=True
                elif label=='live':
                    live['player']['combat']['inCombat']=True
                else:
                    live['player']['combat']['lastDamageTick']=live['tick']-15
                with self.assertRaises((AssertionError,IndexError,ValueError)):
                    bench.verify(*args)

    def test_reject_forged_route_or_stock(self):
        for label in ('unscouted','weapon','crossing','landing','wrong-site','fake-loss','dispatch','stock'):
            with self.subTest(label=label):
                args = self.example(label=='fake-loss')
                events,trace = args[3:5]
                if label=='unscouted':
                    events.remove(bench.single(events,'heroes-eel-maze-site'))
                elif label=='weapon':
                    bench.named(events,'useItemOnLoc')[0]['item']['id']=1585
                elif label=='crossing':
                    events.remove(bench.named(events,'heroes-eel-web-through')[-1])
                elif label=='landing':
                    bench.named(events,'heroes-eel-web-through')[-1]['state']['player']['x']=3031
                elif label=='wrong-site':
                    bench.single(events,'interactLoc')['parameters']['x']=2750
                elif label=='fake-loss':
                    trace.pop(2)
                elif label=='dispatch':
                    bench.single(events,'heroes-dungeon-fault')['dispatched']=True
                else:
                    trace[-1]['bank']=[dict(id=2148,count=1)]
                with self.assertRaises((AssertionError,IndexError,ValueError)):
                    bench.verify(*args)
