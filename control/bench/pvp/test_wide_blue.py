"""Check the Blue population generator without running a fight."""
import json
from pathlib import Path
import unittest

import numpy as np

import wide_blue as blue


class WideBlueTest(unittest.TestCase):
    def test_controls_masks_and_three_generation_replay(self):
        saved = json.loads(Path(__file__).with_name('split-model.json').read_text())
        parent = saved['final']['blue']['policy']
        self.assertEqual(blue.prior(), parent)
        history = []
        for i in range(3):
            before = json.dumps(history)
            pool = blue.population(history)
            self.assertEqual(history, json.loads(before))
            self.assertEqual(pool, blue.population(json.loads(before)))
            self.assertEqual(pool['prior'], parent)
            self.assertEqual(pool['neutral']['weights'], [[0.]*20 for _ in range(6)])
            if i:
                self.assertEqual(pool['incumbent'], history[-1]['policy'])
            self.assertEqual(len(pool), 8)
            self.assertEqual(len({json.dumps(p, allow_nan=False) for p in pool.values()}), 8)
            for name, p in pool.items():
                self.assertEqual(set(p), {'weights'})
                self.assertEqual(list(map(len, p['weights'])), [20]*6)
                if name != 'neutral':
                    self.assertEqual(p['weights'][3:], parent['weights'][3:])
                self.assertTrue(all(round(x, 5) == x for row in p['weights'] for x in row))
            history.append(dict(policy=pool['cue'], runner=pool['recover']))

    def test_conditional_deference_and_protection(self):
        pool = blue.population([])
        w = {k: np.array(v['weights'][:3]) for k, v in pool.items()}
        np.testing.assert_allclose((w['localPlus']+w['localMinus'])/2, w['prior'], atol=1e-5)
        delta = w['recover'] - w['prior']
        self.assertTrue((delta[:, [12, 16, 18]] < 0).all())
        self.assertEqual(np.count_nonzero(delta), 9)
        self.assertTrue((w['finish'][:, 13] > w['recover'][:, 13]).all())
        self.assertTrue((w['blocked'][:, 19] > w['prior'][:, 19]).all())
        self.assertTrue((np.diag(w['blocked'][:, 4:7] - w['prior'][:, 4:7]) < 0).all())

    def test_runner_affects_cross_but_does_not_replace_winner(self):
        founder = blue.population([])
        outputs = [blue.population([dict(policy=founder['finish'], runner=founder[key])])
                   for key in ('blocked', 'recover')]
        self.assertEqual(outputs[0]['incumbent'], outputs[1]['incumbent'])
        for key in ('recover', 'finish', 'blocked', 'cue'):
            self.assertNotEqual(outputs[0][key], outputs[1][key])
        outputs[0]['incumbent']['weights'][0][0] = 99.
        self.assertNotEqual(founder['finish']['weights'][0][0], 99.)

    def test_repeated_prior_and_invalid_shapes(self):
        pool = blue.population([dict(policy=blue.prior(), runner=blue.prior())])
        self.assertEqual(len({json.dumps(p) for p in pool.values()}), 8)
        with self.assertRaises(ValueError):
            blue.population([dict(policy=blue.prior(), runner=dict(weights=[[0]*19]*6))])
