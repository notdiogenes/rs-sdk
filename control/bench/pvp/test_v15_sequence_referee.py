"""Independent checks for the local v15 sequence benchmark."""

import gzip
import json
import unittest
from copy import deepcopy

import v15_sequence_referee as ref
import v15_train as initial


class Referee(unittest.TestCase):
    def setUp(self):
        self.models = {
            "v14": initial.V14,
            "v15": ref.duel.ORIGINAL,
            "zero": [0.0] * 1010,
            "sequence": [0.1] * 1010,
        }

    def test_schedule(self):
        for venue, rival, cells in ref.blocks():
            for cell, start, n in cells:
                games, nets = ref.schedule(self.models, venue, rival, cell, start, 1)
                self.assertEqual(len(games), 8)
                for g in games:
                    arm = g["candidate"]
                    m = g["mixed"]
                    self.assertNotIn("explore", m)
                    self.assertNotIn("development", m)
                    self.assertEqual(g["rival"], rival)
                    self.assertEqual(m["opponent"], rival)
                    self.assertEqual(
                        m.get("rivalV15"),
                        self.models["v15"] if rival == "v15" else None,
                    )
                    self.assertEqual(
                        m.get("rivalWeights"),
                        self.models["v14"] if rival == "v14" else None,
                    )
                    self.assertEqual(
                        m.get("weights"), self.models["v14"] if arm == "v14" else None
                    )
                    self.assertEqual(
                        m.get("v15"), None if arm == "v14" else self.models[arm]
                    )
                    self.assertEqual(bool(m.get("hunter")), cell.startswith("escape"))
                    self.assertEqual(
                        nets[m["rivalBackbone"][len(cell) + 1 :]], ref.prior.base(True)
                    )
                    self.assertEqual(bool(m.get("fleet")), venue == "browser")
                    self.assertEqual(m["simultaneous"], venue == "arena")

    def test_duel(self):
        count = 0
        for rival, cell, args in ref.duel_blocks(self.models):
            for g in ref.duel.fixtures(*args):
                count += 1
                self.assertEqual(g["unified"], g["arm"] == "v14")
                self.assertNotIn("explore", g)
                self.assertEqual(g["rival"], rival)
                self.assertEqual(
                    g.get("rivalV15"), self.models["v15"] if rival == "v15" else None
                )
                self.assertEqual(
                    g["v15"], None if g["arm"] == "v14" else self.models[g["arm"]]
                )
                if cell == "staff":
                    self.assertTrue(g["staffProbe"])
                    self.assertEqual(g["defender"], ref.duel.STAFF)
                    self.assertEqual(g["attacker"], ref.duel.STAFF)
        self.assertEqual(count, (40 * 3 + 8) * 2 * 2)

    def test_unique_exploration(self):
        games = ref.duel.fixtures(
            4292100000, 8, {"sample": self.models["sequence"]}, False, "v15", True
        )
        self.assertEqual(len({g["explore"] for g in games}), 16)
        with self.assertRaises(ValueError):
            ref.duel.fixtures(1, 2, {"v14": self.models["v15"]})

    def test_sampling(self):
        self.assertEqual(ref.digest(ref.DESIGN), ref.PLAN)
        self.assertEqual(len(set(ref.starts(ref.DESIGN))), 232)
        with self.assertRaisesRegex(ValueError, "reused"):
            ref.audit([ref.START])
        with self.assertRaisesRegex(ValueError, "Missing paired"):
            ref.validate([])

    def test_paired_seats(self):
        rows = [
            {
                "seed": s,
                "cell": "duel",
                "rival": "v14",
                "side": j,
                "arm": a,
                "utility": 10 * int(j == 1 or a == "sequence"),
            }
            for s in (0, 1)
            for j in (0, 1)
            for a in ref.MEASURED
        ]
        paired = ref.paired(rows)
        self.assertEqual(paired["v14"]["interval95"], [0.5, 0.5])
        self.assertEqual(paired["v15"]["delta"], 0.5)

    def test_selection(self):
        training = ref.read(ref.MODEL.with_name("training.json"))
        with gzip.open(ref.MODEL.with_name("starts.json.gz")) as f:
            rows = json.load(f)
        self.assertEqual(ref.selection(training, rows), ref.read(ref.MODEL)["weights"])
        training["winner"] = "other"
        with self.assertRaisesRegex(ValueError, "Wrong development"):
            ref.selection(training, rows)
        rows[-1]["reward"] = -1
        with self.assertRaisesRegex(ValueError, "objective"):
            ref.selection(training, rows)

    def test_ledger(self):
        _, ids = ref.frozen()
        receipt = ref.verify(ref.OUTPUT, ids)
        self.assertEqual(
            (
                receipt["starts"],
                receipt["benchmarkStarts"],
                receipt["staffBenchmarkStarts"],
            ),
            (2944, 2784, 192),
        )
        self.assertEqual(receipt["ownership"]["zero"]["controlOrders"], 0)
        self.assertGreater(receipt["ownership"]["v15"]["changedWhenActive"], 0)
        with gzip.open(ref.OUTPUT / "starts.json.gz") as src:
            rows = json.load(src)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            ref.validate(rows + [rows[0]])
        bad = deepcopy(rows[0])
        bad["utility"] += 1
        with self.assertRaisesRegex(ValueError, "Wilderness"):
            ref.validate([bad, *rows[1:]])
        bad = deepcopy(rows[0])
        bad["v15"]["trace"] = []
        with self.assertRaisesRegex(ValueError, "Exploration"):
            ref.validate([bad, *rows[1:]])


if __name__ == "__main__":
    unittest.main()
