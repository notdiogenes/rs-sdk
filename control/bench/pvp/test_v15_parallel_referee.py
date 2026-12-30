import gzip
import json
import unittest

import v15_parallel_referee as bench


class ParallelReferee(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.arms = (*bench.CONTROLS, "step1", "step2", "step3")
        cls.models = {
            "v14": [14],
            **{arm: [i * 0.01] * 1186 + [0.15] for i, arm in enumerate(cls.arms[1:])},
        }

    def test_schedule(self):
        for venue, rival, cells in bench.blocks():
            for cell, first, _ in cells:
                games, _ = bench.schedule(
                    self.models, venue, rival, cell, first, 1, arms=self.arms
                )
                self.assertEqual(len(games), 2 * len(self.arms))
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
        for rival, cell, args in bench.duel_blocks(self.models, arms=self.arms):
            games = bench.ref.duel.fixtures(*args)
            self.assertEqual(len(games), 2 * bench.N * len(self.arms))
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
            [bench.horizon.START],
            [bench.sustain.START],
            [4_230_050_000],
            [4_239_500_000],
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
                "utility": 10 * int(a == "step1" and side == 0),
                "win": int(a == "step1" and side == 0),
                "actionDigest": side,
                "v15": {"hash": side},
            }
            for i, cell in enumerate(("deathmatch22", "deathmatch30"))
            for side in range(2)
            for a in self.arms
        ]
        compared = bench.comparisons(rows, self.arms)
        for a in bench.CONTROLS:
            self.assertEqual(compared["step1"][a]["interval95"], [0.5, 0.5])
        shifts = bench.retention.transitions(rows, "step1")
        self.assertEqual((shifts["gained"], shifts["lost"], shifts["held"]), (2, 0, 2))

    def test_decision(self):
        check = bench.decision
        self.assertEqual(check(1, [9] * 5), "repeat")
        self.assertEqual(check(1, [9] * 6), "stall")
        self.assertEqual(check(3, [6, 7, 8, 3, 5, 9]), "stall")
        self.assertEqual(check(7, [4, 6, 7, 5, 9, 8]), "repeat")
        self.assertEqual(check(7, [4, 6, 7, 5, 9, 8, 1]), "stall")
        self.assertEqual(check(3, [9] * 5 + [10]), "advance")
        self.assertEqual(check(None, [0]), "full")
        self.assertEqual(check(None, [192]), "full")

    def test_venue_progress(self):
        self.assertEqual(bench.decision(7, [2] * 6 + [10]), "advance")
        for arena, browser, expected in (
            ("advance", "stall", "repeat"),
            ("stall", "repeat", "repeat"),
            ("stall", "full", "stall"),
            ("full", "full", "full"),
            ("stall", "stall", "stall"),
        ):
            self.assertEqual(
                bench.combined({"arena": arena, "browser": browser}), expected
            )
        expected = bench.expected_batch(2, {"arena": 1, "browser": 3})
        for (venue, cell, *_), depth in expected.items():
            if cell.startswith("escape"):
                self.assertIn(depth, (0, 1) if venue == "arena" else (2, 3))
            else:
                self.assertIsNone(depth)

    def test_batch_membership(self):
        for n in (5, 6):
            ids = {
                "v14": "v14",
                "pooled": "pooled",
                "training": "test",
                **{f"step{i}": str(i) for i in range(n + 1)},
            }
            chunks = list(bench.batches(ids))
            self.assertEqual(
                sum((arms for _, arms, _ in chunks), ()), bench.arms_for(ids)[3:]
            )
            self.assertEqual(len(chunks[-1][1]), 1 if n % 2 else 2)
            for name, arms, subset in chunks:
                self.assertEqual(name, arms[0])
                self.assertEqual(set(subset), {*bench.CONTROLS, *arms})

    def test_development(self):
        models, _ = bench.frozen()
        previous, _ = bench.sustain.frozen()
        self.assertEqual(models["pooled"], previous["step18"])
        self.assertEqual(models["step1"], previous["step1"])
        self.assertEqual(models["step0"], bench.horizon.frozen()[0]["intent4"])
        bank = bench.read(bench.SOURCE / "model.json")
        training = bench.read(bench.SOURCE / "training.json")
        with gzip.open(bench.SOURCE / "starts.json.gz") as stream:
            rows = json.load(stream)

        def verify():
            bench.verify_training(rows, training, bank, models["step0"])

        r = rows[0]
        rows[0] = rows[1]
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            verify()
        rows[0] = r
        r["reward"] += 1
        with self.assertRaisesRegex(ValueError, "development outcome"):
            verify()
        r["reward"] -= 1
        depth = r["depth"]
        r["depth"] = -1
        with self.assertRaisesRegex(ValueError, "depth"):
            verify()
        r["depth"] = depth
        first = training["stages"][0]
        original = first["decisions"]["browser"]
        first["decisions"]["browser"] = "invalid"
        with self.assertRaisesRegex(ValueError, "decision"):
            verify()
        first["decisions"]["browser"] = original
        last = training["stages"][-1]
        end = last["decision"]
        self.assertIn(end, {"stall", "full"})
        last["decision"] = "advance"
        with self.assertRaisesRegex(ValueError, "decision"):
            verify()
        last["decision"] = end
        bank["step1"]["weights"][-1] = 0
        with self.assertRaisesRegex(ValueError, "temperature"):
            verify()

    def test_receipt(self):
        _, ids = bench.frozen()
        saved = bench.verify(bench.OUTPUT, ids)
        arms = bench.arms_for(ids)
        self.assertEqual(saved["starts"], 640 * len(arms))
        self.assertEqual(len(saved["pairedCells"]), 10)
        self.assertEqual(len(saved["byLoadout"]), 16)
        for mode, group in saved["byMode"].items():
            total = 64 if mode.startswith("duel") else 128
            self.assertEqual(set(group), set(arms))
            for arm in arms[3:]:
                t = saved["transitions"][mode][arm]
                self.assertEqual(t["gained"] + t["lost"] + t["held"], total)
                self.assertLessEqual(t["baselineWinsRetained"], group["step0"]["win"])
                for baseline in bench.CONTROLS:
                    self.assertAlmostEqual(
                        saved["paired"][mode][arm][baseline]["delta"],
                        group[arm]["score"] - group[baseline]["score"],
                    )

    def test_replay_errors(self):
        _, ids = bench.frozen()
        with gzip.open(bench.OUTPUT / "starts.json.gz") as f:
            rows = json.load(f)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            bench.report(rows + [rows[0]], ids)
        with self.assertRaisesRegex(ValueError, "Missing"):
            bench.report(rows[:-1], ids)
        staff = next(r for r in rows if r["cell"] == "staff" and r["arm"] == "step1")
        staff["snareRequests"] = 999999
        with self.assertRaisesRegex(ValueError, "staff"):
            bench.report(rows, ids)


if __name__ == "__main__":
    unittest.main()
