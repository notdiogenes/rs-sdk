"""Check Red specialist evolution independently of the simulator."""
import json
import unittest

import numpy as np

import split_red as red


class SplitRedTest(unittest.TestCase):
    def test_fixed_controls_and_distinct_founders(self):
        saved = json.loads(red.MODEL.read_text())
        dm, esc = [red.population(role, []) for role in ('redDM', 'redEscape')]
        for pool in (dm, esc):
            self.assertEqual(pool['prior'], saved['final']['red']['policy'])
            self.assertEqual(pool['neutral']['weights'], [[0.]*20 for _ in range(6)])
        self.assertEqual(dm['start0'], saved['history']['red'][2]['policy'])
        overlap = set(map(json.dumps, dm.values())) & set(map(json.dumps, esc.values()))
        self.assertEqual(len(overlap), 2)
        with self.assertRaises(ValueError):
            red.population('mixed', [])

    def test_reproducible_parent_selection_and_mutation_pairs(self):
        for role in ('redDM', 'redEscape'):
            history = []
            for i in range(4):
                before = json.dumps(history)
                pool = red.population(role, history)
                self.assertEqual(pool, red.population(role, json.loads(before)))
                self.assertEqual(before, json.dumps(history))
                self.assertEqual(len(pool), 10)
                self.assertEqual(len(set(map(json.dumps, pool.values()))), 10)
                for policy in pool.values():
                    w = np.asarray(policy['weights'])
                    self.assertEqual(w.shape, (6, 20))
                    self.assertTrue(np.isfinite(w).all())
                    np.testing.assert_array_equal(w, w.round(5))
                if i:
                    for j, key in enumerate(('policy', 'runner')):
                        parent = history[-1][key]
                        self.assertIn(parent, pool.values())
                        pair = [pool[f'm{j}{s:+}']['weights'] for s in (1, -1)]
                        np.testing.assert_allclose(np.mean(pair, axis=0), parent['weights'], atol=1e-5)
                history.append(dict(policy=pool['m0+1'] if i else pool['prior'], runner=pool['m1-1']))

    def test_outcomes_can_move_each_search_in_a_different_direction(self):
        for role in ('redDM', 'redEscape'):
            start = red.population(role, [])
            a, b = start['start1'], start['start2']
            x = red.population(role, [dict(policy=a, runner=b)])
            y = red.population(role, [dict(policy=b, runner=a)])
            self.assertNotEqual(x['m0+1'], y['m0+1'])
            self.assertEqual(x['m2+1'], y['m2+1'])
