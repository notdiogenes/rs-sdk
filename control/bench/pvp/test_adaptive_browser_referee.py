"""Fresh-start, scoring and fail-closed checks for adaptive browser qualification."""

import unittest
from itertools import product

import adaptive_browser_referee as ref


class AdaptiveBrowserRefereeTests(unittest.TestCase):
    def test_schedule(self):
        self.assertEqual(len(ref.HOLDOUT), 768)
        self.assertEqual(len(ref.SWEEP), 128)
        self.assertFalse(ref.HOLDOUT.intersection(ref.starts(ref.base.DESIGN)))
        self.assertEqual(
            ref.digest(ref.DESIGN),
            "749ef70b402c460fd361603e5b6dc9d960671e9e0a360f057df68b15c8fbb584",
        )
        self.assertEqual(
            5120,
            4 * sum(n for _, _, _, n, _ in ref.panels())
            + sum(len(ref.duel_inputs(s)) for s in ref.duel_batches()),
        )

    def test_same_weights_everywhere(self):
        models = {"v14": ref.read(ref.MODEL), "reversal": None}
        for panel, cell, first, _, value in ref.panels():
            games, _ = ref.schedule(models, value, cell, first, 8)
            self.assertEqual(len(games), 32)
            for g in games:
                m = g["mixed"]
                self.assertEqual(m["safety"], value)
                self.assertEqual(g["safety"], value)
                self.assertEqual(m["verifyEscape"], panel == "escape")
                self.assertEqual(
                    m.get("weights"),
                    models["v14"]["weights"] if g["candidate"] == "v14" else None,
                )
                self.assertEqual(
                    (m["defender"], m["attacker"]), ref.base.pair(g["seed"])
                )
        for f in ref.duel_inputs(next(ref.duel_batches())):
            self.assertTrue(f["adaptive"])
            self.assertEqual(f["safety"], 50)
            self.assertNotIn("weights", f)

    def test_seats_paired(self):
        rows = [
            {"seed": s, "side": i, "arm": a, "utility": 10 * int(i == (a == "v14"))}
            for s, i, a in product(ref.HOLDOUT, (0, 1), ref.ARMS)
        ]
        result = list(ref.bootstrap(rows))
        self.assertTrue(all(r["lower95"] == 0 for r in result))
        self.assertEqual([False, True, True], [r["passes"] for r in result])
        for r in rows:
            r["utility"] = 10 * int(r["arm"] == "reversal")
        self.assertFalse(any(r["passes"] for r in ref.bootstrap(rows)))

    def setUp(self):
        self.rows = [
            {
                "seed": s,
                "side": i,
                "arm": a,
                "safety": v,
                "policySafety": v if a == "v14" else -1,
                "actionDigest": v if a == "v14" else 7,
                "survived": 1,
                "disengaged": int(i == 0),
                "result": "ko",
                "panel": "escape",
                "violations": 0,
                "unconfirmed": 0,
            }
            for s, i, a, v in product(ref.SWEEP, (0, 1), ref.ARMS, ref.SAFETY)
        ]
        self.packets = [
            "safety",
            "duel arena gates fight",
            "wilderness requires native",
            "movement packet",
            "standard spell",
        ]
        self.paired = [{"panel": p, "passes": True} for p in ref.PANELS]

    def verdict(self):
        return ref.gates(
            self.rows, self.paired, list(ref.sensitivity(self.rows)), self.packets
        )

    def test_response_counts(self):
        self.assertTrue(all(self.verdict().values()))
        cases = list(ref.sensitivity(self.rows))
        self.assertEqual(
            [s["score"] for s in cases[:5]], [0.5, 0.625, 0.75, 0.875, 1.0]
        )
        self.assertEqual(cases[4]["changedVs0"], 256)
        self.assertEqual(cases[-1]["changedVs0"], 0)
        for r in self.rows:
            r["actionDigest"] = 1
        self.assertFalse(self.verdict()["safety"])

    def test_control_and_input(self):
        self.rows[0]["policySafety"] = 50
        self.assertFalse(self.verdict()["safety"])
        self.rows[0]["policySafety"] = 0
        next(r for r in self.rows if r["arm"] == "reversal")["actionDigest"] = 42
        self.assertFalse(self.verdict()["safety"])

    def test_missing_packet_or_timeout_or_margin(self):
        self.packets.pop()
        self.assertFalse(self.verdict()["packets"])
        self.paired[-1]["passes"] = False
        self.assertFalse(self.verdict()["deathmatch"])
        self.rows[0]["result"] = "timeout"
        self.assertFalse(self.verdict()["venues"])

    def test_incomplete_ledger(self):
        with self.assertRaisesRegex(ValueError, "Missing starts"):
            ref.validate([], {})

    @unittest.skipUnless((ref.OUT / "study.json").exists(), "No scored ledger yet")
    def test_saved_study(self):
        receipt = ref.verify()
        self.assertEqual(receipt["starts"], 5120)
        self.assertEqual(receipt["passed"], all(receipt["gates"].values()))
