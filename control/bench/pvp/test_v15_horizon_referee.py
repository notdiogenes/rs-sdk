import gzip
import json
import unittest

import v15_horizon_referee as bench


class HorizonReferee(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models = {
            "v14": [14],
            **{
                arm: [i * 0.01] * (1186 if arm.startswith("intent") else 1130) + [0.15]
                for i, arm in enumerate(bench.MEASURED[1:])
            },
        }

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
                    self.assertEqual("explore" in mixed, arm != "v14")
                    if arm != "v14":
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
                self.assertEqual("explore" in g, g["arm"] != "v14")
                self.assertEqual(g.get("staffProbe", False), cell == "staff")
                if cell == "staff":
                    self.assertEqual(g["defender"], bench.ref.duel.STAFF)
                    self.assertEqual(g["attacker"], bench.ref.duel.STAFF)

    def test_seed_overlap(self):
        self.assertEqual(bench.digest(bench.DESIGN), bench.PLAN)
        self.assertEqual(len(set(bench.starts(bench.DESIGN))), 320)
        for seeds in [
            [bench.START],
            [bench.DEV.start] * 2,
            [bench.joint.START],
            [bench.retention.START],
        ]:
            with self.assertRaisesRegex(ValueError, "overlapping"):
                bench.audit(seeds)

    def test_paired_retention(self):
        rows = [
            {
                "cell": cell,
                "seed": i,
                "side": side,
                "arm": a,
                "rival": "v14",
                "utility": 10 * int(a == "intent1" and side == 0),
                "win": int(a == "intent1" and side == 0),
                "actionDigest": side,
                "v15": {"hash": side},
            }
            for i, cell in enumerate(("deathmatch22", "deathmatch30"))
            for side in range(2)
            for a in bench.MEASURED
        ]
        compared = bench.comparisons(rows)
        for a in (*bench.CONTROLS, "intent0"):
            self.assertEqual(compared["intent1"][a]["interval95"], [0.5, 0.5])
        shifts = bench.retention.transitions(rows, "intent1")
        self.assertEqual((shifts["gained"], shifts["lost"], shifts["held"]), (2, 0, 2))

    def test_diagnostic_control(self):
        models, _ = bench.references()
        w = models["step0"]
        self.assertEqual(models["intent0"], w[:-1] + [0.0] * 56 + [w[-1]])
        self.assertCountEqual(
            [*bench.CONTROLS, *(a for arms in bench.BUNDLES.values() for a in arms)],
            bench.MEASURED,
        )

    def test_development(self):
        models, _ = bench.frozen()
        self.assertEqual(models["step0"], bench.joint.references()[0]["inference"])
        checkpoints = bench.read(bench.SOURCE / "model.json")
        training = bench.read(bench.SOURCE / "training.json")
        with gzip.open(bench.SOURCE / "starts.json.gz") as f:
            rows = json.load(f)

        def verify():
            bench.verify_training(rows, training, checkpoints, models["step0"])

        r = rows[0]
        rows[0] = rows[1]
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            verify()
        rows[0] = r
        r["reward"] += 1
        with self.assertRaisesRegex(ValueError, "development outcome"):
            verify()
        r["reward"] -= 1
        adaptive = next(
            r
            for r in rows
            if r["study"] == "adaptive" and r["cell"].startswith("escape")
        )
        depth = adaptive["depth"]
        adaptive["depth"] = None
        with self.assertRaisesRegex(ValueError, "depth"):
            verify()
        adaptive["depth"] = depth
        checkpoints["value3"]["weights"][-1] = 0
        with self.assertRaisesRegex(ValueError, "temperature"):
            verify()

    def test_receipt(self):
        _, ids = bench.frozen()
        saved = bench.verify(bench.OUTPUT, ids)
        self.assertEqual(saved["starts"], 12160)
        self.assertEqual(len(saved["pairedCells"]), 10)
        self.assertEqual(len(saved["byLoadout"]), 16)
        for mode, group in saved["byMode"].items():
            total = 64 if mode.startswith("duel") else 128
            self.assertEqual(set(group), set(bench.MEASURED))
            for arm in bench.UPDATES:
                t = saved["transitions"][mode][arm]
                self.assertEqual(t["gained"] + t["lost"] + t["held"], total)
                self.assertLessEqual(t["baselineWinsRetained"], group["step0"]["win"])
                for baseline in (
                    (*bench.CONTROLS, "intent0")
                    if arm.startswith("intent")
                    else bench.CONTROLS
                ):
                    self.assertAlmostEqual(
                        saved["paired"][mode][arm][baseline]["delta"],
                        group[arm]["score"] - group[baseline]["score"],
                    )

    def test_replay_errors(self):
        with gzip.open(bench.OUTPUT / "starts.json.gz") as f:
            rows = json.load(f)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            bench.report(rows + [rows[0]], {})
        with self.assertRaisesRegex(ValueError, "Missing"):
            bench.report(rows[:-1], {})
        staff = next(r for r in rows if r["cell"] == "staff" and r["arm"] == "replay4")
        staff["snareRequests"] = 999999
        with self.assertRaisesRegex(ValueError, "staff"):
            bench.report(rows, {})


if __name__ == "__main__":
    unittest.main()
