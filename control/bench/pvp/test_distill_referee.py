"""Holdout separation, control isolation and paired pursuit retention."""

import gzip
import json
import unittest

import distill_referee as ref


class DistillationTest(unittest.TestCase):
    def test_separation(self):
        plan = ref.RELEASE
        self.assertEqual(ref.digest([plan.browser, plan.arena]), plan.plan)
        self.assertEqual(len(set(plan.seeds)), 1536)
        self.assertFalse(
            set(plan.seeds).intersection(ref.prior.FIRST.seeds + ref.prior.SECOND.seeds)
        )
        self.assertFalse(
            any(
                s in ref.DEVELOPMENT or s in ref.historical_timeouts()
                for s in plan.seeds
            )
        )

    def test_control_prefix(self):
        models = {"v14": ref.read(ref.prior.SECOND.model), "reversal": None}
        schedules = [
            ref.browser_schedule(models, v, "escape22", 123456, 8)[0]
            for v in ref.shared.SAFETY
        ]
        for games in schedules:
            for start in (0, 16):
                self.assertEqual(
                    [g["candidate"] for g in games[start : start + 16]],
                    ["reversal"] * 8 + ["v14"] * 8,
                )
                keys = [(g["seed"], g["side"]) for g in games[start : start + 16]]
                self.assertEqual(keys[:8], keys[8:])
        for games in schedules[1:]:
            self.assertEqual(
                [(g["seed"], g["side"], g["candidate"]) for g in games],
                [(g["seed"], g["side"], g["candidate"]) for g in schedules[0]],
            )

    def test_crossover(self):
        evidence = ref.read(ref.OUT / "crossover.json")
        self.assertEqual(evidence["sha256"], ref.prior.SECOND.sha256)
        lookup = {
            (r["controlFirst"], r["candidateSafety"], r["controlSafety"]): r[
                "actionDigest"
            ]
            for r in evidence["rows"]
        }
        self.assertEqual(len(lookup), 8)
        for control in (50, 75):
            self.assertEqual(lookup[False, 50, control], 1662222118)
            self.assertEqual(lookup[False, 75, control], 1936428425)
            self.assertEqual(lookup[True, 50, control], lookup[True, 75, control])
        self.assertEqual(len({v for k, v in lookup.items() if k[0]}), 1)

    def test_runner_arms(self):
        base = ref.read(ref.prior.browser.MODEL)
        revised = ref.read(ref.prior.SECOND.model)
        models = {"v14": base, "stride": base, "revised": revised}
        for panel in ("short", "immediate"):
            games, _ = ref.arena_schedule(models, panel, "escape30", 123456, 1)
            self.assertEqual(len(games), 6)
            for g in games:
                m = g["mixed"]
                self.assertEqual(m["weights"], models[g["candidate"]]["weights"])
                self.assertEqual(m["southProbe"], panel)
                self.assertFalse(m.get("pursuing"))
                self.assertEqual(m["contactRoutes"], g["candidate"] == "v14")

    def test_retention(self):
        probes = {
            k: {
                "retention": {"low": -0.05},
                "revised": {"timeouts": 0, "targetErrors": 0},
            }
            for k in ("immediate", "short")
        }
        self.assertTrue(ref.runner_gate(probes))
        probes["short"]["retention"]["low"] = -0.051
        self.assertFalse(ref.runner_gate(probes))

    def test_signed_lookahead(self):
        for offset, slope in ((1, -1), (-1, 1), (-1.5, 0.5), (0, 0)):
            model = {
                "nodes": 1,
                "weights": [0] * 230 + [-1, offset, slope, 0, 1, 0] + [0] * 6132,
            }
            ref.validate_tree(model)
        for offset, slope in (
            (1.5, 0.51),
            (-1.5, -0.51),
            (0.4, -0.5),
            (-0.4, 0.5),
            (2.1, 0),
        ):
            model = {
                "nodes": 1,
                "weights": [0] * 230 + [-1, offset, slope, 0, 1, 0] + [0] * 6132,
            }
            with self.assertRaisesRegex(ValueError, "Invalid lookahead"):
                ref.validate_tree(model)

    def test_tree(self):
        model = {
            "nodes": 3,
            "weights": [0] * 230
            + [4, 0.5, 2, 0, 0, 0]
            + [-1, 1, 0, 0, 0, 1] * 2
            + [0] * 6120,
        }
        ref.validate_tree(model)
        model["weights"][232] = 1
        with self.assertRaisesRegex(ValueError, "Invalid tree branch"):
            ref.validate_tree(model)

    def test_frozen_binding(self):
        candidate = ref.frozen()[0]["v14"]
        for g in ref.STUDY.fixtures(ref.RELEASE.first + 128):
            self.assertEqual(
                g.get("weights"), candidate["weights"] if g["arm"] == "v14" else None
            )

    def test_archive(self):
        self.assertEqual(len(ref.verify()["browser"]), 5)
        with gzip.open(ref.OUT / "arena.json.gz") as f:
            rows = json.load(f)
        self.assertEqual(len(rows), 4608)
        rows.pop(next(i for i, r in enumerate(rows) if r["arm"] == "revised"))
        with self.assertRaisesRegex(ValueError, "Missing"):
            ref.split_arena(rows)


if __name__ == "__main__":
    unittest.main()
