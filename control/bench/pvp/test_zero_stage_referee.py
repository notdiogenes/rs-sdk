"""Referee checks for stage, replica, seat and seed alignment."""

import unittest
from itertools import product
from unittest.mock import patch

import zero_stage_referee as stage


class StageRefereeTest(unittest.TestCase):
    def test_changed_mirror_rejected(self):
        names, _ = stage.freeze(stage.BASE, ("before", "after"))
        rows = stage.common.read(stage.BASE / "referee")
        stage.check(rows, stage.blocks(), names)
        rows[1]["damage"] += 1
        with self.assertRaisesRegex(ValueError, "Asymmetric Timed mirror"):
            stage.check(rows, stage.blocks(), names)

    def test_scoring_uses_elapsed_seconds_and_full_fights(self):
        # Opening time spans the first 30 ticks of each start, even in a short fight.
        row = {
            "ticks": 50,
            "covered": 40,
            "damage": 30,
            "lateDealt": 14,
            "lateTaken": 18,
            "mutual": 0,
            "ownExit": 0,
            "endHP": 40,
            "endPrayer": 15,
        }
        short = dict(row, ticks=20, covered=16, damage=24, lateDealt=0, lateTaken=0)
        with patch.object(stage.ice, "score", return_value={"magicAttempts": 6, "melee": 3}):
            score = stage.score([row, short])
        self.assertEqual(score["cooldownPct"], 80)
        self.assertEqual(score["damagePerAttack"], 6)
        self.assertEqual(score["openingDps"], 2)
        self.assertEqual(score["lateDps"], 1.75)
        self.assertEqual(score["lateIncomingDps"], 2.25)

    def test_verified_fixtures(self):
        models = {f"{name}{i}": {"weight": i} for name in ("before", "after") for i in range(5)}
        panels = []
        for name in ("after", "scaled", "long"):
            design = stage.blocks(name)
            keys = list(stage.fixtures(design, models))
            self.assertEqual(len(set(keys)), 5632)
            self.assertEqual(len({k[2] for k in keys}), 256)
            panels.append({k[2] for k in keys})
            for b, blocks in enumerate(design):
                for cell, first, _ in blocks:
                    games, nets = stage.schedule(cell, first, 1, models)
                    self.assertEqual(
                        [(g["candidate"], g["side"]) for g in games],
                        [k[3:] for k in keys if k[:3] == (b, cell, first)],
                    )
                    for g in games:
                        self.assertEqual(g["gear"][0], g["gear"][1])
                        self.assertEqual(g["gear"][0]["spare"], 4675)
                        self.assertEqual(g["encounter"]["successor"], g["encounter"]["rivalPolicy"])
                        if g["candidate"] == "mirror":
                            self.assertNotIn("zero", g)
                        else:
                            key = g["zero"]["actor"].removeprefix(cell + "-")
                            self.assertEqual(nets[key], models[g["candidate"]])
        self.assertEqual(len(set.union(*panels)), 768)
        self.assertEqual(min(panels[-1]), 3_600_010_000)

    def test_pilot_validation_seeds_rejected(self):
        with patch.dict(stage.HOLDOUTS, long=3_600_000_000), self.assertRaisesRegex(ValueError, "Seed reuse"):
            stage.freeze(stage.BASE, ("scaled", "long"))

    def test_seed_clusters_include_five_replicas_and_seats(self):
        a, b = [], []
        # Individual outcomes differ but every seed has exactly five wins per policy.
        for seed, replica, side in product(range(10), range(5), (0, 1)):
            win = (replica + side + seed) % 2
            row = {"seed": seed, "side": side, "rival": "timed", "cell": "deathmatch22-0"}
            a.append(dict(row, arm=f"after{replica}", win=win, utility=5 * win))
            b.append(dict(row, arm=f"before{replica}", win=1 - win, utility=5 * (1 - win)))
        report = stage.paired(a, b)
        self.assertEqual(report["startsPerStage"], 100)
        self.assertEqual(report["seeds"], 10)
        self.assertEqual((report["gained"], report["lost"]), (50, 50))
        for key in ("scoreLow", "scoreHigh", "low", "high", "scoreChange", "winPP"):
            self.assertEqual(report[key], 0)
        with self.assertRaises(ValueError):
            stage.paired(a, b[:-1])

    def test_normalized_score_and_strata(self):
        a, b = [], []
        for i, cell in enumerate(("escape22-0", "escape30-1", "deathmatch22-1", "deathmatch30-0")):
            row = {"cell": cell, "seed": i, "side": 1, "rival": "timed"}
            a.append(dict(row, arm="scaled0", win=1, utility=9 if i < 2 else 5))
            b.append(dict(row, arm="after0", win=0, utility=4 if i < 2 else 0))
        report = stage.paired(a, b, True)
        self.assertEqual(report["candidateScore"], 1.0)
        self.assertAlmostEqual(report["baselineScore"], 2 / 9, places=6)
        self.assertAlmostEqual(report["scoreChange"], 7 / 9, places=5)
        self.assertEqual(report["scoreLow"], report["scoreHigh"])
