import gzip
import json
import unittest

import numpy as np

import v15_temporal as td
import v15_trio as trio


class Trio(unittest.TestCase):
    def test_held_out_siblings(self):
        def row(seed, reward):
            return dict(
                seed=seed, reward=reward, audit={"trace": [[0, 0, 0] + [1] * 80] * 8}
            )

        rows = [row(1, 1), row(1, -1), row(2, 0)]
        first, _ = td.credit(rows)
        rows[1]["reward"] = 1
        second, _ = td.credit(rows)
        np.testing.assert_array_equal(first[0], second[0])
        self.assertFalse(np.array_equal(first[2], second[2]))
        np.testing.assert_allclose(first[0], 0.97 ** np.arange(7, -1, -1))

    def test_latent_choice_invariance(self):
        a = [0] * 83
        b = a.copy()
        a[47] = a[59] = 1
        b[50] = b[75] = 1
        np.testing.assert_equal(td.features([a]), td.features([b]))

    def test_training(self):
        openings = []
        for arm, extra in trio.EXTRA.items():
            root = trio.output(arm)
            bank = json.loads((root / "model.json").read_bytes())
            self.assertEqual(bank["step0"], trio.initialize(arm)["step0"])
            self.assertEqual(len(bank), 9)
            for step in range(1, 9):
                weights = bank[f"step{step}"]
                self.assertEqual(weights[-2:], [24, 0.45])
                heads = np.asarray(weights[290:-2]).reshape(19, 80 + extra)
                self.assertTrue(np.isfinite(heads).all())
                if extra:
                    self.assertGreater(np.linalg.norm(heads[:, 80:]), 0)
                self.assertNotEqual(weights, bank[f"step{step - 1}"])
            rows = json.loads(gzip.decompress((root / "starts.json.gz").read_bytes()))
            self.assertEqual(len(rows), 4096)
            openings.append(
                [
                    (r["seed"], r["side"], r["ending"], r["reward"], r["segments"])
                    for r in rows[:512]
                    if "segments" in r
                ]
            )
        self.assertTrue(openings[0])
        self.assertEqual(openings[0], openings[1])
        self.assertEqual(openings[0], openings[2])
