"""Offline verifier fixtures. No world launches or game evidence are generated."""
from copy import deepcopy
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0,str(PROJECT.parents[1]/'script-project'))
try:
    from main import verify_outcome
    import eel_cases as cases
    import heroes_eel as bench
finally:
    sys.path.pop(0)


class EelTests(unittest.TestCase):
    def test_supply_receipts_ignore_food_events_without_item_ids(self):
        food = dict(name='requirement-source-outcome', goal='food', source='bank', acquired=5)
        self.assertEqual(bench.supplies([food], []), [])

    def example(self, key=cases.COAT):
        case = dict(id='clean',steps=key.split('--'),values=dict(gang='phoenix'),outcome='pass',
                    scenarios=[],fixture=dict(group='eel',start=cases.PORT[:]),checks=['handoff-1'])
        if len(case['steps'])==2:
            case['checks'].append('handoff-2')
        cfg = cases.seed(case)
        bag = [dict(i,slot=n) for n,i in enumerate(cfg['inventory'])]
        quests = {k:'complete' for k in ('7345','7367','7368','7383')}
        quests['7363'] = 'in-progress'
        position = dict(x=3048,z=3234,level=0)
        initial = dict(inGame=True,tick=1,player=dict(worldX=3048,worldZ=3234,level=0,hp=70,isDead=False,lifeId=3),
                       questJournal=quests,questPoints=55,dialog=dict(isOpen=False),modalInterface=-1,
                       prayers=dict(prayerPoints=99),skills=[dict(name='Mining',level=50),dict(name='Herblore',level=25)],
                       inventory=deepcopy(bag),equipment=[])
        journal = dict(kind='check',name='quest-journal-read',component=7363,status='in-progress',outcome='complete')
        events = [dict(kind='check',name='heroes-preflight-result',tick=2,step='resume',questPoints=55,
                       journal='in-progress'),journal.copy(),dict(kind='milestone',name='heroes-accepted',
                       tick=3,lifeId=3,journal='in-progress')]
        trace = []
        tick = 4

        def observe():
            trace.append(dict(event='stock',tick=tick+50,stage=1,qp=55,life=1,hp=70,herblore=25,
                              inventory=deepcopy(bag),bank=[],equipment=[],**position))

        def snapshot():
            return dict(tick=tick,questPoints=55,player=dict(x=3048,z=3234,plane=0,hp=70),
                        journal=[['7363','in-progress']],inventory=deepcopy(bag),equipment=[],modal=-1,dialog=False)

        def label(name,**data):
            events.append(dict(kind='milestone',name=name,tick=tick,lifeId=3,state=snapshot(),**data))

        def recipe(name):
            nonlocal tick, bag
            inputs, outputs, _ = bench.RECIPES[name]
            values = lambda: [bench.items(bag)[i] for i in inputs+outputs]
            before = values()
            slots = [next(row['slot'] for row in bag if row['id']==item) for item in inputs]
            events.append(dict(kind='action',name='useItemOnItem',outcome='dispatched',before=snapshot(),
                               parameters=dict(sourceSlot=slots[0],targetSlot=slots[1])))
            bag = [r for r in bag if r['slot'] not in slots]
            bag.extend(dict(id=i,count=1,slot=s) for i,s in zip(outputs,slots))
            tick += 2
            observe()
            label('heroes-eel-recipe',ids=inputs+outputs,before=before,after=values(),previous=tick-2,source=name,
                  success=True,done=True)

        observe()
        for step in case['steps']:
            label('heroes-'+step)
            tick += 1
            if step==cases.KIT:
                if not bench.items(bag)[1582]:
                    events.append(dict(kind='action',name='talkToNpc',outcome='dispatched',before=snapshot(),
                                       parameters=dict(npcIndex=6),target=dict(id=558)))
                    tick += 2
                    events.append(dict(kind='action',name='clickDialogOption',outcome='dispatched',before=snapshot(),
                                       option=bench.eel_probes.CHOICE))
                    tick += 3
                    bag.append(dict(id=1581,count=1,slot=len(bag)))
                    observe()
                    trace[-1].update(x=3013,z=3225)
                    label('heroes-eel-gerrant',source='gerrant',npcId=558,index=6,itemId=1581,before=0,after=1,acquired=1)
                    item,source,following = 1581,'gerrant',cases.OIL
                else:
                    item,source,following = 1582,'held',cases.ROD
                events.append(journal.copy())
                label('heroes-eel-kit-ready',source=source,itemId=item,next=following,count=1,position=position,
                      questPoints=55,journal='in-progress',objectives=bench.feather.POSSESSION+
                      " I can make an oily fishing rod with Gerrant's slime")
            elif step==cases.OIL:
                recipe('mix')
                recipe('brew')
                label('heroes-eel-oil-ready',source='brew',itemId=1582,next=cases.ROD,count=1,
                      position=position,questPoints=55)
            else:
                recipe('coat')
                label('heroes-eel-rod-ready',source='coat',itemId=1585,next='eel-entry',count=1,
                      position=position,questPoints=55,bait=1,baitSource='held')
        live = deepcopy(initial)
        live.update(tick=tick+1,inventory=deepcopy(bag))
        return case,initial,live,events,trace,[],[],0

    def test_clean_solo_and_adjacent_handoffs(self):
        for key in (cases.KIT,cases.OIL,cases.ROD,cases.MIX,cases.SKIP,cases.COAT):
            with self.subTest(key=key):
                args = self.example(key)
                verify_outcome(bench.verify(*args),args[0])

    def test_wrong_inputs_or_vial_cannot_earn_a_coat(self):
        for change in ('missing vial','wrong slot','wrong herb','untrained','wrong output','no dispatch'):
            with self.subTest(change=change):
                args = self.example()
                events,trace = args[3:5]
                if change=='missing vial':
                    trace[-1]['inventory'] = [i for i in trace[-1]['inventory'] if i['id']!=229]
                elif change=='wrong slot':
                    bench.named(events,'useItemOnItem')[-1]['parameters']['targetSlot'] = 0
                elif change=='wrong herb':
                    bench.named(events,'heroes-eel-recipe')[0]['ids'][0] = 257
                elif change=='untrained':
                    trace[1]['herblore'] = 24
                elif change=='wrong output':
                    bench.named(events,'heroes-eel-recipe')[-1]['after'][-1] = 0
                else:
                    bench.named(events,'useItemOnItem')[0]['outcome'] = 'failed'
                with self.assertRaises((AssertionError,ValueError)):
                    bench.verify(*args)

    def test_no_unearned_intermediate_source(self):
        args = self.example(cases.OIL)
        goal = dict(id=97,count=1,source='mix')
        args[0].update(id='eel-97-mix',supplyTarget=goal,scenarios=['I02'])
        args[0]['fixture'].update(cases.source_entry(cases.OIL,97,'mix'))
        result = bench.verify(*args)
        self.assertEqual(result['checks']['required-items']['count'],1)
        self.assertFalse(bench.pack(args[2])[97])
        args[0]['supplyTarget']['source']='bank'
        with self.assertRaises(AssertionError):
            bench.verify(*args)

    def test_missing_choice_and_wrong_gerrant_rejected(self):
        for name in ('talkToNpc','clickDialogOption'):
            args = self.example(cases.MIX)
            event = bench.single(args[3],name)
            event.update(target=dict(id=559),option='Trade')
            with self.assertRaises((IndexError,ValueError,AssertionError)):
                bench.verify(*args)

    def test_disconnected_handoffs_rejected(self):
        args = self.example()
        bench.single(args[3],'heroes-eel-rod')['state']['inventory'].pop()
        with self.assertRaises(AssertionError):
            bench.verify(*args)

    def test_interrupted_bank_needs_one_real_exchange(self):
        item = dict(id=1582,count=1,slot=0)
        a,b = dict(inventory=[],equipment=[],bank=[item]),dict(event='stock',tick=95,inventory=[item],equipment=[],bank=[])
        visit = dict(name='heroes-eel-bank',ids=[1582,1581],id=1582,taking=True,tick=10,lifeId=1,stock=[item],state=a)
        packet = dict(name='bankWithdraw',kind='action',outcome='dispatched',parameters=dict(amount=1),before=dict(tick=12))
        take = dict(name='heroes-eel-withdraw',confirmed=True,id=1582,lifeId=1,tick=13,bankBefore=1,bankAfter=0,
                    acquired=1,state=b)
        self.assertEqual(bench.withdrawals([visit,packet,take],[a,b])[0]['itemId'],1582)
        b['bank']=[item]
        with self.assertRaises(AssertionError):
            bench.withdrawals([visit,packet,take],[a,b])

    def test_saved_stock_and_stage(self):
        case,_,live,*_ = self.example()
        game = SimpleNamespace(directory=PROJECT)
        with patch.object(bench,'saved_stage',return_value=1):
            self.assertIn('saved-checkpoint',bench.reload(game,case,live,deepcopy(live)))
            edited = deepcopy(live)
            edited['inventory'].pop()
            with self.assertRaises(AssertionError):
                bench.reload(game,case,live,edited)
        with patch.object(bench,'saved_stage',return_value=0), self.assertRaises(AssertionError):
            bench.reload(game,case,live,live)
