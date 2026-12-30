import unittest
from unittest.mock import patch

import zero_transfer as study
from zero_transfer import BASE, contrast, league, learning, z


class TransferTests(unittest.TestCase):
    def test_pairing_and_atomicity(self):
        probes = z.read(BASE / "contrast/probes.json.gz")
        gate = contrast.fit(probes)
        self.assertEqual(gate, z.read(BASE / "contrast/gate.json"))
        self.assertEqual(
            gate["changed"], sum(gate[k] for k in ("better", "equal", "worse"))
        )
        case = next(p for p in probes if p["audit"]["swapped"] >= 0)
        with (
            patch.dict(case["audit"], after=case["audit"]["before"]),
            self.assertRaisesRegex(ValueError, "exchange"),
        ):
            contrast.fit(probes)
        with (
            patch.dict(case["row"], side=1 - case["row"]["side"]),
            self.assertRaisesRegex(ValueError, "Mismatched"),
        ):
            contrast.fit(probes)

    def test_unchanged_contrasts_are_identical(self):
        probes = z.read(BASE / "contrast/probes.json.gz")
        untouched = next(
            p for p in probes if p["at"] >= 0 and p["audit"]["swapped"] < 0
        )
        untouched["row"]["ticks"] += 1
        with self.assertRaisesRegex(ValueError, "Unchanged"):
            contrast.fit(probes)

    def test_league_ties_and_history(self):
        parent = {"escape": {"flag": True, "x": 0}, "deathmatch": {"value": 20}}
        candidates = league.pool(parent, 0)
        self.assertEqual(candidates, league.pool(parent, 0))
        self.assertTrue(
            all(p["escape"] == parent["escape"] for p in candidates.values())
        )
        rows = [
            {"cell": m, "arm": k, "result": "draw", "utility": 0}
            for k in candidates
            for m in league.MODES
        ]
        self.assertEqual(
            league.select(candidates, rows)[1], dict.fromkeys(league.MODES, "parent")
        )
        first, second = candidates["child0"], candidates["child1"]
        _, rivals, _ = league.setup(3, parent, second, [first, second])
        self.assertIs(rivals["prior"], first)
        self.assertIs(rivals["red"], second)

    def test_discovery_matches_training_order(self):
        games, _ = z.fixtures(1000, 128)
        self.assertEqual(
            [bool(g["gear"][0]["deathmatch"]) for g in games],
            [bool(j // 2 % 2) for j in range(128)],
        )
        sample = z.read(BASE / "learning/observations.json.gz")
        expected = z.read(BASE / "learning/centers.json")
        self.assertEqual(learning.discover(sample), expected)
        for mode in expected:
            self.assertEqual(len(mode), learning.K)
            self.assertLessEqual(sum(c["goal"] for c in mode), 4)
            self.assertTrue(
                all(0 <= c["visits"] <= 320 and 0 <= c["value"] <= 1 for c in mode)
            )
        sample[0].pop()
        with self.assertRaisesRegex(ValueError, "count"):
            learning.discover(sample)

    def test_reconstruct_all_actors(self):
        data = study.verify()
        self.assertEqual(data["starts"], 5120 + 5152 + 15 * 2304)
        self.assertEqual(len(data["actors"]), 24)
        self.assertEqual(data["learning"]["calibration"], 640)
