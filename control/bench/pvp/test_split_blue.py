"""Check Blue mutation, inheritance and compatibility without running fights."""
import json
from pathlib import Path
import unittest

import numpy as np

import split_blue as blue


class SplitBlueTest(unittest.TestCase):
    def test_exact_frozen_and_neutral(self):
        model = json.loads(Path(__file__).with_name('population-model.json').read_text())
        self.assertEqual(blue.prior(), model['final']['blue']['policy'])
        self.assertEqual(blue.baseline(), dict(weights=[[0.]*20 for _ in range(6)]))
        first = blue.population('blue', [])
        self.assertEqual(first['incumbent'], blue.prior())
        self.assertEqual(first['neutral'], blue.baseline())

    def test_deterministic_history_preservation_and_mask(self):
        history = []
        for i in range(4):
            saved = json.dumps(history)
            pool = blue.population('blue', history)
            self.assertEqual(json.dumps(history), saved)
            self.assertEqual(pool, blue.population('blue', json.loads(saved)))
            self.assertEqual(len({json.dumps(p, allow_nan=False) for p in pool.values()}), 8)
            if history:
                self.assertEqual(pool['incumbent'], history[-1]['policy'])
                self.assertIsNot(pool['incumbent']['weights'][0], history[-1]['policy']['weights'][0])
            for name, p in pool.items():
                self.assertEqual(set(p), {'weights'})
                weights = p['weights']
                self.assertEqual(list(map(len, weights)), [20]*6)
                self.assertTrue(all(round(v, 5) == v for w in weights for v in w))
                if name != 'neutral':
                    self.assertEqual(weights[3:], blue.prior()['weights'][3:])
            history.append(dict(policy=pool['local_plus'], runner=pool['cue_minus']))

    def test_cross_and_mirrored_search(self):
        first = blue.population('blue', [])
        history = [dict(policy=first['local_minus'], runner=first['style_plus'])]
        pool = blue.population('blue', history)
        weights = {key: np.array(p['weights']) for key, p in pool.items()}
        leader = weights['incumbent']
        cross = (leader + np.array(history[-1]['runner']['weights']))/2
        for group in ('local', 'cue', 'style'):
            plus, minus = (weights[group+'_'+direction] for direction in ('plus', 'minus'))
            expected = cross if group == 'cue' else leader
            np.testing.assert_allclose((plus+minus)/2, expected, atol=.0000051, rtol=0)
        np.testing.assert_allclose(weights['cue_plus'][:, :12], cross[:, :12], atol=.0000051, rtol=0)
        np.testing.assert_array_equal(weights['style_plus'][1:], leader[1:])

    def test_reject_role_or_invalid_history(self):
        with self.assertRaises(ValueError):
            blue.population('red', [])
        with self.assertRaises(ValueError):
            blue.population('blue', [dict(policy=blue.prior(), runner=dict(weights=[[0]*18]*6))])
