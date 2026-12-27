"""Exercise the action-order assertions without starting the game."""
from pathlib import Path
import runpy
import unittest

verify = runpy.run_path(str(Path(__file__).with_name('adapter.py')))['verify_training']


def state(level, xp):
    return dict(player=dict(lifeId=1), skills=[dict(name='Fishing', baseLevel=level, experience=xp),
                                              dict(name='Cooking', baseLevel=15, experience=2000)])


class TrainingProof(unittest.TestCase):
    def setUp(self):
        task = 'training'
        sample = dict(name='plateau-before-trout', life=1, alive=True, fishing=20, cooking=15, cooked=9)
        self.rows = [
            dict(name='production-prerequisite', requirements=[dict(type='level', skill='Fishing', level=20)],
                 work=dict(task=task)),
            dict(name='training-level', skill='Fishing', level=20, observed=20, task=task),
            dict(name='production-prerequisite-confirmed', task=task),
            dict(**sample, tick=100, action='fish', target=dict(id=315, option='Lure'), raw=0, rods=1, feathers=3),
            dict(name='interactNpc', target=dict(id=315), outcome='dispatched', before=dict(tick=100)),
            dict(**sample, tick=150, action='cook', target=dict(id=2732, x=2893, z=3532, item=335), raw=1),
            dict(name='useItemOnLoc', item=dict(id=335), outcome='dispatched', before=dict(tick=150)),
        ]

    def check(self):
        return verify(self.rows, 'Fishing', state(19, 1100), state(20, 1200))

    def test_lure_and_cook(self):
        self.assertEqual(self.check()['tick'], 100)

    def test_level_is_required_before_first_lure(self):
        self.rows[3]['fishing'] = 19
        with self.assertRaisesRegex(ValueError, 'Invalid trout lure'):
            self.check()

    def test_level_seen_after_action_is_too_late(self):
        self.rows.append(self.rows.pop(2))
        with self.assertRaisesRegex(ValueError, 'preceded'):
            self.check()

    def test_missing_cooking_action(self):
        self.rows.pop()
        with self.assertRaisesRegex(ValueError, 'missing its level sample'):
            self.check()

    def test_stocked_skips_training(self):
        self.assertTrue(verify([], None, state(19, 1100), state(19, 1100))['skipped'])
