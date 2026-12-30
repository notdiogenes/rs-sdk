"""Guard the held-out Break Contact benchmark from fixture drift and missing results."""

import copy
import unittest
from unittest.mock import patch

import tide_referee as ref

MODELS = {"v14": {"weights": [0.0] * 167}, "v13": None, "reversal": None}


class RefereeTests(unittest.TestCase):
    def test_panel_size_and_pairing(self):
        seeds = ref.starts(ref.DESIGN)
        self.assertEqual(len(set(seeds)), len(seeds))
        self.assertEqual(len(seeds), 192)
        self.assertFalse(any(3_900_000_000 <= seed < 3_920_000_000 for seed in seeds))
        for ctx in ref.CONTEXTS:
            for cell in ref.bt.CELLS:
                games, _ = ref.schedule(ctx, MODELS, cell, 0, 2)
                self.assertEqual(len(games), 24)
                self.assertEqual({g["mixed"]["actor"] for g in games}, set(ref.ARMS))
                self.assertEqual({g["mixed"]["opponent"] for g in games}, set(ref.RIVALS))

    def test_fixture_drift(self):
        def reject(games):
            with self.assertRaises(ValueError):
                ref.check_games(games, "browser", "escape22", 0, 1, MODELS)

        games, _ = ref.schedule("browser", MODELS, "escape22", 0, 1)
        reject(games[:-1])
        reject(games + [games[0]])
        for key, value in (
            ("defender", {}),
            ("weights", [1] * 167),
            ("simultaneous", True),
            ("allowArea", True),
            ("verifyEscape", False),
            ("backbone", "wrong"),
            ("session", {}),
        ):
            changed = copy.deepcopy(games)
            changed[0]["mixed"][key] = value
            reject(changed)

    def test_native_staff(self):
        games, _ = ref.schedule("anchor", MODELS, "deathmatch30", 0, 1)
        for g in games:
            ref.native(g["mixed"]["defender"], g["candidate"])
            other = "v13" if g["candidate"] == "reversal" else "reversal"
            with self.assertRaises(ValueError):
                ref.native(g["mixed"]["defender"], other)

    def test_own_exit_and_rival_exit(self):
        r = {
            "result": "exit",
            "cell": "escape22",
            "attacks": 0,
            "incoming": 0,
            "win": 0,
            "dead": 0,
            "z": 3520,
            "rivalZ": 3519,
        }
        self.assertEqual(ref.finish(r)["utility"], 5)
        self.assertEqual(ref.finish(r)["disengaged"], 0)
        r.update(z=3519, rivalZ=3520)
        self.assertEqual(ref.finish(r)["utility"], 10)
        self.assertEqual(ref.finish(r)["earlyExit"], 1)
        r.update(z=3520)
        with self.assertRaises(ValueError):
            ref.finish(r)

    def test_verified_logout_and_ko(self):
        r = {"result": "logout", "cell": "escape30", "win": 0, "dead": 0, "clearGap": 10}
        with self.assertRaises(ValueError):
            ref.finish(r)
        r["clearGap"] = 11
        self.assertEqual(ref.finish(r)["utility"], 10)
        self.assertEqual(ref.finish(dict(r, result="timeout"))["utility"], 0)
        self.assertEqual(ref.finish(dict(r, result="ko", win=1))["utility"], 5)
        self.assertEqual(ref.finish(dict(r, result="ko", win=1, cell="deathmatch22"))["utility"], 10)
        self.assertEqual(ref.finish(dict(r, result="ko", dead=1))["utility"], 0)
        for invalid in (dict(r, cell="deathmatch30"), dict(r, result="draw")):
            with self.assertRaises(ValueError):
                ref.finish(invalid)

    def test_kit_disparity(self):
        from tide_study import pair

        for seed in range(8):
            own, foe = pair(seed)
            label = ref.stratum("browser", seed)
            ref.equipment(label, own, foe)
            if label in ("advantaged", "disadvantaged"):
                with self.assertRaises(ValueError):
                    ref.equipment(label, foe, own)

    def test_paired_contrast(self):
        design = {"arena": [("escape22", 1, 1), ("escape30", 2, 1)]}
        rows = []
        for cell, seed, _ in design["arena"]:
            for rival in ref.RIVALS:
                for arm in ref.ARMS:
                    for side in (0, 1):
                        win = int(arm == "v14" and seed == 1)
                        rows.append(
                            {
                                "panel": "arena",
                                "arm": arm,
                                "rival": rival,
                                "cell": cell,
                                "side": side,
                                "seed": seed,
                                "utility": 5 * win,
                                "survived": win,
                                "disengaged": 0,
                                "win": win,
                                "dead": 1 - win,
                            }
                        )
        with patch.multiple(ref, DESIGN=design, CONTEXTS=("arena",), MODES=("escape",), DRAWS=100):
            intervals = list(ref.contrast(rows))
        self.assertEqual(len(intervals), 2)
        for r in intervals:
            self.assertEqual(
                (r["scoreDelta"], r["low"], r["high"], r["winPP"], r["survivalPP"]),
                (0.25, 0.25, 0.25, 50, 50),
            )

    def test_frozen_ledger(self):
        receipt = ref.verify()
        self.assertEqual(receipt["starts"], 2304)
        self.assertEqual(receipt["seeds"], 192)
        self.assertEqual(receipt["pairedTests"], 12)
        self.assertEqual(receipt["passed"], all(receipt["gates"].values()))
        self.assertTrue(all(r["n"] == 768 for r in receipt["health"].values()))
