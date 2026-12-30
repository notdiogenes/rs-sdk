"""Independent validation, pairing, and saved-outcome checks for all four arms."""

import gzip
import json
import unittest
from copy import deepcopy

import v15_four_referee as bench


class FourReferee(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models = {"v14": [14], "v15": [15], "sequence": [16]}
        cls.models.update(
            {
                arm: [0.01 * (i + 1)] * 1130 + [0.15 if i == 0 else 0]
                for i, arm in enumerate(bench.STUDIES)
            }
        )

    def test_schedule(self):
        for venue, rival, cells in bench.blocks():
            for cell, first, _ in cells:
                games, _ = bench.schedule(
                    self.models, venue, rival, cell, first, 1, arms=bench.MEASURED
                )
                self.assertEqual(len(games), 14)
                for g in games:
                    mixed = g["mixed"]
                    arm = g["candidate"]
                    self.assertEqual(g["rival"], rival)
                    self.assertEqual(
                        mixed["opponent"], "v14" if rival == "v14" else "v15"
                    )
                    self.assertEqual(
                        mixed.get("rivalWeights", mixed.get("rivalV15")),
                        self.models[rival],
                    )
                    self.assertEqual(
                        mixed.get("weights", mixed.get("v15")), self.models[arm]
                    )
                    self.assertEqual(
                        mixed.get("actor"), "v14" if arm == "v14" else "v15"
                    )
                    self.assertEqual(
                        bool(mixed.get("hunter")), cell.startswith("escape")
                    )
                    self.assertEqual(mixed["verifyEscape"], cell.startswith("escape"))
                    self.assertEqual(bool(mixed.get("fleet")), venue == "browser")
                    self.assertFalse(
                        {"fork", "development", "curriculumDepth"}.intersection(mixed)
                    )
                    self.assertEqual("explore" in mixed, arm == "inference")
                    if arm == "inference":
                        self.assertEqual(
                            mixed["explore"],
                            (first * 4 + 2 * int(venue == "browser") + g["side"])
                            & 0xFFFFFFFF,
                        )

    def test_duel(self):
        for rival, cell, args in bench.duel_blocks(self.models, arms=bench.MEASURED):
            games = bench.ref.duel.fixtures(*args)
            self.assertEqual(len(games), 2 * bench.N * len(bench.MEASURED))
            for g in games:
                self.assertEqual(g["rival"], rival)
                self.assertTrue(g["settle"])
                self.assertEqual(g.get("rivalV15"), bench.ref.duel.OPPONENTS[rival])
                self.assertEqual(g["unified"], g["arm"] == "v14")
                self.assertEqual("explore" in g, g["arm"] == "inference")
                self.assertEqual(g.get("staffProbe", False), cell == "staff")
                if cell == "staff":
                    self.assertEqual(g["defender"], bench.ref.duel.STAFF)
                    self.assertEqual(g["attacker"], bench.ref.duel.STAFF)

    def test_seed_overlap(self):
        self.assertEqual(bench.digest(bench.DESIGN), bench.PLAN)
        self.assertEqual(len(set(bench.starts(bench.DESIGN))), 240)
        for seeds in [[bench.START], [bench.DEV.start] * 2, [bench.ref.START]]:
            with self.assertRaisesRegex(ValueError, "overlapping"):
                bench.audit(seeds)

    def test_paired_intervals(self):
        rows = [
            {
                "seed": seed,
                "cell": cell,
                "rival": rival,
                "side": side,
                "arm": arm,
                "utility": 10
                * int(side == 1 or arm == "contrast" and cell == "escape22"),
            }
            for seed, cell in [(1, "escape22"), (2, "escape30")]
            for rival in bench.RIVALS
            for side in (0, 1)
            for arm in bench.MEASURED
        ]
        paired = bench.ref.paired(rows, measured="contrast", references=bench.RIVALS)
        for label in bench.RIVALS:
            self.assertEqual(paired[label]["interval95"], [0.25, 0.25])

    def test_selection(self):
        training = bench.read(bench.SOURCE / "training.json")
        candidates = bench.read(bench.SOURCE / "candidates.json")
        with gzip.open(bench.SOURCE / "starts.json.gz") as src:
            rows = json.load(src)
        args = (training, rows, candidates, bench.ref.duel.SEQUENCE)
        winner = bench.selection(*args)
        self.assertGreater(winner["inference"][-1], 0)
        self.assertTrue(all(winner[a][-1] == 0 for a in bench.STUDIES[1:]))
        bad = next(r for r in rows if r["phase"] == "validation")
        reward = bad["reward"]
        bad["reward"] = -1
        with self.assertRaisesRegex(ValueError, "reward"):
            bench.selection(*args)
        bad["reward"] = reward
        next(iter(candidates["inference"].values()))[0] += 1
        with self.assertRaisesRegex(ValueError, "frozen"):
            bench.selection(*args)

    def test_ledger(self):
        _, ids = bench.frozen()
        score = bench.verify(bench.OUTPUT, ids)
        self.assertEqual(score["starts"], 10080)
        self.assertEqual(len(score["cells"]), 30)
        for group in score["byMode"].values():
            self.assertEqual(set(group), set(bench.MEASURED))
        for arm in bench.MEASURED:
            self.assertEqual(score["byMode"]["duel/staff"][arm]["n"], 144)
        with gzip.open(bench.OUTPUT / "starts.json.gz") as src:
            rows = json.load(src)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            bench.report(rows + [rows[0]], ids)
        with self.assertRaisesRegex(ValueError, "Missing"):
            bench.report(rows[:-1], ids)
        # A projectile already in flight can turn an apparent single KO
        # into a mutual loss after the last model decision.
        (late,) = [
            r
            for r in rows
            if r["seed"] == 4294930055
            and r["side"] == 0
            and r["arm"] == "sequence"
            and r["rival"] == "v14"
        ]
        self.assertEqual(
            (late["delayedMutual"], late["dead"], late["win"], late["utility"]),
            (1, 1, 0, 0),
        )
        i = next(
            i
            for i, r in enumerate(rows)
            if r["arm"] == "inference" and r["cell"] == "staff"
        )
        rows[i] = deepcopy(rows[i])
        rows[i]["snareRequests"] = 99999
        with self.assertRaisesRegex(ValueError, "staff"):
            bench.report(rows, ids)


if __name__ == "__main__":
    unittest.main()
