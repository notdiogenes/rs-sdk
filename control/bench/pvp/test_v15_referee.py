"""Regression tests for independent v15 qualification and ablation."""

import gzip
import json
import unittest
from copy import deepcopy

import v15_referee as ref
import v15_train as train


class Referee(unittest.TestCase):
    def test_independent_schedule_matches_gameplay(self):
        weights = {
            "v15": [1.0] * 290,
            "initial": [2.0] * 290,
            "zero": [0.0] * 290,
            "v14": train.V14,
        }
        for venue, rival, cells in ref.blocks():
            for cell, _, _ in cells:
                games, nets = ref.schedule(weights, venue, rival, cell, 192, 1)
                development, other = train.build(
                    cell, 192, 1, dict(weights, v14=None), venue, (rival,)
                )
                observed = {(g["candidate"], g["side"]): g for g in games}
                self.assertEqual(len(observed), 8)
                for g in development:
                    self.assertEqual(observed[g["candidate"], g["side"]], g)
                    self.assertFalse(g["mixed"].get("development"))
                    for label in (
                        *g["agents"],
                        "v13-base",
                        g["mixed"]["rivalBackbone"][len(cell) + 1 :],
                    ):
                        self.assertEqual(nets[label], other[label])

    def test_zero_cannot_inherit_orders(self):
        row = {
            "arm": "zero",
            "ticks": 1,
            "orders": 0,
            "actionDigest": 0,
            "v15": {
                "steps": 1,
                "choices": 2,
                "counts": dict.fromkeys(ref.PRIMARY, 0),
                "selectedSnare": 0,
                "adjacentSnare": 0,
            },
            **dict.fromkeys(ref.PRIMARY[:-1], 0),
        }
        counts = row["v15"]["counts"]
        counts["wait"] = 1
        ref.validate_trace(row)
        counts.update(attack=1, wait=0)
        with self.assertRaisesRegex(ValueError, "Zero weights"):
            ref.validate_trace(row)
        row["arm"] = "v15"
        ref.validate_trace(row)
        row["cast"] = 1
        with self.assertRaisesRegex(ValueError, "Unaccounted"):
            ref.validate_trace(row)

    def test_duel_controls(self):
        models = {"v15": [0.01] * 290, "initial": [2.0] * 290, "zero": [0.0] * 290}
        games = [
            g for block in ref.duel_blocks(models) for g in ref.duel.fixtures(*block)
        ]
        self.assertEqual(len(games), 2 * (2 * ref.N + 2 * ref.ABLATE))
        for g in games:
            self.assertEqual(g["unified"], g["arm"] == "v14")
            self.assertEqual(g["rival"], "v14")
            self.assertEqual(g["v15"], models.get(g["arm"]))

    def test_reject_missing_match(self):
        with self.assertRaisesRegex(ValueError, "Missing paired"):
            ref.validate([])

    def test_reject_unearned_weight_change(self):
        training = ref.read(ref.MODEL.with_name("training.json"))
        with gzip.open(ref.MODEL.with_name("training.jsonl.gz")) as f:
            rows = list(map(json.loads, f))
        training["refinement"][0]["updated"][2] += 0.1
        with self.assertRaisesRegex(ValueError, "Refinement does not match"):
            ref.training_winner(training, rows)

    def test_probe_is_separate_and_matched(self):
        fixtures = ref.duel.fixtures(*ref.probe({"v15": [1.0] * 290}))
        self.assertEqual(len(fixtures), 64)
        for f in fixtures:
            self.assertTrue(f["staffProbe"])
            self.assertEqual(f["defender"], f["attacker"])
            self.assertNotIn(f["seed"], ref.starts(ref.DESIGN))

    def test_committed_training_and_scores(self):
        _, ids = ref.frozen()
        receipt = ref.verify(ref.OUTPUT, ids)
        self.assertEqual((receipt["seeds"], receipt["starts"]), (288, 2080))
        with gzip.open(ref.OUTPUT / "starts.json.gz") as f:
            rows = json.load(f)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            ref.validate(rows + [rows[0]])
        changed = deepcopy(rows[0])
        changed["utility"] += 1
        with self.assertRaisesRegex(ValueError, "Wilderness"):
            ref.validate([changed, *rows[1:]])


if __name__ == "__main__":
    unittest.main()
