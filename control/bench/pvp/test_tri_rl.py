"""Local training checks. Only the trainer needs NumPy."""
import importlib.util
import json
from pathlib import Path
import unittest

if importlib.util.find_spec('numpy'):
    import tri_rl as rl


@unittest.skipUnless(importlib.util.find_spec('numpy'), 'training dependency numpy')
class LearningTests(unittest.TestCase):
    def test_forecast_horizons(self):
        # Observe melee at t=0, ranged weapon at +1, magic protection at +2.
        p = rl.forecast([[0, 3, 81]] * 8)
        self.assertAlmostEqual(p[0, 3], 8/12)
        self.assertAlmostEqual(p[0, 5], 8/12)
        self.assertEqual(p[28, 1], 1)
        self.assertEqual(p[28, 4], 1)

    def test_same_seed_and_reversed_seats(self):
        games = list(rl.training(1, 12))
        for left, right in zip(games[::2], games[1::2], strict=True):
            self.assertEqual(left['agents'], right['agents'][::-1])
            self.assertEqual(left['gear'], right['gear'][::-1])
            self.assertEqual(left['seed'], right['seed'])
            self.assertLess(left['seed'], rl.VALID)
        self.assertEqual(len({m['rival'] for m in games}), 12)

    def test_mask_and_terminal_reward(self):
        m = dict(side=0, safety=50)
        row = dict(dead=[False, True], records=[{}, {}], ticks=2,
                   health=[[50, 10], [50, 15], [50, 0]],
                   trial=dict(history=[0, 0], choices=[[0, 0, [0]*rl.N, 1, 0]]))
        step, = rl.transitions(m, row)
        self.assertEqual(step[-1], 0)
        self.assertAlmostEqual(step[-2], 1.15)
        row['trial']['choices'][0][-1] = 3
        with self.assertRaisesRegex(ValueError, 'Invalid decision'):
            list(rl.transitions(m, row))

    def test_anticipation_learns_only_repeated_switches(self):
        # Context key 0 (no overhead, two melee) precedes ranged key 3.
        self.assertEqual(rl.anticipate([[0, 3]] * 3), {})
        self.assertEqual(rl.anticipate([[0, 3]] * 4), {'4860': 1})
        self.assertEqual(list(rl.sequences([0, 1, 3])), [4860, 4969, 3])

    def test_frozen_baseline_and_aligned_comparisons(self):
        baseline = json.loads((Path(__file__).parent/'tri-model.json').read_text())
        for s in rl.SAFETY:
            self.assertEqual(rl.BASE[s], baseline['champions'][str(s)])
        a = [(0, 1, 123, 0, 'x', None), (0, 1, 123, 1, 'x', None)]
        self.assertEqual(rl.paired(a, a)['win'], [0, 0])
        with self.assertRaisesRegex(ValueError, 'Unpaired'):
            rl.paired(a, a[::-1])
