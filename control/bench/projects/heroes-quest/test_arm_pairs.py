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
    from main import verify_outcome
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
                if row['id'] == 'brimhaven-ashore':
                    self.assertEqual((first,second),('black-arm-outbound','grubor'))
                    self.assertEqual(bench.seed(row)['position'],dict(x=2772,z=3234,level=0))
                    continue
                if 'supplyTarget' in row and row['fixture'].get('group') == 'arm-adjacent':
                    self.assertEqual(row['scenarios'],['I02'])
                    continue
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

    def test_adjacent_source_seeds_are_bound_to_the_selected_route(self):
        active = [row for rows in self.rows.values() for row in rows
                  if 'supplyTarget' in row and row['fixture'].get('group') == 'arm-adjacent']
        self.assertEqual({r['id'] for r in active},{
            'disguise-1165-held','disguise-1125-held','disguise-1077-held','i995-inventory',
            'papers-1584-trobert','misc-key-1586-grip','chest-1577-search','katrine-1577-held','katrine-1579-exchange'})
        for row in active:
            cfg = bench.seed(row)
            target = row['supplyTarget']
            item = target['id']
            bag = items(cfg['inventory'])
            self.assertFalse(cfg['bank'])
            self.assertEqual(cfg['varps'][188],STAGES[row['steps'][0]][0])
            self.assertEqual(bag[item],target['count'] if target['source'] in ('held','inventory') else 0)
            if item in ARMOUR:
                self.assertFalse(cfg['equipment'])
                self.assertEqual([bag[i] for i in row['fixture']['lookalikes']],[1,1])
            if row['steps'][1] == 'katrine':
                self.assertEqual((bag[1577],bag[1579]),(1,0))
            for edit in ({'count':0},{'source':'bank'},{'id':1}):
                changed = deepcopy(row)
                changed['supplyTarget'].update(edit)
                with self.assertRaises(AssertionError):
                    bench.seed(changed)

    def test_ashore_arrival_and_password_use_the_same_earned_equipment(self):
        spec = bench.arm.wire_black_arm_cases(deepcopy(self.spec))
        def arrival(key):
            return next(row for row in plan(spec,key,193) if row['id']=='brimhaven-ashore')
        solo, pair = arrival('black-arm-outbound'), arrival('black-arm-outbound--grubor')
        cfg = bench.seed(pair)
        self.assertEqual(cfg,bench.arm.seed(solo))
        self.assertEqual(cfg['varps'][188],7)
        self.assertEqual([pack(cfg)[i] for i in (995,379,313,1585,1590,1591,1583,2149)], [90,12,9,1,1,1,1,1])
        self.assertEqual({i['slot']:i['id'] for i in cfg['equipment']},{0:1165,4:1125,5:1540,7:1077,9:1580})
        journal = {str(i):'complete' for i in (7345,7367,7368,7383)}
        journal['7363'] = 'in-progress'
        def live(t,x,z):
            return dict(inGame=True,tick=t,player=dict(name='actor',lifeId=1,hp=70,isDead=False,worldX=x,worldZ=z,level=0),
                        inventory=cfg['inventory'],equipment=cfg['equipment'],questPoints=55,questJournal=journal,
                        skills=[dict(name='Mining',level=50)],prayers=dict(prayerPoints=43),
                        dialog=dict(isOpen=False),modalInterface=-1)
        def frame(t,x=2772,z=3234):
            return dict(tick=t,player=dict(x=x,z=z,plane=0,hp=70),questPoints=55,journal=list(journal.items()),
                        inventory=cfg['inventory'],equipment=cfg['equipment'],modal=-1,dialog=False)
        events = [dict(name='heroes-preflight-result',step='resume',tick=1,journal='in-progress',questPoints=55),
                  dict(name='quest-journal-read',component=7363,status='in-progress',outcome='complete'),
                  dict(name='heroes-accepted',journal='in-progress',tick=2,lifeId=1)]
        def log(label,state,**kw):
            events.append(dict(name=label,tick=state['tick'],lifeId=1,state=state,**kw))
        def dispatch(label,state,**kwargs):
            events.append(dict(name=label,kind='action',outcome='dispatched',before=state,parameters=kwargs))
        def page(stage,state):
            dispatch('clickComponent',state,componentId=7363)
            events.append(dict(name='quest-journal-read',component=7363,status='in-progress',outcome='complete',
                               tail=PAGES[stage]))
            log('heroes-gang-journal',state,stage=stage,page=PAGES[stage])
        initial = live(1,2772,3234)
        log('heroes-gang-route',frame(3),step='black-arm-outbound')
        log('heroes-black-arm-outbound',frame(3),step='black-arm-outbound',stage=7)
        page(7,frame(4))
        log('heroes-gang-ashore',frame(5),direction='outbound',gang='black-arm',route='ashore',cost=0,coins=90,beforeCoins=90)
        dispatch('walkTo',frame(6),x=2807,z=3167)
        dispatch('walkTo',frame(22,2807,3167),x=2810,z=3170)
        log('heroes-grubor-approach',frame(22,2807,3167),x=2810,z=3170,success=True)
        page(7,frame(27,2810,3170))
        log('heroes-gang-travel-ready',frame(28,2810,3170),step='black-arm-outbound',stage=7,page=PAGES[7],
            next='grubor',kind='milestone',route='ashore',cost=0,coins=90)
        outside = live(28,2810,3170)
        verify_outcome(bench.solo.verify(solo,initial,outside,events,0),solo)
        for name, update in [('heroes-gang-ashore',dict(cost=30)),('heroes-gang-travel-ready',dict(coins=60)),
                             ('heroes-grubor-approach',dict(x=2811)),('heroes-grubor-approach',dict(success=False))]:
            bad = deepcopy(events)
            bench.single(bad,name).update(update)
            with self.assertRaises(AssertionError):
                bench.solo.verify(solo,initial,outside,bad,0)
        log('heroes-gang-route',frame(29,2810,3170),step='grubor')
        log('heroes-grubor',frame(29,2810,3170),partner='peer')
        page(7,frame(30,2810,3170))
        dispatch('interactLoc',frame(31,2810,3170),x=2811,z=3170,locId=2626,optionIndex=1)
        events.append(dict(name='clickDialogOption',kind='action',outcome='dispatched',option='Four leaved clover.'))
        page(8,frame(36,2810,3170))
        dispatch('interactLoc',frame(37,2810,3170),x=2811,z=3170,locId=2626,optionIndex=1)
        log('heroes-black-arm-crossed',frame(39,2811,3170),id=2626,entering=True,x=2811,z=3170)
        page(8,frame(40,2811,3170))
        log('heroes-grubor-ready',frame(41,2811,3170),next='papers',kind='milestone',partner='peer',source='journal',
            stage=8,page=PAGES[8],position=dict(x=2811,z=3170,level=0))
        inside = live(41,2811,3170)
        verify_outcome(bench.verify(pair,initial,inside,events,0),pair)
        wrong = deepcopy(events)
        wrong.insert(8,bench.named(wrong,'interactLoc')[0])
        with self.assertRaises(AssertionError):
            bench.verify(pair,initial,inside,wrong,0)
        bench.single(events,'clickDialogOption')['option'] = 'Other'
        with self.assertRaises((AssertionError,ValueError)):
            bench.verify(pair,initial,inside,events,0)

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
            events.append(dict(name='talkToNpc',kind='action',outcome='dispatched',parameters=dict(npcIndex=456),
                               before=frame(tick+2),target=dict(id=792)))
            events.append(dict(name='heroes-black-arm-talk',success=True,index=456,id=792,
                               lifeId=1,tick=tick+2,state=frame(tick+2)))
            if stage == 10:
                held.remove(dict(id=1584,count=1))
            else:
                held.append(dict(id=1586,count=1))
            journal(goal,tick+4)
            events.append(dict(name='heroes-'+step+'-ready',kind='milestone',stage=goal,tick=tick+5,lifeId=1,
                               source='grip' if stage==11 else 'journal',partner='peer',next=successor,
                               page=PAGES[goal],position=dict(x=2774,z=3188,level=0),state=frame(tick+5)))
        return case,initial,dict(initial,tick=15,inventory=held),events

    def test_key_from_grip_requires_observed_dialogue_and_no_bank_substitution(self):
        _,initial,live,events = self.receipt()
        row = next(r for r in self.rows['present-papers--misc-key'] if r['id']=='misc-key-1586-grip')
        proof = bench.verify(row,initial,live,events,0)
        verify_outcome(proof,row)
        self.assertEqual(proof['faults']['I02']['talk']['id'],792)
        self.assertEqual(proof['checks']['required-items'],dict(id=1586,count=1,tick=14))
        for edit in ('target','bank','life','stock'):
            bad = deepcopy(events)
            packet = bench.named(bad,'talkToNpc')[-1]
            talk = bench.named(bad,'heroes-black-arm-talk')[-1]
            if edit == 'target':
                packet['target']['id'] = 790
            elif edit == 'bank':
                bad.insert(bad.index(packet),dict(packet,name='bankWithdraw'))
            elif edit == 'life':
                talk['lifeId'] = 2
            else:
                talk['state']['inventory'].append(dict(id=1586,count=1))
            with self.assertRaises(AssertionError):
                bench.verify(row,initial,live,bad,0)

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
