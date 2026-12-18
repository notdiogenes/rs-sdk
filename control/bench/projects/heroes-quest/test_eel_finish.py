"""Offline manifest and audit checks. Never launch LocalGame or write gameplay evidence."""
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


class FinishCases(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = json.loads((PROJECT/'suite.json').read_text())
        cls.rows = {k:plan(cls.spec,k,193) for k in cases.COHORTS}

    def test_seeds_and_pending_sources(self):
        self.assertEqual(cases.build(deepcopy(self.spec)),self.spec)
        pending = set()
        for key,rows in self.rows.items():
            self.assertEqual(key,'--'.join(rows[0]['steps']))
            for row in rows:
                f = row['fixture']
                if f.get('group')!='eel-finish':
                    pending.add(row['id'])
                    with self.assertRaises(ValueError):
                        cases.seed(row)
                    continue
                seed = cases.seed(row)
                self.assertLessEqual(len(seed['inventory']),28)
                self.assertEqual(seed['varps'][188],1)
                self.assertEqual(seed['equipment'],[dict(id=1540,count=1,slot=5)])
                self.assertEqual(bench.pack(seed)[1583],1)
                if 'slots' in f:
                    self.assertEqual(len(seed['inventory']),28-f['slots'])
                if 'supplyTarget' in row:
                    item,source = f['itemId'],f['source']
                    self.assertEqual(bench.pack(seed)[item],int(source=='held'))
                    self.assertEqual(bench.items(seed['bank'])[item],int(source=='bank'))
                    bad = deepcopy(row)
                    bad['supplyTarget']['count'] += 1
                    with self.assertRaises(AssertionError):
                        cases.seed(bad)
        sites = {'eel-2148-underground'}
        self.assertEqual({s for s in pending if not s.startswith('eel-946-')},sites)

    def sample(self):
        case = next(r for r in self.rows[cases.CAST] if r['id']=='eel-2148-taverley')
        cfg = cases.seed(case)
        quests = {k:'complete' for k in ('7345','7367','7368','7383')}
        quests['7363']='in-progress'
        initial = dict(inGame=True,tick=1,player=dict(worldX=2924,worldZ=9803,level=0,hp=70,isDead=False,lifeId=3),
                       questJournal=quests,questPoints=55,dialog=dict(isOpen=False),modalInterface=-1,
                       prayers=dict(prayerPoints=99),skills=[dict(name=k,level=v) for k,v in cfg['skills'].items()],
                       inventory=cfg['inventory'],equipment=cfg['equipment'])
        raw = [r for r in cfg['inventory'] if r['id']!=313]+[dict(id=2148,count=1)]
        live = deepcopy(initial)
        live['inventory'] = raw
        live['tick']=19
        live['player'].update(worldX=2889,worldZ=9767)

        def event(name,tick,spot,bag=None,**extra):
            bag = bag or cfg['inventory']
            x,z,level = spot
            s = dict(tick=tick,inventory=deepcopy(bag),equipment=cfg['equipment'],questPoints=55,
                     journal=list(quests.items()),modal=-1,dialog=False,player=dict(x=x,z=z,plane=level,hp=70))
            e = dict(kind='check',name=name,tick=tick,lifeId=3,state=s,questPoints=55,position=dict(x=x,z=z,level=level),
                     shield=1540,rod=1,bait=bench.items(bag)[313],jail=0,dusty=1,freeSlots=28-len(bag))
            e.update(extra)
            return e

        def send(name,tick,spot,params,**extra):
            return dict(kind='action',name=name,outcome='dispatched',before=event('_',tick,spot)['state'],
                        parameters=params,**extra)

        east,west,spot = cases.EAST,cases.WEST,cases.SPOT
        door = dict(id=2623,x=2924,z=9803)
        cast = dict(index=7,x=2889,z=9766,tick=10)
        journal = dict(kind='check',name='quest-journal-read',component=7363,status='in-progress',outcome='complete')
        events = [dict(kind='check',name='heroes-preflight-result',tick=2,step='resume',questPoints=55,
                       journal='in-progress'),journal.copy(),event('heroes-accepted',3,east,journal='in-progress'),
                  event('heroes-eel-gate',4,east),
                  send('useItemOnLoc',5,east,dict(itemSlot=2,locId=2623,x=2924,z=9803),item={'id':1590}),
                  event('heroes-eel-cross',5,east,**door,itemSlot=2,itemId=1590),
                  event('heroes-eel-landing',6,west,**door),
                  event('heroes-eel-gate-ready',7,west,source='dusty-key',next=cases.FISH),
                  event('heroes-eel-fish',8,west),
                  send('interactNpc',10,spot,dict(npcIndex=7,optionIndex=1),option='Bait',
                       target=dict(id=800,x=2889,z=9766,reachable=True)),
                  event('heroes-eel-cast',10,spot,npcId=800,optionIndex=1,cast=cast),
                  event('heroes-eel-caught',15,spot,raw,cast=cast,source='taverley',itemId=2148,spent=1,acquired=1),
                  send('clickComponent',16,spot,dict(componentId=7363)),journal.copy(),
                  event('heroes-eel-fish-ready',18,spot,raw,source='taverley',itemId=2148,count=1,
                        spent=1,next=cases.COOK,page='Entranan firebird feather - I now have one! I now have a raw lava eel.')]
        trace = [dict(event='stock',tick=tick,stage=1,qp=55,level=0,hp=70,x=x,z=z,inventory=deepcopy(bag),
                      equipment=cfg['equipment'],bank=[])
                 for tick,x,z,bag in [(10,2924,9803,cfg['inventory']),(25,2889,9767,raw)]]
        return case,initial,live,events,trace,[],[],0

    def test_gate_and_cast_need_native_effect_and_ordered_packets(self):
        args = self.sample()
        result = bench.verify(*args)
        verify_outcome(result,args[0])
        self.assertEqual(result['checks']['handoff-2']['spent'],1)
        for label in ('door','key','landing','handoff','option','spot','count','journal','engine'):
            with self.subTest(label=label), self.assertRaises((AssertionError,IndexError)):
                args = self.sample()
                events,trace = args[3:5]
                if label=='door':
                    events[4]['outcome']='failed'
                if label=='key':
                    events[4]['item']['id']=1591
                if label=='landing':
                    events[6]['state']['player']['x']+=1
                if label=='handoff':
                    events[8]['state']['inventory'].pop()
                if label=='option':
                    events[9]['option']='Lure'
                if label=='spot':
                    events[9]['target']['id']=799
                if label=='count':
                    events[11]['spent']=0
                if label=='journal':
                    events[14]['page']='I can catch a lava eel.'
                if label=='engine':
                    trace[1]['bank']=[dict(id=2148,count=1)]
                bench.verify(*args)

    def test_cooking_requires_dispatch_native_exchange_and_exact_site(self):
        for method,id,x,z in [('range',2728,2817,3444),('fire',2732,3245,3246)]:
            def stock(tick,item):
                return dict(event='stock',tick=tick,bank=[],inventory=[dict(id=i,count=1) for i in (1583,item)],
                            equipment=[],hp=70,x=x-1,z=z,level=0,player=dict(x=x-1,z=z,plane=0))

            trace = [stock(3,2148),stock(6,2149)]
            dispatch = dict(name='useItemOnLoc',kind='action',outcome='dispatched',before=trace[0],
                            item=dict(id=2148),parameters=dict(locId=id,x=x,z=z,itemSlot=1))
            cooking = dict(name='food-cooking',kind='milestone',raw=2148,cooked=2149,level=0,
                           tile=[x,z],consumed=1,acquired=1) if method=='range' else dict(
                               name='heroes-eel-fire',kind='check',id=2732,x=x,z=z,before=1,raw=0,cooked=1)
            receipt = dict(kind='check',name='heroes-eel-conversion',raw=2148,cooked=2149,
                           consumed=1,acquired=1,source=method,state=trace[1])
            events = [dispatch,cooking,receipt]
            self.assertEqual(bench.exchanges(events,trace)[0]['source'],method)
            for label in ('site','consumed','raw','bank'):
                with self.subTest(label=label), self.assertRaises((AssertionError,IndexError)):
                    broken = deepcopy(events)
                    rows = deepcopy(trace)
                    if label=='site':
                        broken[0]['parameters']['x']+=1
                    if label=='consumed':
                        broken[2]['consumed']=0
                    if label=='raw':
                        rows[1]['inventory'].append(dict(id=2148,count=1))
                    if label=='bank':
                        rows[0]['bank'].append(dict(id=2149,count=1))
                    bench.exchanges(broken,rows)

    def test_banked_cooked_eel_can_be_retrieved_by_the_preceding_kit_only_with_a_receipt(self):
        case = next(r for r in self.rows[cases.COOK] if r['id']=='eel-2149-bank')
        seed = cases.seed(case)
        stock = seed['inventory']+[dict(id=2149,count=1)]
        page = ('Entranan firebird feather - I now have one! A cooked lava eel - I now have one! '
                'Katrine (the leader of the Black Arm Gang in south-west Varrock) can help me.')

        def frame(tick,name,**extra):
            state = dict(tick=tick,player=dict(x=3013,z=3356,plane=0,hp=70),inventory=stock,equipment=seed['equipment'],
                         journal=[['7363','in-progress']],questPoints=55,dialog=False,modal=-1)
            return dict(name=name,tick=tick,lifeId=3,state=state,questPoints=55,
                        position=dict(x=3013,z=3356,level=0),**extra)

        take = frame(7,'heroes-eel-withdraw',id=2149,confirmed=True)
        kit = frame(9,'heroes-eel-kit-ready',itemId=2149,count=1,source='bank')
        start = frame(10,'heroes-eel-cook')
        click = dict(kind='action',name='clickComponent',parameters=dict(componentId=7363),
                     before=dict(tick=11),outcome='dispatched')
        journal = dict(name='quest-journal-read',component=7363,status='in-progress',outcome='complete')
        ready = frame(13,'heroes-eel-cook-ready',next='black-arm',source='held',method='held',page=page,
                      count=1,itemId=2149,raw=0,consumed=0)
        receipt = dict(source='bank',itemId=2149,tick=7,before=1,after=0)
        first_click = dict(click,before=dict(tick=10))
        events = [take,kit,start,first_click,journal.copy(),click,journal,ready]
        proof = bench.finish(cases.COOK,events,ready,[receipt],'black-arm')
        self.assertEqual(proof['journal'],11)
        with self.assertRaises(AssertionError):
            bench.finish(cases.COOK,events[:6]+[ready],ready,[receipt],'black-arm')
        checks = {}
        bench.source_check(case,seed,[seed],proof,checks,{'I02':dict(gained=7)})
        self.assertEqual(checks['source-bank']['effect'],receipt)
        with self.assertRaises(ValueError):
            bench.finish(cases.COOK,events,ready,[],'black-arm')
        with self.assertRaises(AssertionError):
            bench.source_check(case,seed,[seed],proof,{}, {'I02':dict(gained=8)})
        take['lifeId'] = 2
        with self.assertRaises(AssertionError):
            bench.finish(cases.COOK,events,ready,[receipt],'black-arm')


if __name__=='__main__':
    unittest.main()
