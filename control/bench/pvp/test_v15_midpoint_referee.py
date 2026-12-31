"""Checks for matched branches, opponent identity, controls and archived outcomes."""

import gzip
import json
import unittest
from collections import Counter

import v15_midpoint_referee as m


class Midpoint(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models, cls.digest = m.audit()
        c, s, n = m.DESIGN[0]
        cls.cache = {c: m.templates(cls.models, c, s, n)}

    def test_streams(self):
        seeds = m.starts({"test": m.DESIGN})
        streams = {
            m.stream(s, i, b) for s in seeds for i in [0, 1] for b in range(m.BRANCHES)
        }
        self.assertEqual(len(streams), 256)

    def test_swaps(self):
        def first(v):
            games, _ = m.schedule(self.cache, v, [24], *m.DESIGN[0])
            for g in games:
                a = g["mixed"]
                self.assertTrue(a["hunter"])
                self.assertEqual(a["opponent"], "v14")
                self.assertEqual(a["rivalWeights"], self.models["v14"])
                self.assertEqual(a["v15"], self.models["step8"])
                self.assertFalse(a.get("pursuing"))
            return games[0]["mixed"]

        a, b = map(first, m.VENUES)
        self.assertEqual(a["explore"], b["explore"])
        self.assertEqual(
            first("variedDirect"),
            dict(a, attacker=b["attacker"], defender=b["defender"]),
        )
        self.assertEqual(
            first("fixedAssistant"),
            dict(b, attacker=a["attacker"], defender=a["defender"]),
        )
        self.assertEqual(first("variedHunter"), dict(a, attacker=b["attacker"]))
        self.assertEqual(first("variedRunner"), dict(a, defender=b["defender"]))
        self.assertEqual(
            first("variedSingle"), dict(first("variedDirect"), allowArea=False)
        )
        self.assertEqual(
            first("variedContact"), {k: v for k, v in b.items() if k != "fleet"}
        )

    def test_scorecard(self):
        blob = (m.OUT / "starts.json.gz").read_bytes()
        rows = json.loads(gzip.decompress(blob))
        report = m.read(m.OUT / "qualification.json")
        self.assertEqual(len(rows), 8192)
        self.assertEqual(report["model"], self.digest)
        self.assertEqual(report["sha256"], m.prior.previous.sha(blob))
        self.assertEqual(report["depths"], m.summarize(rows))
        self.assertEqual(Counter(r["venue"] for r in rows)["browser"], 2048)
        for r in rows:
            self.assertEqual(r["escape"], r["ownExit"] + r["logout"])
            self.assertEqual(r["path"][0][2], r["depth"])
            if r["logout"]:
                self.assertTrue(r["proof"]["accepted"])
                self.assertEqual(r["proof"]["seat"], r["side"])
        with self.assertRaises(ValueError):
            m.summarize(rows[1:])
