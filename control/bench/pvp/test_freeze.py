import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from freeze_rl import FINAL, SAFETY, SELECT, TEST, TRAIN, VALID, fit, schedule, select


class TimingTests(unittest.TestCase):
    def test_survival_changes_advantage_by_safety(self):
        # Same intervention wins one extra fight and loses one survival.
        models = fit([([1], [1, -1])])
        self.assertGreater(models['0']['weights'][0], 0)
        self.assertLess(models['100']['weights'][0], 0)

    def test_pressure_is_eligible_even_when_the_best_freeze_ties(self):
        scores = {'50': dict(pressure=dict(wins=5, survived=9),
                             staff=dict(wins=5, survived=9, requests=3))}
        with TemporaryDirectory() as directory:
            root = Path(directory)
            select(root, scores, {'50': dict(weights=[1])})
            self.assertEqual(json.loads((root/'choices.json').read_text())['50'],
                             dict(winner='pressure', challenger='staff'))

    def test_held_out_seeds_and_swaps(self):
        self.assertLess(max(TRAIN)+23, VALID)
        self.assertLess(VALID+15, TEST)
        self.assertLess(TEST+23, SELECT)
        self.assertLess(SELECT+23, FINAL)
        model = {str(s): dict(weights=[1], margin=0) for s in SAFETY}
        games = list(schedule(TEST, 24, model, 'test'))
        self.assertEqual(len(games), 2304)
        for i in range(0, len(games), 8):
            block = games[i:i+8]
            self.assertEqual(len({m['seed'] for m in block}), 1)
            for m in block:
                self.assertEqual(m['mobile'][1-m['side']], block[0]['mobile'][1])
                self.assertEqual(m['agents'][1-m['side']], block[0]['agents'][1])
                self.assertEqual(m['gear'], block[0]['gear'])
                if m['candidate'] == 'adaptive':
                    plan = m['mobile'][m['side']]['freeze']
                    self.assertNotIn('probe', plan)
                    self.assertEqual(plan['deathmatch'], m['gear'][0]['deathmatch'])
            for left, right in zip(block[:4], block[4:], strict=True):
                self.assertEqual(left['mobile'], right['mobile'][::-1])
                self.assertEqual(left['agents'], right['agents'][::-1])
