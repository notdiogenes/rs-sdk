"""Independent checks of the paired Escape accounting and release evidence."""

import gzip
import json
import unittest
from dataclasses import replace
from unittest.mock import patch

import stride_next_referee as ref


class ContinuationTest(unittest.TestCase):
    def test_fresh_starts(self):
        held = set(ref.RELEASE.seeds)
        self.assertEqual(len(held), 1536)
        self.assertEqual(
            ref.digest([ref.RELEASE.browser, ref.RELEASE.arena]), ref.RELEASE.plan
        )
        for previous in (ref.prior.FIRST, ref.prior.SECOND, ref.previous.RELEASE):
            self.assertFalse(held.intersection(previous.seeds))
            self.assertFalse(
                held.intersection(
                    ref.read(previous.model.with_name("training.json"))["seeds"]
                )
            )
        self.assertFalse(held & ref.historical_failures())
        self.assertTrue(all(seed not in ref.DEVELOPMENT for seed in held))

    def test_ending_pairs(self):
        start = {"side": 0, "seed": 2}
        exit = {
            **start,
            "arm": "v14",
            "result": "exit",
            "ownExit": 1,
            "rivalExit": 1,
            "utility": 10,
        }
        win = {
            **start,
            "arm": "stride",
            "result": "ko",
            "win": 1,
            "mutual": 0,
            "utility": 5,
        }
        self.assertEqual(
            ref.paired_endings([exit, win]),
            [{"v14": "bothExit", "candidate": "win", "scoreChange": -0.5, "starts": 1}],
        )
        with self.assertRaisesRegex(ValueError, "Missing"):
            ref.paired_endings([exit, dict(win, side=1)])
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            ref.paired_endings([exit, exit])

    def test_previous_deficit(self):
        with gzip.open(ref.previous.OUT / "arena.json.gz") as stream:
            rows = json.load(stream)
        for cell, count, change in (("escape30", 83, -39), ("escape22", 23, 2.5)):
            group = [r for r in rows if r["cell"] == cell and r["rival"] == "v14"]
            pairs = ref.paired_endings(group)
            self.assertEqual(sum(x["scoreChange"] * x["starts"] for x in pairs), change)
            lost = [x for x in pairs if x["scoreChange"] < 0]
            self.assertEqual(sum(x["starts"] for x in lost), count)
            self.assertEqual({x["candidate"] for x in lost}, {"win"})

    def test_browser_control_prefix(self):
        arms = {"v14": ref.read(ref.previous.MODEL), "reversal": None}
        for value in ref.shared.SAFETY:
            games, _ = ref.browser_schedule(arms, value, "escape22", 122, 8)
            for offset in (0, 16):
                group = games[offset : offset + 16]
                self.assertEqual(
                    [g["candidate"] for g in group], ["reversal"] * 8 + ["v14"] * 8
                )
                paired = [(g["seed"], g["side"]) for g in group]
                self.assertEqual(paired[:8], paired[8:])
                self.assertTrue(all(g["mixed"]["logoutAudit"] for g in group))

    def test_retention_floor(self):
        groups = {
            k: {
                "retention": {"low": -0.05},
                "revised": {"timeouts": 0, "targetErrors": 0},
            }
            for k in ("short", "immediate")
        }
        self.assertTrue(ref.runner_gate(groups))
        groups["short"]["retention"]["low"] = -0.0501
        self.assertFalse(ref.runner_gate(groups))

    def test_binding(self):
        models, ids = ref.frozen()
        self.assertEqual(ids["parent"], ref.previous.RELEASE.sha256)
        self.assertEqual(ids["v14"], ref.RELEASE.sha256)
        for game in ref.STUDY.fixtures(ref.RELEASE.first + 128):
            self.assertEqual(
                game.get("weights"),
                models["v14"]["weights"] if game["arm"] == "v14" else None,
            )
        with (
            patch.object(ref, "RELEASE", replace(ref.RELEASE, sha256="0" * 64)),
            self.assertRaises(ValueError),
        ):
            ref.frozen()

    def test_decision(self):
        result = ref.verify()
        self.assertEqual(len(result["browser"]), 5)
        report = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(report["starts"], 4608)
        self.assertEqual(ref.read(ref.STUDY.out / "study.json")["starts"], 5120)
        for name, group in report["levels"].items():
            if name.startswith("escape") and name.endswith(("/v14", "/hunter")):
                events = group["pairedEndings"]
                self.assertEqual(sum(e["starts"] for e in events), 256)
                self.assertEqual(
                    sum(e["scoreChange"] * e["starts"] for e in events) / 256,
                    group["stride"]["score"] - group["v14"]["score"],
                )


if __name__ == "__main__":
    unittest.main()
