"""Independent terminal scoring, role reversal and replay regression tests."""

import gzip
import hashlib
import json
import unittest
from collections import Counter

import v15_roles as train
import v15_roles_referee as ref


class Roles(unittest.TestCase):
    def test_runner_logout(self):
        for side in (0, 1):
            r = {
                "dead": [False, False],
                "side": side,
                "outcome": "logout",
                "sample": {"logoutProof": {"accepted": True, "seat": 1 - side}},
            }
            self.assertEqual(train.outcome(r, "pursuit"), (0, 1, 0))
            with self.assertRaises(ValueError):
                train.outcome(r, "escape")
            r["sample"]["logoutProof"]["seat"] = side
            self.assertEqual(train.outcome(r, "escape"), (0, 1, 1))

    def test_only_sole_kill(self):
        for side in (0, 1):
            for dead in ([False, True], [True, False], [True, True], [False, False]):
                r = {
                    "dead": dead,
                    "side": side,
                    "outcome": "ko" if any(dead) else "timeout",
                }
                for role in ("pursuit", "deathmatch"):
                    self.assertEqual(
                        train.outcome(r, role)[2],
                        int(not dead[side] and dead[1 - side]),
                    )

    def test_matched_reversals(self):
        for step in (1, 2):
            games, _ = train.design("escape30", train.FIRST, 12, train.initial(), step)
            buckets = Counter(
                (
                    g["seed"],
                    g["side"],
                    "fleet" in g["mixed"],
                    g["rival"],
                    g["mixed"].get("curriculumDepth"),
                )
                for g in games
            )
            self.assertEqual(len(buckets), 48)
            self.assertEqual(set(buckets.values()), {2})
            for g in games:
                m = g["mixed"]
                self.assertNotEqual(bool(m.get("hunter")), bool(m.get("pursuing")))
                self.assertNotIn("southProbe", m)
                if g["rival"] == "self":
                    self.assertEqual(m["v15"], m["rivalV15"])

    def test_archive(self):
        report = ref.read(train.OUT / "training.json")
        for k, path in (
            ("model", train.OUT / "model.json"),
            ("sha256", train.OUT / "starts.json.gz"),
            ("source", train.SOURCE),
        ):
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), report[k])
        rows = json.loads(gzip.decompress((train.OUT / "starts.json.gz").read_bytes()))
        self.assertEqual(len(rows), 2304)
        self.assertEqual(
            set(Counter((r["role"], r["step"], r["venue"]) for r in rows).values()),
            {48},
        )
        for r in rows:
            self.assertLessEqual(r["audit"]["counts"]["cast"], r["castChoices"])
        self.assertEqual(ref.models()["step0"], train.initial())
        ref.evaluate(None, ref.OUT, False)
