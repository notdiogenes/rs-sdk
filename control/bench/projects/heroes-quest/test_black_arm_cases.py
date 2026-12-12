"""Offline Black Arm coverage of case generation and receipt verification."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import black_arm_solo as verifier
    import heroes_partner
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
            if f.get('itemId') == 995:
                banked = f['source'] == 'bank'
                self.assertEqual((pack(cfg)[995],items(cfg['bank'])[995]),(0,1432) if banked else (1432,0))
                self.assertEqual(f['price'],row['supplyTarget']['count'])
            else:
                self.assertGreaterEqual(pack(cfg)[995],60)
            if f.get('source') == 'held':
                self.assertEqual(len(f['lookalikes']),2)
                self.assertTrue(all(pack(cfg)[i] == 1 and i not in arm.ARMOUR for i in f['lookalikes']))
            for item,slot in arm.ARMOUR.items():
                source = 'held' if row['id'] == 'clean' else 'worn' if f['itemId'] != item else f['source']
                if f.get('purchase') == item:
                    source = 'valaine'
                self.assertEqual(items(cfg['inventory'])[item],int(source == 'held'))
                self.assertEqual(items(cfg['bank'])[item],int(source == 'bank'))
                self.assertEqual([(e['slot'],e['id']) for e in cfg['equipment'] if e['id'] == item],
                                 [(slot,item)] if source == 'worn' else [])

    def test_disguise_coins_require_the_stock_price_payment_and_exit(self):
        def packet(name,**params):
            return dict(name=name,kind='action',outcome='dispatched',parameters=params)

        def wallet(amount):
            return [dict(id=995,count=amount)]

        live = dict(player=dict(worldX=3191,worldZ=3364,level=0),
                    inventory=wallet(60),equipment=[dict(id=1165,slot=0)])
        end = dict(lifeId=1,tick=45,coins=60,pieces=[dict(id=1165,source='valaine',slot=0)])
        trade = dict(packet('interactNpc',optionIndex=3),target=dict(id=536))
        stock = dict(name='supply-shop-stock',source='valaine',itemId=1165,requested=1,rowPresent=True,
                     stock=1,price=1372,coins=1432)
        purchase = dict(name='supply-shop-purchase',source='valaine',itemId=1165,requested=1,before=0,
                        acquired=1,quantity=1,coinsSpent=1372)
        stairs = packet('interactLoc',locId=1723,x=3188,z=3355,optionIndex=1)
        landed = dict(name='heroes-disguise-exit',lifeId=1,before=dict(inventory=wallet(60),player=dict(plane=1)),
                      state=dict(inventory=wallet(60),player=dict(x=3191,z=3364,plane=0)))
        sale = [trade,stock,packet('shopBuy',slot=1,amount=1),purchase,stairs,landed]
        need = dict(name='heroes-disguise-shortfall',lifeId=1,shop='valaine',itemId=1165,stock=1,coins=0,fares=60,price=1372)
        withdrawal = packet('bankWithdraw',slot=0,amount=1432)
        balance = dict(name='requirement-source-outcome',source='bank',itemId=995,outcome='complete',before=0,
                       requested=1432,acquired=1432,after=1432,remaining=0)
        for source in ('inventory','bank'):
            row, = [r for r in self.rows['disguise'] if r['id'] == 'i995-'+source]
            initial = dict(name='heroes-disguise',state=dict(inventory=wallet(1432)))
            events = ([need,withdrawal,balance] if source == 'bank' else [initial])+sale
            proof = verifier.source_proof(row,events,end,live)
            self.assertEqual((proof['source'],proof['count'],proof['retained']),(source,1372,60))
            for marker,delta in ((stock,dict(stock=0)),(trade,dict(target=dict(id=549))),
                                 (purchase,dict(coinsSpent=1371)),(stairs,dict(outcome='failed')),
                                 (landed,dict(lifeId=2)),(balance,dict(acquired=1372)) if source == 'bank'
                                 else (initial,dict(state=dict(inventory=wallet(1431))))):
                with patch.dict(marker,delta), self.assertRaises(AssertionError):
                    verifier.source_proof(row,events,end,live)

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

    def test_expired_keyring_needs_two_verified_fights_and_only_the_second_pickup(self):
        row, = [r for r in self.rows['keyring'] if r['id'] == 'keyring-1588-retry']
        cfg = arm.seed(row)
        with patch.object(heroes_partner,'create_game') as create:
            verifier.create_game(row)
        peer = create.call_args.kwargs['peer_config']
        self.assertEqual((pack(cfg)[1588],pack(peer)[1588],pack(peer)[556],pack(peer)[558]),(0,0,110,110))
        self.assertEqual([k for k,v in self.suite['dependencyScopes']['stages'].items()
                          if 'keyring-expiry.ts' in v],['keyring'])
        self.assertIn('keyring-expiry.ts',self.suite['adapterFiles'])
        initial = dict(player=dict(name='arm',lifeId=1),inventory=cfg['inventory'])
        before = dict(player=dict(name='phoenix',lifeId=2,worldX=2780,worldZ=3198,level=0),
                      inventory=peer['inventory'],equipment=[])
        live = deepcopy(before)
        for stack in live['inventory']:
            if stack['id'] in (556,558):
                stack['count'] -= 2
        game = SimpleNamespace(case=row, account='arm',peer=SimpleNamespace(account='phoenix',directory=PROJECT),
                               peer_config=peer,peer_initial=before,peer_live=live,peer_calls=1,peer_exit=0)

        def packet(name,**params):
            return dict(name=name,kind='action',outcome='dispatched',parameters=params)

        def signal(a,b,partner='phoenix'):
            return dict(name='heroes-partner-verified',signal=a,peer=b,partner=partner)

        def fight(tick,index,air,x):
            return [packet('spellOnNpc',npcIndex=index),
                    dict(name='heroes-grip-cast',npc=792,index=index,lifeId=2,before=dict(air=air,mind=air),
                         after=dict(air=air-1,mind=air-1)),
                    dict(name='heroes-grip-defeat',index=index,damage=1,itemId=1588,spent=1,lifeId=2,hitTick=tick-1,
                         defeat=tick,x=x,z=3198),packet('clickComponent',componentId=7363),
                    dict(name='heroes-gang-journal',stage=5,tick=tick+2,page='killed Grip and got the Treasure Room key for them')]

        def lure(index):
            return [signal('cupboard-ready','phoenix-ready'),packet('interactLoc',locId=2636,x=2775,z=3196,optionIndex=1),
                    dict(name='heroes-grip-lured',index=index,npcId=792,cupboard=2636)]

        def frame(tick):
            return dict(tick=tick,lifeId=1,state=dict(tick=tick,inventory=initial['inventory']))

        expiry = dict(name='heroes-keyring-expiry',dispatched=False,itemId=1588,x=2777,z=3198,before=frame(11),
                      lastSeen=209,absent=210,respawn=dict(id=792,index=6),**frame(211))
        miss = dict(name='heroes-keyring-pickup',x=2777,z=3198,itemId=1588,source='drop',success=False,**frame(11))
        packet2 = packet('pickupItem',x=2776,z=3198,itemId=1588)
        arm_events = [*lure(5),expiry,miss,signal('retry-lure','grip-defeated'),*lure(6),packet2,
                      dict(name='heroes-keyring-pickup',x=2776,z=3198,source='retry',success=True),
                      dict(name='heroes-keyring-received',before=0,after=1,itemId=1588,source='retry',scanTick=231,tick=233),
                      signal('keyring-ready','grip-defeated')]
        replies = [signal(e['peer'],e['signal'],'arm') for e in arm_events if e['name'] == 'heroes-partner-verified']
        events = [dict(name='heroes-gang-journal',stage=4),replies[0],*fight(10,5,110,2777),replies[1],
                  replies[2],*fight(230,6,109,2776),replies[3],
                  dict(name='heroes-grip-ready',partner='arm',stage=5,next='receive-candle',lifeId=2,key=1,
                       candles=0,armband=0,air=108,mind=108,tick=235)]
        with patch.object(verifier,'start'), patch.object(verifier,'account'), patch('ice_dialog.verify_journal'), \
                patch('local_game.digest'), patch.object(verifier.ice,'records',return_value=events):
            proof = verifier.verify_grip(game,initial,arm_events)
            self.assertEqual((proof['retry']['defeat']['index'],proof['defeat']['index']),(5,6))
            for changed,delta in ((expiry,dict(dispatched=True)),(expiry,dict(absent=209)),(miss,dict(success=True)),
                                  (replies[1],dict(peer='keyring-ready')),(events[4],dict(spent=2)),
                                  (packet2,dict(parameters=dict(x=2777,z=3198,itemId=1588)))):
                with patch.dict(changed,delta), self.assertRaises((AssertionError,ValueError)):
                    verifier.verify_grip(game,initial,arm_events)
            with self.assertRaises(AssertionError):
                verifier.verify_grip(game,initial,[packet2,*arm_events])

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

    def test_grubor_requires_the_courtyard_side_and_password_before_entry(self):
        self.assertEqual(arm.fixture('grubor')['start'],[2810,3170,0])
        self.assertEqual(arm.fixture('papers')['start'],[2811,3170,0])
        outside = dict(x=2810,z=3170,plane=0)
        inside = dict(x=2811,z=3170,plane=0)

        def door(tick,player=outside,dialog=False):
            return dict(name='interactLoc',kind='action',outcome='dispatched',
                        parameters=dict(locId=2626,x=2811,z=3170,optionIndex=1),
                        before=dict(tick=tick,player=player,dialog=dialog))

        unlock = dict(name='clickDialogOption',kind='action',outcome='dispatched',
                      option='Four leaved clover.',parameters={})
        crossing = dict(name='heroes-black-arm-crossed',id=2626,entering=True,tick=9,
                        x=2811,z=3170,state=dict(player=inside))
        live = dict(player=dict(worldX=2811,worldZ=3170,level=0),inventory=[],equipment=[])
        end = dict(position=dict(x=2811,z=3170,level=0),source='journal',state=live,
                   papers=0,miscKey=0,ring=0,candles=0,armband=0,coins=0)

        def verify(stage,*events):
            verifier.solo_effect('grubor',dict(stage=stage),[*events,crossing],live,live,end)

        verify(7,door(1),unlock,door(8))
        verify(8,door(8))
        for bad in ([door(1,inside),unlock,door(8)],[door(1),unlock,door(8,dialog=True)],
                    [unlock,door(1),door(8)],[door(1),unlock,door(9)]):
            with self.assertRaises(AssertionError):
                verify(7,*bad)
        with self.assertRaises(AssertionError):
            verify(8,door(1),unlock,door(8))
        exit_proof = dict(crossing,entering=False,x=2810,state=dict(player=outside))
        verifier.crossed([door(8,inside),exit_proof],2626,2810,3170,False)
        with self.assertRaises(AssertionError):
            verifier.crossed([door(8),exit_proof],2626,2810,3170,False)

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
