"""Tests for the Arena qualification with actor-relative browser scoring."""

import gzip
import json
import unittest

import aligned_arena_referee as ref


class AlignedArenaTest(unittest.TestCase):
    def setUp(self):
        self.proof = {
            "seat": 1,
            "combatLocked": True,
            "clearTicks": 11,
            "accepted": True,
        }

    def finish(self, **changes):
        return ref.score(
            {
                "cell": "escape30",
                "result": "logout",
                "side": 1,
                "ticks": 115,
                "win": 0,
                "dead": 0,
                "mutual": 0,
                "z": 3520,
                "rivalZ": 3524,
                "x": 3100,
                "rivalX": 3112,
                "attacks": 0,
                "incoming": 1,
                "clearGap": 11,
                "logoutProof": self.proof,
                **changes,
            }
        )

    def test_logout_requires_server_proof_and_gap(self):
        self.assertEqual(self.finish()["utility"], 10)
        for change in (
            {"seat": 0},
            {"accepted": False},
            {"combatLocked": False},
            {"clearTicks": 10},
        ):
            with self.assertRaises(ValueError):
                self.finish(logoutProof={**self.proof, **change})
        for change in (
            {"result": "draw"},
            {"logoutProof": None},
            {"rivalX": 3111},
            {"incoming": 0},
            {"clearGap": 10},
            {"z": 3519},
            {"cell": "deathmatch22"},
        ):
            with self.assertRaises(ValueError):
                self.finish(**change)

    def test_own_boundary_and_survival(self):
        def points(result, **changes):
            return self.finish(result=result, logoutProof=None, **changes)["utility"]

        self.assertEqual(points("exit", z=3519), 10)
        self.assertEqual(points("exit", z=3519, rivalZ=3519), 10)
        self.assertEqual(points("exit", rivalZ=3519), 5)
        self.assertEqual(points("ko", win=1), 5)
        self.assertEqual(points("ko", dead=1, mutual=1), 0)
        self.assertEqual(points("timeout", ticks=3000), 0)
        self.assertEqual(points("ko", cell="deathmatch22", win=1), 10)
        with self.assertRaises(ValueError):
            points("exit", cell="deathmatch22", z=3519)

    def test_disjoint_simultaneous_native_schedule(self):
        models = {"v14": ref.read(ref.browser.MODEL), "v13": None}
        self.assertEqual(ref.digest(ref.DESIGN), ref.DESIGN_SHA256)
        seeds = set(ref.starts({"new": ref.DESIGN}))
        self.assertEqual(len(seeds), 512)
        self.assertFalse(seeds.intersection(ref.starts({"old": ref.prior.DESIGN})))
        self.assertFalse(seeds.intersection(ref.browser.STUDY.holdout))
        for cell, first, _ in ref.DESIGN:
            games, nets = ref.schedule(models, cell, first, 1)
            previous, other = ref.prior.schedule(models, cell, first, 1)
            self.assertEqual(nets, other)
            for g in games:
                self.assertEqual(
                    g["mixed"].pop("verifyEscape", False), cell.startswith("escape")
                )
            self.assertEqual(previous, games)

    def test_promotion_no_ko_requirement(self):
        def panel():
            return {
                "timeouts": 0,
                "targetErrors": 0,
                "field": {"delta": 0, "low": 0},
                "v14": {"all": {"disengaged": 1, "wins": 0}},
            }

        panels = {k: panel() for k in ref.MODES}
        self.assertFalse(ref.gates(panels)["promote"])
        p = panels["escape"]
        p["field"] = {"delta": 0.2, "low": 0.1}
        self.assertTrue(ref.gates(panels)["promote"])
        for key in ("timeouts", "targetErrors"):
            p[key] = 1
            self.assertFalse(ref.gates(panels)["promote"])
            p[key] = 0
        p["v14"]["all"]["disengaged"] = 0
        self.assertFalse(ref.gates(panels)["promote"])
        p["v14"]["all"]["disengaged"] = 1
        for d, l in ((-0.01, -0.02), (0, -0.051)):
            panels["deathmatch"]["field"] = {"delta": d, "low": l}
            self.assertFalse(ref.gates(panels)["promote"])

    def test_ledger_and_release_comparisons(self):
        with gzip.open(ref.OUT / "starts.json.gz") as src:
            rows = json.load(src)
        ref.validate(rows)
        receipt = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(len(rows), 4096)
        self.assertEqual(ref.digest(rows), receipt["recordsSHA256"])
        for changed in (
            rows[:-1],
            rows[1:] + [rows[-1]],
            [dict(rows[0], utility=-1), *rows[1:]],
        ):
            with self.assertRaises(ValueError):
                ref.validate(changed)
        for mode, panel in receipt["panels"].items():
            v14 = panel["v14"]
            v13 = panel["v13"]
            self.assertEqual(
                panel["field"]["delta"], v14["all"]["score"] - v13["all"]["score"]
            )
            direct = v14["v13"]
            if mode == "escape":
                self.assertEqual(
                    panel["vsV13Mirror"]["delta"], direct["score"] - v13["v13"]["score"]
                )
            else:
                self.assertEqual(
                    panel["directWinMargin"]["delta"],
                    (direct["wins"] - direct["losses"]) / direct["starts"],
                )
