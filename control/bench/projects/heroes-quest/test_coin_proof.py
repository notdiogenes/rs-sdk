import unittest
from coin_proof import return_balance, rogue_dispatch


class ReturnTests(unittest.TestCase):
    def setUp(self):
        self.gate = dict(gate=2882, east=True, accepted=True, start=70, tick=82,
                         fromX=3267, toX=3268, before=11, after=1)

    def test_exact_toll_paid_or_free(self):
        self.assertEqual(return_balance(11, 21, 149, 1, [self.gate]), [self.gate])
        free = dict(self.gate, accepted=False, after=11)
        self.assertEqual(return_balance(11, 21, 149, 11, [free]), [free])
        self.assertEqual(return_balance(11, 21, 149, 11, []), [])
        self.assertEqual(return_balance(11, 110, 149, 11, [self.gate]), [])

    def test_unexplained_debit(self):
        for changes in (dict(after=0),dict(before=12),dict(east=False),dict(toX=3267),
                        dict(accepted=False),dict(gate=1),dict(start=19),dict(tick=153)):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                return_balance(11, 21, 149, 1, [dict(self.gate, **changes)])
        for gates in ([], [self.gate,self.gate]):
            with self.assertRaises(ValueError):
                return_balance(11, 21, 149, 1, gates)


class RogueDispatchTests(unittest.TestCase):
    def setUp(self):
        self.entry = dict(tick=13,lifeId=1,xp=998458)
        self.exit = dict(tick=23,lifeId=1,xp=999370)
        self.gain = dict(source='rogue',before=0,after=29,state=dict(tick=14),resultState=dict(tick=23))
        self.paid = dict(source='rogue',goal='coins',itemId=995,target=12,npc=187,index=4606,
                         before=0,after=29,remaining=0,state=dict(tick=23),
                         attempt=dict(self.entry,tick=14),observed=dict(self.exit),
                         result=dict(success=False,reason='rejected'))
        self.click = dict(kind='action',outcome='dispatched',before=dict(tick=14),target=dict(id=187),
                          parameters=dict(npcIndex=4606,optionIndex=3),option='Pickpocket')
        self.ack = dict(tick=15,observedAtTick=15,npcId=187,npcIndex=4606,optionIndex=3,
                        targetVisible=True,optionVisible=True)
        self.events = {'interactNpc':[self.click], 'pickpocket-attempt-acknowledged':[self.ack]}

    def check(self):
        def require(ok, message):
            if not ok:
                raise ValueError(message)
        def rows(name, **fields):
            return [e for e in self.events[name] if all(e.get(k)==v for k,v in fields.items())]
        return rogue_dispatch(self.paid,self.entry,self.exit,self.gain,rows,require)

    def test_confirmed_and_delayed_rewards_preserve_raw_result(self):
        self.assertIs(self.check(),self.click)
        self.assertEqual(self.paid['result'],dict(success=False,reason='rejected'))
        self.paid['result'] = dict(success=True,xpGained=912)
        self.events['pickpocket-attempt-acknowledged'] = []
        self.assertIs(self.check(),self.click)

    def test_genuine_failed_attempt_before_paid_attempt_is_separate(self):
        self.events['interactNpc'].insert(0,dict(self.click,before=dict(tick=14)))
        self.events['pickpocket-attempt-acknowledged'].insert(0,dict(self.ack))
        self.paid['attempt']['tick'] = self.click['before']['tick'] = 20
        self.ack['tick'] = self.ack['observedAtTick'] = 21
        self.assertIs(self.check(),self.click)

    def test_missing_or_duplicate_dispatch_or_ack(self):
        for name,events in self.events.items():
            for count in (0,2):
                self.events[name] = events * count
                with self.subTest(name=name,count=count), self.assertRaises(ValueError):
                    self.check()
            self.events[name] = events

    def test_inconsistent_observations_or_dispatch(self):
        for row, changes in (
                (self.paid,dict(attempt=None,observed=None,npc=9,index=123,source='guard',target=1,
                                itemId=1265,before=1,after=26,remaining=1)),
                (self.paid['attempt'],dict(lifeId=2,xp=998459,tick=13)),
                (self.paid['observed'],dict(lifeId=2,xp=999369,tick=24)),
                (self.click,dict(option='Trade',target=dict(id=9),before=dict(tick=16))),
                (self.click['parameters'],dict(npcIndex=4603,optionIndex=1)),
                (self.ack,dict(tick=13,observedAtTick=23,npcIndex=4603,npcId=9,optionIndex=2,
                               targetVisible=False,optionVisible=False)),
                (self.gain,dict(after=30,source='citizens',resultState=dict(tick=22)))):
            for key,value in changes.items():
                old,row[key] = row[key],value
                with self.subTest(key=key,value=value), self.assertRaises(ValueError):
                    self.check()
                row[key] = old

    def test_no_xp_or_contradictory_result(self):
        for result in (dict(success=True,xpGained=1),dict(success=False,reason='stunned'),
                       dict(success=False,reason='rejected',xpGained=912),{}):
            self.paid['result'] = result
            with self.subTest(result=result), self.assertRaises(ValueError):
                self.check()
        self.paid['result'] = dict(success=False,reason='rejected')
        self.exit['xp'] = self.paid['observed']['xp'] = self.entry['xp']
        with self.assertRaises(ValueError):
            self.check()
