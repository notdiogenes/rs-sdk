"""Focused tests for the no-selection browser assessment."""

import gzip
import json
import unittest

import browser_qualifier as b


class BrowserQualificationTests(unittest.TestCase):
    def test_checkpoint_and_pairing(self):
        models, _ = b.frozen()
        self.assertEqual(384, len(set(b.starts(b.DESIGN))))
        for panel, blocks in b.DESIGN.items():
            for cell, first, n in blocks:
                if panel == b.DUEL:
                    fixtures = b.duel_starts(first, n)
                else:
                    games, _ = b.schedule(models, cell, first, n)
                    fixtures = [g["mixed"] for g in games]
                    for m in fixtures:
                        self.assertIn("fleet", m)
                        self.assertNotIn("session", m)
                        self.assertFalse(m["simultaneous"])
                self.assertEqual(len(fixtures), 4 * n)
                self.assertEqual(
                    {b.group(s) for s in range(first, first + n)}, set(b.STRATA)
                )

    def test_equipment(self):
        for s in b.starts(b.DESIGN):
            label = b.group(s)
            a, c = b.pair(s)
            self.assertEqual((a, c), b.pair(s))
            self.assertEqual(a == c, label == "matched")
            if label[-1] not in "+-":
                continue
            strong, weak = (a, c) if label.endswith("+") else (c, a)
            self.assertEqual(strong["worn"]["3"], weak["worn"]["3"])
            self.assertEqual(strong["ancient"], weak["ancient"])
            large = label.startswith("strong")
            self.assertEqual(60 if large else 10, strong["prayer"] - weak["prayer"])
            self.assertEqual(
                3 if large else 1, dict(strong["pack"])[385] - dict(weak["pack"])[385]
            )
            if large:
                self.assertNotIn("4", weak["worn"])
                self.assertIn("4", strong["worn"])

    def test_safety_is_rescoring(self):
        self.assertFalse(b.safety_audit()["input"])
        rows = [
            {"panel": panel, "arm": arm, "survived": 1, "win": 1, "disengaged": 0}
            for panel in b.PANELS
            for arm in b.ARMS
        ]
        scores = list(b.sensitivity(rows))
        self.assertEqual([r["score"] for r in scores[:5]], [0, 0.25, 0.5, 0.75, 1])
        self.assertTrue(all(r["score"] == 1 for r in scores[10:]))
        self.assertTrue(all(r["nReused"] == 1 and not r["policyInput"] for r in scores))

    def test_paired_resampling_and_margin(self):
        rows = [
            {
                "panel": p,
                "seed": s,
                "side": i,
                "arm": arm,
                "utility": 10 * int(i == (arm == "v14")),
            }
            for p, blocks in b.DESIGN.items()
            for _, start, n in blocks
            for s in range(start, start + n)
            for i in (0, 1)
            for arm in b.ARMS
        ]
        intervals = list(b.bootstrap(rows))
        self.assertTrue(all(r["lower95"] == 0 for r in intervals))
        self.assertFalse(intervals[0]["passes"])
        self.assertTrue(all(r["passes"] for r in intervals[1:]))
        for row in rows:
            if row["arm"] == "v14":
                row["utility"] = 0
        self.assertTrue(all(not r["passes"] for r in b.bootstrap(rows)))

    def test_packet_evidence(self):
        evidence = "(pass) Browser qualification · Wilderness requires native authorization before attack and honors stop [2ms]\n(pass) Browser qualification · Duel Arena gates Fight on countdown and incoming contact and honors stop [4ms]\n0 fail"
        self.assertEqual(2, len(b.packet_evidence(evidence)))
        with self.assertRaises(ValueError):
            b.packet_evidence(evidence + "\n(fail) Browser qualification extra")

    def test_duel_outcome_and_contact(self):
        row = {
            "seed": b.START,
            "win": 0,
            "dead": 1,
            "first": 0,
            "contact": 1,
            "targetErrors": 0,
            "timeout": 0,
        }
        self.assertEqual(1, b.normalized(row, b.DUEL, b.DUEL, {})["violations"])
        with self.assertRaises(ValueError):
            b.normalized(dict(row, timeout=1), b.DUEL, b.DUEL, {})

    def test_offline(self):
        result = b.verify()
        self.assertEqual(result["starts"], 1536)
        self.assertEqual(result["seeds"], 384)
        self.assertEqual(result["passed"], all(result["gates"].values()))
        with gzip.open(b.OUT / "starts.jsonl.gz") as stream:
            rows = list(map(json.loads, stream))
        with gzip.open(b.OUT / "kits.json.gz") as stream:
            kits = json.load(stream)
        next(r for r in rows if r["panel"] == b.DUEL)["opening"][0] += 1
        with self.assertRaisesRegex(ValueError, "Duel opening"):
            b.validate(rows, kits)
