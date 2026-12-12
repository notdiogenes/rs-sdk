"""Offline receipt and deterministic seed checks for the Black Arm adjacency bench."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import heroes_arm_pairs as bench
finally:
    sys.path.pop(0)

import arm_pairs
from black_arm_cases import ARMOUR, STAGES
from black_arm_solo import PAGES
from ice_death import items, pack


class ArmPairs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = arm_pairs.build(json.loads((PROJECT / 'suite.json').read_text()))
        cls.rows = {k:plan(cls.spec,k,193) for k in arm_pairs.COHORTS}
        cls.clean = {k:next(row for row in rows if row['id']=='clean') for k,rows in cls.rows.items()}

    def test_declared_pairs_and_supported_inputs(self):
        self.assertEqual(arm_pairs.build(deepcopy(self.spec)),self.spec)
        self.assertEqual(len(bench.STEPS),10)
        for key,rows in self.rows.items():
            first,second = key.split('--')
            self.assertEqual(rows,plan(self.spec,key,193))
            self.assertEqual(STAGES[first][2],second)
            self.assertEqual(STAGES[first][3],STAGES[second][0])
            for row in rows:
                if row['id'] != 'clean':
                    with self.assertRaisesRegex(ValueError,'Pending'):
                        bench.seed(row)
                    continue
                self.assertEqual(row['steps'],[first,second])
                self.assertEqual(row['checks'],['handoff-1','handoff-2'])
                cfg = bench.seed(row)
                self.assertEqual(cfg['varps'][188],STAGES[first][0])
                self.assertEqual(cfg['varps'][145],4)
                self.assertNotIn(146,cfg['varps'])
                self.assertNotIn(101,cfg['varps'])
                self.assertEqual(list(cfg['position'].values()),STAGES[first][1])
                self.assertEqual((pack(cfg)[1583],pack(cfg)[2149]),(1,1))
                self.assertEqual([pack(cfg)[i] for i in ARMOUR],[1,1,1])
                self.assertEqual(cfg['bank'],[])
                self.assertEqual(bench.seed(row),cfg)

    def test_pair_does_not_preaward_the_second_handoff(self):
        for key,row in self.clean.items():
            first = row['steps'][0]
            cfg = bench.seed(row)
            bag = items(cfg['inventory'])
            self.assertEqual(bag[1584],int(first in ('garv','present-papers')))
            self.assertEqual(bag[1577],int(first == 'black-arm-return'))
            self.assertEqual(bag[1588],int(first == 'treasure'))
            self.assertFalse(bag[1586] or bag[1579])
            if first in ('black-arm','disguise'):
                self.assertFalse(cfg['equipment'])
            else:
                self.assertEqual({e['id']:e['slot'] for e in cfg['equipment']},ARMOUR)
            if first == 'keyring':
                peer = bench.seed(row,peer=True)
                self.assertEqual(peer['varps'][188],4)
                self.assertEqual(peer['varps'][146],10)
                self.assertEqual((pack(peer)[1586],pack(peer)[1588]),(1,0))
                self.assertEqual(row['fixture']['peerStep'],'grip')

    def test_changed_step_or_seed_is_rejected(self):
        row = deepcopy(self.clean['papers--garv'])
        row['fixture']['stage'] = 9
        with self.assertRaises(AssertionError):
            bench.seed(row)
        row['steps'].reverse()
        with self.assertRaises(ValueError):
            bench.seed(row)

    def test_disguise_needs_each_wear_dispatch_and_the_inventory_transfer(self):
        def state(tick, gear):
            return dict(tick=tick, player=dict(x=3186,z=3385,plane=0,hp=70), questPoints=55,
                        inventory=[dict(id=995,count=60)] + [dict(id=i,count=1) for i in ARMOUR if i not in gear],
                        equipment=[dict(id=i) for i in gear], journal=[['7363','in-progress']], modal=-1, dialog=False)
        span = [dict(name='heroes-disguise',state=state(1,[]))]
        gear = []
        for item,slot in ARMOUR.items():
            gear.append(item)
            span.append(dict(name='useInventoryItem',kind='action',item=dict(id=item),parameters={},outcome='dispatched'))
            span.append(dict(name='heroes-disguise-piece',id=item,slot=slot,source='held',lifeId=1,
                             state=state(len(gear)+1,gear)))
        end = dict(name='heroes-disguise-ready',state=state(6,gear),tick=6,lifeId=1,stage=7,
                   page=PAGES[7],next='black-arm-outbound',source='journal',partner='peer',pieces=gear,
                   position=dict(x=3186,z=3385,level=0))
        span.append(end)
        self.assertEqual(bench.transition('disguise',span,end)['tick'],6)
        with self.assertRaises(AssertionError):
            bench.transition('disguise',span[:1]+span[2:],end)
        end['state']['inventory'].append(dict(id=1165,count=1))
        with self.assertRaises(AssertionError):
            bench.transition('disguise',span,end)

    def test_keyring_requires_paired_evidence(self):
        frame = dict(tick=1,player=dict(x=2775,z=3197,plane=0,hp=70),inventory=[],equipment=[])
        before = dict(name='heroes-keyring',state=frame)
        end = dict(name='heroes-keyring-ready',state=frame,tick=5,lifeId=1,stage=11,next='treasure',
                   position=dict(x=2775,z=3197,level=0),page=PAGES[11],source='drop',partner='peer')
        with self.assertRaises(AssertionError):
            bench.transition('keyring',[before,end],end)

    def receipt(self):
        case = self.clean['present-papers--misc-key']
        cfg = bench.seed(case)
        initial = dict(inGame=True,tick=1,player=dict(name='actor',lifeId=1,isDead=False,hp=70,
                       worldX=2774,worldZ=3188,level=0),questPoints=55,questJournal={'7363':'in-progress'},
                       dialog=dict(isOpen=False),modalInterface=-1,inventory=cfg['inventory'],equipment=cfg['equipment'])
        held = deepcopy(initial['inventory'])
        def frame(tick):
            return dict(tick=tick,inventory=deepcopy(held),equipment=cfg['equipment'],questPoints=55,
                        journal=[['7363','in-progress']],player=dict(x=2774,z=3188,plane=0,hp=70),modal=-1,dialog=False)
        events = [dict(name='heroes-preflight-result',step='resume',tick=1,journal='in-progress',questPoints=55),
                  dict(name='quest-journal-read',component=7363,status='in-progress',outcome='complete'),
                  dict(name='heroes-accepted',journal='in-progress',tick=2)]
        for step, tick in zip(case['steps'],(3,9)):
            stage,_,successor,goal = STAGES[step]
            events.append(dict(name='heroes-gang-route',step=step,lifeId=1,state=frame(tick)))
            events.append(dict(name='heroes-'+step,kind='phase',tick=tick,lifeId=1,partner='peer',state=frame(tick)))
            def journal(j,t):
                events.append(dict(name='clickComponent',kind='action',outcome='dispatched',parameters=dict(componentId=7363)))
                events.append(dict(name='quest-journal-read',component=7363,status='in-progress',outcome='complete',tail=PAGES[j]))
                events.append(dict(name='heroes-gang-journal',tick=t,stage=j,lifeId=1,page=PAGES[j],state=frame(t)))
            journal(stage,tick+1)
            events.append(dict(name='talkToNpc',kind='action',outcome='dispatched',parameters=dict(npcIndex=456)))
            events.append(dict(name='heroes-black-arm-talk',success=True,index=456,id=792))
            if stage == 10:
                held.remove(dict(id=1584,count=1))
            else:
                held.append(dict(id=1586,count=1))
            journal(goal,tick+4)
            events.append(dict(name='heroes-'+step+'-ready',kind='milestone',stage=goal,tick=tick+5,lifeId=1,
                               source='grip' if stage==11 else 'journal',partner='peer',next=successor,
                               page=PAGES[goal],position=dict(x=2774,z=3188,level=0),state=frame(tick+5)))
        return case,initial,dict(initial,tick=15,inventory=held),events

    def test_contiguous_grip_handovers(self):
        case,initial,live,events = self.receipt()
        result = bench.verify(case,initial,live,events,0)
        self.assertEqual([row['step'] for row in result['handoffs']],case['steps'])
        self.assertEqual([row['tick'] for row in result['handoffs']],[8,14])
        for mutate in ('dispatch','life','stock','exit'):
            broken = deepcopy(events)
            decisions = [e for e in broken if e['name']=='heroes-gang-route']
            if mutate == 'dispatch':
                next(e for e in broken if e['name']=='talkToNpc')['outcome'] = 'failed'
            if mutate == 'life':
                decisions[1]['lifeId'] += 1
            if mutate == 'stock':
                decisions[1]['state']['inventory'].append(dict(id=1586,count=1))
            with self.assertRaises(AssertionError):
                bench.verify(case,initial,live,broken,int(mutate=='exit'))


if __name__ == '__main__':
    unittest.main()
