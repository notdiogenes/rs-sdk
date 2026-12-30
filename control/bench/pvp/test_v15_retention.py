"""Tests of fixed-temperature training and checkpoint scope."""

import gzip
import hashlib
import json
import unittest

import numpy as np

import v15_retention as study


class Retention(unittest.TestCase):
    def test_baseline_and_unchanged_inputs(self):
        bank = json.loads((study.OUTPUT / "model.json").read_text())
        source = study.initial()
        self.assertEqual(source, bank["step0"]["weights"])
        self.assertEqual(source, study.base.pack(study.base.BASE, 0.15))
        self.assertEqual(len(bank), 5)
        previous = source
        for step in range(1, 5):
            vector = bank[f"step{step}"]["weights"]
            self.assertEqual(vector[:290], source[:290])
            self.assertEqual(vector[-1], 0.15)
            self.assertNotEqual(vector, previous)
            self.assertTrue(np.isfinite(vector).all())
            previous = vector

    def test_schedule(self):
        for cell in study.base.CELLS:
            weights = study.initial()
            games, _ = study.design(cell, study.FIRST, 24, weights, 3)
            self.assertEqual(len(games), 96)
            self.assertEqual(len({g["mixed"]["explore"] for g in games}), 96)
            for game in games:
                m = game["mixed"]
                self.assertEqual(m["v15"], weights)
                self.assertTrue(m["development"])
                self.assertNotIn("fork", m)
            near = [g for g in games if "curriculumDepth" in g["mixed"]]
            self.assertEqual(len(near), 48 if cell.startswith("escape") else 0)
            self.assertTrue(all(0 <= g["mixed"]["curriculumDepth"] < 8 for g in near))

    def test_temperature_guard(self):
        with self.assertRaisesRegex(ValueError, "temperature"):
            study.update([], study.base.pack(study.base.BASE, 1))

    def test_fixed_return_produces_no_update(self):
        rows = [
            {
                "cell": "escape22",
                "venue": "arena",
                "reward": 1,
                "audit": {"trace": [[1]]},
            }
        ] * 2
        self.assertFalse(study.gradient(rows, study.base.BASE).any())

    def test_temperature_applies_to_all_three_distributions(self):
        # A single nonempty trace with advantage one gives an analytic
        # categorical gradient in each independently normalized block.
        x = [1] + [0] * 55
        actor = np.zeros_like(study.base.BASE)
        actor[7:11, 0] = [0, 0.15, 0.30, 0.45]
        logits = [0, 0.15, 0.30, -1000, -1000, -1000, 0.45]
        moves = [0, 1, 0, 0, 0, 0.15, 0, 1, 0, 0, 0.30, 0, 0, 1, 0]
        entry = [6, 1, 0] + x + logits + moves
        rows = [
            {"cell": "escape22", "venue": "browser", "reward": r, "audit": {"trace": t}}
            for r, t in [(1, [entry]), (0, [])]
        ]
        g = study.gradient(rows, actor)

        def expected(scores, i):
            p = np.exp(np.array(scores, dtype=float))
            delta = -p / p.sum()
            delta[i] += 1
            return delta / np.linalg.norm(delta)

        np.testing.assert_allclose(
            g[:7, 0], expected([0, 1, 2, -1000, -1000, -1000, 3], 6)
        )
        np.testing.assert_allclose(g[7:11, 0], expected([0, 1, 2, 3], 1))
        np.testing.assert_allclose(g[11:, 0], expected([0, 1, 2, -1000], 0))
        self.assertFalse(g[:, 1:].any())
        self.assertEqual(entry[59:66], logits)

    def test_manifest(self):
        data = json.loads((study.OUTPUT / "training.json").read_text())
        raw = (study.OUTPUT / "starts.json.gz").read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), data["sha256"])
        rows = json.loads(gzip.decompress(raw))
        self.assertEqual(len(rows), 1536)
        self.assertEqual(len(set(data["seeds"])), 384)
        self.assertTrue(all("trace" not in r["audit"] for r in rows))
