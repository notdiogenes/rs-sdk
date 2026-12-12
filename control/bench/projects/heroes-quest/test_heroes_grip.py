"""Offline checks for the two-client Grip checkpoint contracts."""
from copy import deepcopy
from pathlib import Path
import json
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import grip_cases as cases
    import heroes_grip as bench
    from ice_death import pack
finally:
    sys.path.pop(0)


def frame(tile, tick):
    return dict(player=dict(zip(('x','z','plane'), tile)), tick=tick)


def action(name, tile, tick, **params):
    return dict(name=name, kind='action', outcome='dispatched', parameters=params, before=frame(tile, tick))


def sync(tile, partner, signal, peer, tick, **values):
    return [dict(name='heroes-partner-verified', signal=signal, peer=peer, partner=partner,
                 local=dict(tick=tick, lifeId=1)),
            dict(name='heroes-sync-'+signal, peer=peer, partner=partner, lifeId=1,
                 state=frame(tile, tick), tick=tick, **values)]


def encounter(fight=False):
    stand, window = cases.CUPBOARD, cases.WINDOW
    arm = sync(stand, 'phoenix', 'cupboard-ready', 'phoenix-ready', 10, ring=0, key=0)
    phoenix = sync(window, 'arm', 'phoenix-ready', 'cupboard-ready', 10, key=1)
    arm += [action('interactLoc', stand, 11, locId=2635, x=2775, z=3196, optionIndex=1),
            dict(action('clickDialogOption', stand, 12), option="He won't notice me having a quick look."),
            dict(name='heroes-grip-lured', cupboard=2635, npcId=792, x=2777, z=3198, index=71,
                 tick=15, lifeId=1, state=frame(stand, 15))]
    if not fight:
        phoenix.append(dict(name='heroes-cupboard-observed', npcId=792, index=71, x=2778, z=3198,
                            stage=4, next='grip', tick=15, lifeId=1, state=frame(window, 15)))
        return arm, phoenix
    phoenix += [dict(action('spellOnNpc', window, 16, npcIndex=71, spellComponent=1152), target=dict(id=792)),
                dict(name='heroes-grip-cast', npc=792, index=71, x=2777, z=3198, success=True, lifeId=1,
                     previous=16, tick=17, before=dict(air=55, mind=55), after=dict(air=54, mind=54),
                     state=frame(window, 17)),
                dict(name='heroes-grip-defeat', index=71, damage=2, itemId=1588, spent=1, lifeId=1,
                     hitTick=18, defeat=19, x=2777, z=3198),
                dict(name='heroes-gang-journal', tick=20, stage=5,
                     page='killed Grip and got the Treasure Room key for them')]
    arm += [action('pickupItem', stand, 19, itemId=1588, x=2777, z=3198),
            dict(name='heroes-keyring-pickup', success=True, itemId=1588, x=2777, z=3198, tick=19),
            dict(name='heroes-keyring-received', itemId=1588, before=0, after=1, lifeId=1, tick=21,
                 scanTick=19, source='drop')]
    arm += sync(stand, 'phoenix', 'keyring-ready', 'grip-defeated', 22, ring=1)
    phoenix += sync(window, 'arm', 'grip-defeated', 'keyring-ready', 22)
    phoenix.append(dict(name='heroes-grip-ready', stage=5, next='receive-candle', key=1,
                        lifeId=1, tick=23, partner='arm'))
    return arm, phoenix


class GripCases(unittest.TestCase):
    def test_clean_primaries_have_distinct_roles_and_no_ring(self):
        suite = cases.build(json.loads((PROJECT / 'suite.json').read_text()))
        self.assertEqual(cases.build(deepcopy(suite)), suite)
        for key in cases.COHORTS:
            rows = plan(suite, key, 193)
            clean, = [row for row in rows if row['id'] == 'clean']
            first, other = bench.configs(clean)
            self.assertEqual(bench.seed(clean), first)
            arm, phoenix = (first, other) if key == 'cupboard' else (other, first)
            self.assertEqual((arm['varps'][188], phoenix['varps'][188]), (11,4))
            self.assertEqual((arm['varps'][145], phoenix['varps'][146]), (4,10))
            self.assertEqual([pack(c)[1586] for c in (arm, phoenix)], [0,1])
            self.assertEqual((pack(phoenix)[556], pack(phoenix)[558]), (55,55))
            self.assertEqual(list(phoenix['position'].values()), [2793,3188,0] if '--' in key else cases.WINDOW)
            self.assertTrue(all(not pack(c)[1588] and not c['bank'] for c in (arm, phoenix)))
            for row in rows:
                if row['scenarios']:
                    with self.assertRaises(ValueError):
                        bench.seed(row)
            clean['fixture']['peerStep'] = 'chest'
            with self.assertRaises(ValueError):
                bench.seed(clean)

    def test_cupboard_requires_choice_and_matching_sighting_without_casting(self):
        arm, phoenix = encounter()
        proof = bench.verify_lure(arm, phoenix, 'arm', 'phoenix')
        self.assertEqual(proof['lure']['index'], proof['observation']['index'])
        for events, index, key, value in ((arm, 0, 'partner', 'other'), (arm, 2, 'outcome', 'failed'),
                                           (arm, 3, 'option', "Ok, I'll leave it."),
                                           (phoenix, -1, 'index', 72), (phoenix, -1, 'x', 2782)):
            old = events[index][key]
            events[index][key] = value
            with self.assertRaises((ValueError, AssertionError)):
                bench.verify_lure(arm, phoenix, 'arm', 'phoenix')
            events[index][key] = old
        phoenix.append(action('spellOnNpc', cases.WINDOW, 16))
        with self.assertRaises(AssertionError):
            bench.verify_lure(arm, phoenix, 'arm', 'phoenix')

    def test_grip_requires_one_target_real_cast_credit_and_pickup_on_the_same_tile(self):
        arm, phoenix = encounter(True)
        proof = bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
        self.assertEqual(proof['defeat']['spent'], 1)
        for field, value, event in [('spellComponent', 1153, phoenix[2]['parameters']),
                                    ('mind', 55, phoenix[3]['after']), ('damage', 0, phoenix[4]),
                                    ('stage', 4, phoenix[5]), ('x', 2778, arm[5]['parameters']),
                                    ('tick', 5, arm[6]), ('after', 0, arm[7]), ('lifeId', 2, arm[7])]:
            old = event[field]
            event[field] = value
            with self.assertRaises(AssertionError):
                bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
            event[field] = old


if __name__ == '__main__':
    unittest.main()


class GripRecovery(unittest.TestCase):
    def test_repeat_lure_requires_fresh_dialogue_and_same_grip(self):
        arm, phoenix = encounter(True)
        again = deepcopy(arm[2:5])
        again[0]['before']['tick'] = 16
        again[0]['parameters']['locId'] = again[2]['cupboard'] = 2636
        again[1]['before']['tick'] = 17
        again[2]['tick'] = again[2]['state']['tick'] = 18
        arm[5:5] = again
        self.assertEqual(bench.verify_fight(arm, phoenix, 'arm', 'phoenix')['lure']['tick'], 15)
        again[2]['index'] = 72
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
        again[2]['index'] = 71
        del arm[6]
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')

    def test_projectile_can_land_on_the_chase_path_but_not_outside_it(self):
        arm, phoenix = encounter(True)
        for effect in (phoenix[4], arm[5]['parameters'], arm[6], arm[7]):
            effect.update(x=2774, z=3197)
        self.assertEqual(bench.verify_fight(arm, phoenix, 'arm', 'phoenix')['defeat']['x'], 2774)
        phoenix[3].update(x=2774, z=3197)
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
        phoenix[3].update(x=2777, z=3198)
        for effect in (phoenix[4], arm[5]['parameters'], arm[6], arm[7]):
            effect.update(x=2774, z=3196)
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
