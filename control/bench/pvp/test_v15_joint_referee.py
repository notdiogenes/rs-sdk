"""Independent validation, pairing, and saved-outcome checks for the joint-policy study."""

import gzip
import json
import unittest
from copy import deepcopy

import v15_joint_referee as bench


class JointReferee(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models = {"v14": [14], "v15": [15], "sequence": [16]}
        cls.models.update(
            {
                arm: [0.01 * (i + 1)] * 1130 + [0 if arm == "curriculum" else 0.15]
                for i, arm in enumerate(bench.MEASURED[3:])
            }
        )

    def test_schedule(self):
        for venue, rival, cells in bench.blocks():
            for cell, first, _ in cells:
                games, _ = bench.schedule(
                    self.models, venue, rival, cell, first, 1, arms=bench.MEASURED
                )
                self.assertEqual(len(games), 2 * len(bench.MEASURED))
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
                    self.assertEqual(
                        "explore" in mixed, arm in (*bench.ADDITIONAL, "inference")
                    )
                    if arm in (*bench.ADDITIONAL, "inference"):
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
                self.assertEqual(
                    "explore" in g, g["arm"] in (*bench.ADDITIONAL, "inference")
                )
                self.assertEqual(g.get("staffProbe", False), cell == "staff")
                if cell == "staff":
                    self.assertEqual(g["defender"], bench.ref.duel.STAFF)
                    self.assertEqual(g["attacker"], bench.ref.duel.STAFF)

    def test_seed_overlap(self):
        self.assertEqual(bench.digest(bench.DESIGN), bench.PLAN)
        self.assertEqual(len(set(bench.starts(bench.DESIGN))), 160)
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
                * int(side == 1 or arm == "balance" and cell == "escape22"),
            }
            for seed, cell in [(1, "escape22"), (2, "escape30")]
            for rival in bench.RIVALS
            for side in (0, 1)
            for arm in bench.MEASURED
        ]
        paired = bench.ref.paired(rows, measured="balance", references=bench.RIVALS)
        for label in bench.RIVALS:
            self.assertEqual(paired[label]["interval95"], [0.25, 0.25])

    def test_selection(self):
        training = bench.read(bench.SOURCE / "training.json")
        candidates = bench.read(bench.SOURCE / "candidates.json")
        with gzip.open(bench.SOURCE / "starts.json.gz") as src:
            rows = json.load(src)
        args = (training, rows, candidates, bench.references()[0]["curriculum"])
        winner = bench.selection(*args)
        self.assertGreater(winner["sampling"][-1], 0)
        self.assertTrue(all(winner[a][-1] == 0.15 for a in bench.STUDIES[1:]))
        bad = next(r for r in rows if r["phase"] == "validation")
        reward = bad["reward"]
        bad["reward"] = -1
        with self.assertRaisesRegex(ValueError, "reward"):
            bench.selection(*args)
        bad["reward"] = reward
        next(iter(candidates["sampling"].values()))[0] += 1
        with self.assertRaisesRegex(ValueError, "frozen"):
            bench.selection(*args)

    def test_step_matched_ordinary_and_frozen_sweep(self):
        models, _ = bench.frozen()
        training = bench.read(bench.SOURCE / "training.json")
        bank = bench.read(bench.SOURCE / "candidates.json")
        step = training["studies"]["balance"]["winner"][-1]
        self.assertEqual(models["ordinary"], bank["balance"]["plain" + step])
        sweep = [
            models[n] for n in ("curriculum", "sampling", "alternate1", "alternate2")
        ]
        self.assertEqual(sorted(w[-1] for w in sweep), [0, 0.15, 0.4, 0.75])
        self.assertTrue(all(w[:-1] == sweep[0][:-1] for w in sweep))

    def test_ledger(self):
        _, ids = bench.frozen()
        score = bench.verify(bench.OUTPUT, ids)
        self.assertEqual(score["starts"], 11520)
        self.assertEqual(len(score["cells"]), 30)
        self.assertEqual(len(score["byLoadout"]), 16)
        for group in score["byLoadout"].values():
            for item in group.values():
                self.assertEqual(item["n"], 24)
                self.assertLessEqual(item["beforeContactTimeout"], item["timeout"])
        for group in score["byMode"].values():
            self.assertEqual(set(group), set(bench.MEASURED))
        for arm in bench.MEASURED:
            self.assertEqual(score["byMode"]["duel/staff"][arm]["n"], 96)
        with gzip.open(bench.OUTPUT / "starts.json.gz") as src:
            rows = json.load(src)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            bench.report(rows + [rows[0]], ids)
        with self.assertRaisesRegex(ValueError, "Missing"):
            bench.report(rows[:-1], ids)
        for r in rows:
            if r.get("delayedMutual"):
                self.assertEqual((r["mutual"], r["dead"], r["utility"]), (1, 1, 0))
        self.assertEqual(
            sum(r.get("delayedMutual", 0) for r in rows), score["delayedMutual"]
        )
        self.assertIn("ordinary", score["paired"]["arena/escape"]["balance"])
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
