"""Offline checks on both training receipts and the final paired study."""

import unittest
from guided_referee import audit, ROOT, OUT, parity
from guided_train import reward


class GuidedTests(unittest.TestCase):
    def test_returns(self):
        row = dict(
            win=1,
            errors=0,
            premature=0,
            violations=0,
            timeout=0,
            damage=99,
            under=1,
            stacked=1,
        )
        self.assertEqual(reward(row), reward(dict(row, under=300, stacked=10)))
        self.assertGreater(reward(row), reward(dict(row, stacked=0)))
        self.assertLess(reward(dict(row, timeout=1)), 0)
        self.assertLess(reward(dict(row, errors=1)), 0)

    def test_training(self):
        for folder in (ROOT / "guided-first", ROOT):
            t = parity.read(folder / "guided/training.json")
            active = list(range(len(t["actions"])))
            returns = [0.0] * len(active)
            count = [0] * len(active)
            for update, k in zip(t["rounds"], (3, 2, 1), strict=True):
                self.assertEqual(
                    [entry["action"] for entry in update["update"]], active
                )
                for result in update["update"]:
                    action = result["action"]
                    self.assertEqual(
                        result["starts"], sum(2 * b[-1] for b in update["blocks"])
                    )
                    count[action] += result["starts"]
                    returns[action] += result["returnSum"]
                    self.assertEqual(result["visits"], count[action])
                    self.assertAlmostEqual(
                        result["value"], returns[action] / count[action]
                    )
                active = sorted(active, key=lambda a: -returns[a] / count[a])[:k]
                self.assertEqual(active, update["retained"])
            self.assertEqual(sum(count), t["starts"])
            self.assertEqual(t["model"]["guidance"], t["actions"][active[0]])
            self.assertEqual(parity.read(folder / "guided/model.json"), t["model"])

    def test_holdout(self):
        results = audit()
        self.assertEqual(results, parity.read(OUT / "comparison.json"))
        self.assertEqual(results["starts"], 3712)
        for label in (
            "arena/escape",
            "arena/deathmatch",
            "wilderness/escape",
            "short",
            "immediate",
        ):
            self.assertEqual(results["panels"][label]["changedActions"], 0, label)

    def test_reject_wrong_seat(self):
        r = dict(seed=0, side=0, cell="x", kit="x", opening=[1, 2])
        with self.assertRaisesRegex(ValueError, "Unpaired"):
            parity.compare([r], [dict(r, side=1)])
