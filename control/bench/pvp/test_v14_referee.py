"""Guard the held-out cross-kit benchmark from fixture drift and missing results."""

import copy
import unittest
from unittest.mock import patch

import v14_referee as ref

MODELS = {"v14": {"weights": [0.0] * 59}, "v13": None, "reversal": None}


class RefereeTests(unittest.TestCase):
    def test_panel_size_and_pairing(self):
        seeds = ref.starts(ref.DESIGN)
        self.assertEqual(len(set(seeds)), len(seeds))
        self.assertEqual(len(seeds), 384)
        self.assertFalse(any(3_810_000_000 <= seed < 3_820_000_000 for seed in seeds))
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
            ("weights", [1] * 59),
            ("simultaneous", True),
            ("allowArea", True),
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

    def test_no_contact_and_illegal_cast(self):
        game = {"mixed": {"attacker": {"ancient": True}, "defender": {"ancient": False}}}
        record = {"first": 2, "side": 1, "contact": -1, "targetErrors": 0, "skull": 0}
        obs = {"rolls": [{"side": 1, "style": "bind", "max": 5}]}
        (row,) = list(ref.measured([game], [record], [obs], "browser", {}))
        self.assertEqual(
            (row["noContact"], row["premature"], row["violations"], row["entangle"]), (1, 1, 1, 1)
        )
        obs["rolls"][0]["style"] = "barrage"
        with self.assertRaises(ValueError):
            list(ref.measured([game], [record], [obs], "browser", {}))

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
                                "utility": 9 * win,
                                "win": win,
                                "dead": 1 - win,
                            }
                        )
        with patch.multiple(ref, DESIGN=design, CONTEXTS=("arena",), MODES=("escape",), DRAWS=100):
            intervals = list(ref.contrast(rows))
        self.assertEqual(len(intervals), 2)
        for r in intervals:
            self.assertEqual(
                (r["scoreDelta"], r["low"], r["high"], r["winPP"], r["survivalPP"]), (0.9, 0.9, 0.9, 50, 50)
            )

    def test_frozen_ledger(self):
        receipt = ref.verify()
        self.assertEqual(receipt["starts"], 4608)
        self.assertEqual(receipt["seeds"], 384)
        self.assertEqual(receipt["pairedTests"], 12)
        self.assertEqual(receipt["passed"], all(receipt["gates"].values()))
        self.assertTrue(all(r["n"] == 1536 for r in receipt["health"].values()))

    def test_kit_overlap(self):
        """Distinguish fresh combat seeds from never-seen equipment combinations."""
        import gzip
        import json

        from v14_study import outfit

        known = set()
        sessions = [f"g{i}" for i in range(len(ref.read(ref.MODEL.with_name("training.json"))))]
        for session in [*sessions, "validation"]:
            with gzip.open(ref.MODEL.with_name(session + ".json.gz")) as src:
                seeds = {r["seed"] for r in json.load(src) if r["context"] != "anchor"}
            for seed in seeds:
                known.add(ref.digest(outfit(seed)))
                known.add(ref.digest(outfit(seed, seed % 2)))
        self.assertEqual(len(known), 376)
        with gzip.open(ref.OUT / "starts.jsonl.gz") as src:
            rows = list(map(json.loads, src))
        for ctx, unique, shared in (("arena", 126, 6), ("browser", 125, 11)):
            kits = {r["seed"]: r["defender"] for r in rows if r["panel"] == ctx}
            self.assertEqual(len(kits), 128)
            self.assertEqual(len(set(kits.values())), unique)
            self.assertEqual(sum(k in known for k in kits.values()), shared)
