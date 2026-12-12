"""A guild failure must not turn into an unrelated food search."""
import json
from pathlib import Path
import unittest

from meal_cases import ORDER, meal_cases, meal_options
from meal_chef import verify_chef


class GuildSourceTests(unittest.TestCase):
    def test_isolate_guild_without_weakening_observed_exclusions(self):
        cases = meal_cases(json.loads(Path(__file__).with_name('suite.json').read_text()))
        seen = set()
        for case in cases:
            d = case['fixture']
            initial = list(d['unavailableMeals'])
            denied = meal_options(case)['unavailableMeals']
            self.assertEqual(d['unavailableMeals'], initial)
            if not d.get('chefSource'):
                self.assertEqual(denied, initial)
                continue
            seen.add(d['chefSource'])
            self.assertTrue(set(initial) <= set(denied))
            self.assertEqual(set(ORDER) - set(denied), {'cake-mix'})
            self.assertTrue({'tin-arhein', 'tin-frenita', 'cake-bank'} <= set(denied))
        self.assertEqual(seen, {'held', 'chef-bank', 'chef-varrock', 'drop-goblin-1949',
                                'drop-imp-1949', 'drop-pirate-1949'})


class GuildProofTests(unittest.TestCase):
    """Held hat route. Check both the action and the resulting observation."""
    def setUp(self):
        def frame(tick, x, z, plane=0):
            return dict(tick=tick, player=dict(x=x,z=z,plane=plane))

        def click(before, locId, x, z):
            return dict(name='interactLoc',kind='action',outcome='dispatched',before=before,
                        parameters=dict(locId=locId,x=x,z=z,optionIndex=1))

        self.equip = dict(name='heroes-meal-inventory',tick=16,inventory=[],
                          equipment=[dict(id=1949,slot=0,count=1)])
        self.tin = dict(name='heroes-meal-inventory',tick=29,inventory=[dict(id=1887,count=1)],
                        equipment=[dict(id=1949,slot=0,count=1)])
        self.up = dict(name='food-chef-stairs',up=True,id=1738,
                       before=frame(21,3143,3448),after=frame(22,3143,3448,1))
        self.down = dict(name='food-chef-stairs',up=False,id=1740,
                         before=frame(33,3143,3448,1),after=frame(34,3143,3448))
        self.events = [
            dict(name='useInventoryItem',kind='action',outcome='dispatched',item=dict(id=1949),
                 parameters=dict(optionIndex=2),before=dict(tick=14)),
            self.equip,
            dict(name='food-chef-hat',source='held',itemId=1949,slot=0,before=1,after=0,
                 start=dict(tick=14),state=dict(tick=16)),
            click(frame(16,3143,3443),2712,3143,3444),
            dict(name='food-chef-door',entering=True,hat=1949,cooking=99,
                 before=frame(16,3143,3443),after=frame(18,3143,3444)),
            click(frame(21,3143,3448),1738,3144,3447), self.up,
            dict(name='pickupItem',kind='action',outcome='dispatched',before=frame(26,3141,3451,1),
                 parameters=dict(itemId=1887,x=3141,z=3452)), self.tin,
            click(frame(33,3143,3448,1),1740,3144,3448), self.down,
            click(frame(37,3143,3444),2712,3143,3444),
            dict(name='food-chef-door',entering=False,hat=1949,cooking=99,
                 before=frame(37,3143,3444),after=frame(39,3143,3443)),
        ]

    def verify(self):
        def rows(name, **fields):
            return [e for e in self.events if e['name']==name and all(e.get(k)==v for k,v in fields.items())]

        def one(name, **fields):
            e, = rows(name, **fields)
            return e

        def require(ok, reason):
            if not ok:
                raise ValueError(reason)

        proof = dict(tick=14,guild=dict(source='tin-guild',level=1,state=dict(tick=30)),
                     nested=dict(itemId=1887,before=0,after=1,resultState=dict(tick=39)),
                     mix=dict(state=dict(tick=39)),cooked=dict(state=dict(tick=739)))
        verify_chef(dict(source='held',chefSource='held'),
                    dict(equipment=[],skills=[dict(name='Cooking',level=99)]),
                    dict(equipment=[dict(id=1949,slot=0,count=1)],inventory=[]),
                    14, rows, one, require, None, proof, {})
        return proof

    def test_stairs_and_tin(self):
        result = self.verify()
        self.assertEqual(result['stairs'],[self.up,self.down])
        self.assertEqual(result['tinObserved'],self.tin)

    def test_missing_or_wrong_slot(self):
        del self.equip['equipment'][0]['slot']
        with self.assertRaisesRegex(ValueError, 'worn-slot'):
            self.verify()
        self.equip['equipment'][0]['slot']=3
        with self.assertRaisesRegex(ValueError, 'worn-slot'):
            self.verify()

    def test_missing_or_repeated_stairs(self):
        self.events.remove(self.down)
        with self.assertRaisesRegex(ValueError, 'repeated guild stairs'):
            self.verify()
        self.events.extend([self.down,self.down])
        with self.assertRaisesRegex(ValueError, 'repeated guild stairs'):
            self.verify()

    def test_wrong_plane(self):
        self.up['after']['player']['plane']=0
        with self.assertRaisesRegex(ValueError, 'landing'):
            self.verify()

    def test_no_tin_observed_before_descent(self):
        self.tin['tick']=35
        with self.assertRaisesRegex(ValueError, 'hat and tin'):
            self.verify()
