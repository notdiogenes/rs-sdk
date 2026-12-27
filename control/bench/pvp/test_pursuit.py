import json
from pathlib import Path
import unittest

from mobile_compare import check_effect
from pursuit_rl import ARMS, SEEDS, SIZES, evaluation, fit, games, report
from pursuit_runners import runners


class PursuitTests(unittest.TestCase):
    def test_schedule(self):
        model = json.loads(Path(__file__).with_name('pursuit-model.json').read_text())
        seeds = [set(range(n, n+SIZES[k])) for k, n in SEEDS.items()]
        self.assertEqual(sum(map(len, seeds)), len(set.union(*seeds)))
        panel = list(evaluation(24, model))
        self.assertEqual(len(panel), 24*48)
        for pos in range(0, len(panel), 8):
            for left, right in zip(panel[pos:pos+4], panel[pos+4:pos+8], strict=True):
                self.assertEqual(left['mobile'], right['mobile'][::-1])
                self.assertEqual(left['agents'], right['agents'][::-1])
                self.assertTrue(left['gear'][0]['deep'])
                if left['gear'][0]['deathmatch']:
                    self.assertTrue(all(row[2] == 0 for p in left['mobile'] for row in p['tickRows']))
                self.assertEqual(left['mobile'][1], panel[pos]['mobile'][1])
            a, b = panel[pos:pos+2]
            self.assertEqual(a['mobile'][0]['freeze'], b['mobile'][0]['freeze'])
            self.assertEqual(a['mobile'][0]['pursuit']['safety'], a['safety'])
        self.assertTrue(any(m['rival'] == 'self' and m['mobile'][1-m['side']].get('pursuit')
                            for m in games('league', 8, model)))
        self.assertTrue(all(not m['gear'][0]['deathmatch'] for m in runners(79500000, 8, model)))
        with self.assertRaises(ValueError):
            report([], 24)

    def test_safety_weights_survival(self):
        draw = dict(win=0, alive=1)
        options = [dict(win=1, alive=1), draw, dict(win=0, alive=0)]
        def values(s):
            model = fit([dict(safety=s, x=[1.], base=draw, options=options)])
            return [a for a, in model['weights']]
        self.assertEqual(len(ARMS), 3)
        for s, penalty in [(0, -.05), (100, -1.55)]:
            for actual, expected in zip(values(s), [1., 0., penalty], strict=True):
                self.assertAlmostEqual(actual, expected)

    def test_blocked_walk_requires_evidence(self):
        view = dict(x=3108, z=3747, hp=12)
        action = dict(walk=[3108, 3739])
        with self.assertRaisesRegex(ValueError, 'No movement'):
            check_effect(view, action, view)
        check_effect(view, action, view, rooted=True)
