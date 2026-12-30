"""Protocol and archived start checks for native Arena qualification."""

import gzip
import json
import unittest

import unified_arena_referee as ref


class ArenaTest(unittest.TestCase):
    def finish(self, **changes):
        return ref.score(
            {
                "cell": "escape30",
                "result": "draw",
                "ticks": 20,
                "dead": 0,
                "win": 0,
                "mutual": 0,
                "x": 3100,
                "z": 3519,
                "rivalX": 3112,
                "rivalZ": 3523,
                **changes,
            }
        )

    def test_native_end_priority(self):
        self.assertEqual(self.finish(result="ko", win=1)["utility"], 9)
        self.assertEqual(self.finish(result="ko", dead=1, mutual=1)["utility"], 0)
        self.assertEqual(self.finish()["utility"], 4)
        self.assertEqual(self.finish()["ownExit"], 0)
        self.assertEqual(self.finish(result="exit", rivalX=3111)["ownExit"], 1)
        self.assertEqual(
            self.finish(result="exit", x=3111, z=3520, rivalZ=3519)["utility"], 4
        )
        for result in ("exit", "logout", "timeout"):
            with self.assertRaises(ValueError):
                self.finish(result=result)

    def test_match_only_rewards_knockouts(self):
        for result in ("draw", "exit", "logout"):
            with self.assertRaises(ValueError):
                self.finish(cell="deathmatch22", result=result)
        self.assertEqual(
            self.finish(cell="deathmatch22", result="ko", win=1)["utility"], 5
        )
        self.assertEqual(
            self.finish(cell="deathmatch22", result="timeout", ticks=3000)["utility"], 0
        )

    def test_native_arms(self):
        models = {"v14": ref.read(ref.browser.MODEL), "v13": None}
        for cell, first, _ in ref.DESIGN:
            games, nets = ref.schedule(models, cell, first, 1)
            self.assertEqual(len(games), 8)
            self.assertEqual(
                nets["timed"] == nets["v13-base"], cell.startswith("deathmatch")
            )
            for g in games:
                m = g["mixed"]
                self.assertTrue(
                    m["arenaRelease"] and m["allowArea"] and m["simultaneous"]
                )
                self.assertFalse(m.get("verifyEscape") or m.get("session"))
                self.assertEqual(m["defender"], m["attacker"])
                self.assertEqual("weights" in m, g["candidate"] == "v14")
                self.assertEqual(
                    m["rivalBackbone"],
                    cell + ("-timed" if g["rival"] == "timed" else "-v13-base"),
                )

    def test_protect_incumbent_and_require_real_gain(self):
        def panel(delta, low):
            return {
                "targetErrors": 0,
                "timeouts": 0,
                "field": {"delta": delta, "low": low},
                "v14": {name: {"wins": 51, "starts": 100} for name in ref.RIVALS},
            }

        panels = {k: panel(0, 0) for k in ref.MODES}
        self.assertFalse(ref.gates(panels)["promote"])
        panels["escape"] = panel(0.06, 0.01)
        self.assertTrue(ref.gates(panels)["promote"])
        for d, l in ((-0.01, -0.02), (0.01, -0.051)):
            panels["deathmatch"] = panel(d, l)
            self.assertFalse(ref.gates(panels)["promote"])
        panels["deathmatch"] = panel(0, 0)
        for flag in ("targetErrors", "timeouts"):
            panels["deathmatch"][flag] = 1
            self.assertFalse(ref.gates(panels)["promote"])
            panels["deathmatch"][flag] = 0
        panels["escape"]["v14"]["timed"]["wins"] = 50
        self.assertFalse(ref.gates(panels)["promote"])

    def test_archive_and_pairs(self):
        with gzip.open(ref.OUT / "starts.json.gz") as src:
            rows = json.load(src)
        ref.validate(rows)
        receipt = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(ref.digest(rows), receipt["recordsSHA256"])
        self.assertEqual(len(rows), 4096)
        self.assertEqual(len({r["seed"] for r in rows}), 512)
        for cell, _, _ in ref.DESIGN:
            pairs = ref.signatures([r for r in rows if r["cell"] == cell])
            self.assertEqual(pairs, receipt["pairedSignatures"][cell])
        for changed in (
            rows[:-1],
            rows[1:] + [rows[-1]],
            [dict(rows[0], utility=-1), *rows[1:]],
        ):
            with self.assertRaises(ValueError):
                ref.validate(changed)
