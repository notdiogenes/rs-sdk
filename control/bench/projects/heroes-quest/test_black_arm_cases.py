"""Offline Black Arm coverage of case generation and receipt verification."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import black_arm_solo as verifier
finally:
    sys.path.pop(0)

import black_arm_cases as arm
from gang_cases import make_gang_seed
from ice_death import items, pack


class BlackArmCases(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = arm.wire_black_arm_cases(json.loads((PROJECT / 'suite.json').read_text()))
        cls.rows = {key:plan(cls.suite, key, 193) for key in arm.COHORTS}

    def test_deterministic_inputs_and_pending_sources(self):
        self.assertEqual(arm.wire_black_arm_cases(deepcopy(self.suite)), self.suite)
        for key, rows in self.rows.items():
            self.assertEqual([row['id'] for row in rows if not row['scenarios']], ['clean'])
            self.assertEqual(rows, plan(self.suite, key, 193))
            for row in rows:
                if row['fixture'].get('group') not in ('black-arm','grip-pair'):
                    with self.assertRaisesRegex(ValueError, 'Pending'):
                        arm.seed(row)
                    continue
                cfg = arm.seed(row)
                self.assertEqual(row['values']['gang'], 'black-arm')
                self.assertEqual(cfg['varps'][145],4)
                self.assertNotIn(146,cfg['varps'])
                self.assertNotIn(101,cfg['varps'])
                self.assertEqual(cfg['varps'][188], row['fixture']['stage'])
                self.assertEqual(list(cfg['position'].values()),row['fixture']['start'])
                self.assertEqual(pack(cfg)[1583],1)
                self.assertEqual(pack(cfg)[2149],1)
                self.assertLessEqual(len(cfg['inventory']),28)
                self.assertEqual(cfg,arm.seed(row))

    def test_disguise_sources_and_retained_fares(self):
        for row in self.rows['disguise']:
            f = row['fixture']
            if f.get('group') != 'black-arm':
                continue
            cfg = arm.seed(row)
            self.assertGreaterEqual(pack(cfg)[995],60)
            for item,slot in arm.ARMOUR.items():
                source = 'held' if row['id'] == 'clean' else 'worn' if f['itemId'] != item else f['source']
                self.assertEqual(items(cfg['inventory'])[item],int(source == 'held'))
                self.assertEqual(items(cfg['bank'])[item],int(source == 'bank'))
                self.assertEqual([(e['slot'],e['id']) for e in cfg['equipment'] if e['id'] == item],
                                 [(slot,item)] if source == 'worn' else [])

    def test_banked_papers_do_not_seed_extra_quest_points_or_copies(self):
        row, = [row for row in self.rows['papers'] if row['id'] == 'papers-1584-bank']
        cfg = arm.seed(row)
        self.assertEqual(cfg['varps'][188],9)
        self.assertNotIn(17,cfg['varps'])
        self.assertEqual(cfg['varps'][116],15)
        self.assertEqual(items(cfg['bank'])[1584],1)
        self.assertEqual(pack(cfg)[1584],0)
        row['supplyTarget']['id'] = 1588
        try:
            with self.assertRaises(AssertionError):
                arm.seed(row)
        finally:
            row['supplyTarget']['id'] = 1584

    def test_grip_starts_with_two_gangs_and_no_keyring(self):
        for key in (arm.GRIP,'keyring'):
            row, = [r for r in self.rows[key] if r['id'] == 'clean']
            black, phoenix = arm.seed(row), make_gang_seed(row,'phoenix')
            self.assertEqual((black['varps'][188],phoenix['varps'][188]),(11,4))
            self.assertEqual((black['varps'][145],phoenix['varps'][146]),(4,10))
            self.assertEqual([pack(s)[1586] for s in (black,phoenix)],[0,1])
            self.assertEqual([pack(s)[1588]+items(s['bank'])[1588] for s in (black,phoenix)],[0,0])
            self.assertEqual(list(phoenix['position'].values()),[2780,3198,0])
            self.assertEqual((pack(phoenix)[556],pack(phoenix)[558]),(55,55))

    def test_reissue_requires_two_grip_requests_separated_by_a_verified_key_loss(self):
        row, = [r for r in self.rows['misc-key'] if r['id'] == 'misc-key-1586-reissue']
        cfg = arm.seed(row)
        self.assertEqual((cfg['varps'][188],pack(cfg)[1586],items(cfg['bank'])[1586]),(11,0,0))
        self.assertEqual([s for s,files in self.suite['dependencyScopes']['stages'].items()
                          if 'misc-key-loss.ts' in files],['misc-key'])
        self.assertIn('misc-key-loss.ts',self.suite['adapterFiles'])
        base = cfg['inventory']
        full = base + [dict(id=1586,count=1)]

        def frame(name,tick,bag=base,**extra):
            state = dict(tick=tick,inventory=bag,player=dict(x=2774,z=3192))
            return dict(name=name,tick=tick,lifeId=1,state=state,**extra)

        def packet(name,option=None,**params):
            return dict(name=name,kind='action',parameters=params,option=option,outcome='dispatched')

        def request(tick):
            return [packet('talkToNpc',npcIndex=9),
                    frame('heroes-black-arm-talk',tick,id=792,index=9,success=True),
                    packet('clickDialogOption','So what do my duties involve?'),
                    packet('clickDialogOption','Click here to continue'),
                    packet('clickDialogOption','Anything I can do now?')]

        issued = frame('issued',8,full)
        drop = frame('heroes-misc-key-drop',9,before=issued['state'],drop=dict(x=2774,z=3192,id=1586,count=1))
        loss = frame('heroes-misc-key-lost',11,before=issued,itemId=1586,source='grip')
        journal = 'heroes-gang-journal'
        end = frame('heroes-misc-key-ready',19,full,source='reissue')
        before = [frame('heroes-misc-key',1),frame(journal,2,stage=11),*request(3)]
        middle = [drop,frame(journal,10,stage=11),loss]
        after = [*request(12),frame(journal,18,full,stage=11),end]
        live = dict(inventory=full)
        proof = verifier.source_proof(row,before+middle+after,end,live)
        self.assertEqual([r['tick'] for r in proof['requests']],[3,12])
        for bad in ([dict(drop,lifeId=2),*middle[1:],*after],
                    [dict(drop,drop=dict(drop['drop'],x=2775)),*middle[1:],*after],
                    [drop,frame(journal,10,full,stage=11),loss,*after],
                    [drop,loss,middle[1],*after],
                    [*middle,packet('pickupItem',itemId=1586),*after],
                    [*middle,after[0],dict(after[1],success=False),*after[2:]],
                    [*middle,*after[:2],*after[3:]],
                    [*middle,dict(after[0],outcome='failed'),*after[1:]]):
            with self.assertRaises((AssertionError,ValueError)):
                verifier.source_proof(row,before+bad,end,live)

    def test_banked_chest_pair_requires_both_candles_and_a_matching_withdrawal(self):
        row, = [r for r in self.rows['chest'] if r['id'] == 'chest-1577-bank']
        cfg = arm.seed(row)
        self.assertEqual([cfg['varps'][188],cfg['varps'][116]],[12,15])
        self.assertNotIn(17,cfg['varps'])
        self.assertEqual(list(cfg['position'].values()),arm.SHILO)
        self.assertEqual(cfg['bank'],[dict(id=1577,count=2)])
        self.assertEqual([pack(cfg)[1577],pack(cfg)[1588]],[0,1])
        packet = dict(name='bankWithdraw',kind='action',outcome='dispatched',
                      parameters=dict(slot=0,amount=2),before=dict(tick=4))
        live = dict(inventory=[dict(id=1577,count=1)]*2)
        gain = dict(name='heroes-trade-spare',itemId=1577,before=2,after=0,take=2,state=dict(live,tick=6))
        end = dict(tick=10,source='bank')
        proof = verifier.source_proof(row,[packet,gain],end,live)
        self.assertEqual((proof['count'],proof['source'],proof['tick']),(2,'bank',6))
        for bad in ([gain],[gain,packet],[packet,dict(gain,after=1)],[packet,dict(gain,take=1)],
                    [dict(packet,parameters=dict(slot=1,amount=2)),gain],[dict(packet,outcome='failed'),gain]):
            with self.assertRaises(AssertionError):
                verifier.source_proof(row,bad,end,live)
        with self.assertRaises(AssertionError):
            verifier.source_proof(row,[packet,gain],end,dict(inventory=live['inventory'][:1]))

    def test_treasure_requires_packet_item_and_actual_landing(self):
        action = dict(name='useItemOnLoc',kind='action',outcome='dispatched',item=dict(id=1588),
                      parameters=dict(x=2764,z=3197,locId=2621))
        effect = dict(name='heroes-black-arm-crossed',id=2621,entering=True,x=2764,z=3197,
                      state=dict(player=dict(x=2764,z=3197,plane=0)))
        verifier.crossed([action,effect],2621,2764,3197)
        for faulty in (dict(action,outcome='failed'),dict(action,item=dict(id=1586))):
            with self.assertRaises(AssertionError):
                verifier.crossed([faulty,effect],2621,2764,3197)
        effect['state']['player']['x'] = 2763
        with self.assertRaises(AssertionError):
            verifier.crossed([action,effect],2621,2764,3197)

    def test_source_claim_requires_banked_balance_and_packet(self):
        case = dict(fixture=dict(itemId=1584,source='bank'), steps=['papers'],
                    supplyTarget=dict(id=1584,source='bank',count=1))
        event = dict(name='heroes-eel-withdraw',id=1584,confirmed=True,acquired=1,bankBefore=2,bankAfter=1)
        packet = dict(name='bankWithdraw',kind='action',outcome='dispatched',parameters={})
        receipt = dict(tick=15,source='bank')
        live = dict(inventory=[dict(id=1584,count=1)])
        proof = verifier.source_proof(case,[packet,event],receipt,live)
        self.assertEqual(proof,dict(case['supplyTarget'],tick=15))
        for rejected in ([event],[packet,dict(event,bankAfter=2)]):
            with self.assertRaises(AssertionError):
                verifier.source_proof(case,rejected,receipt,live)


if __name__ == '__main__':
    unittest.main()
