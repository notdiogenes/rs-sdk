"""Verify independent curriculum decisions and the matched treatment."""

import gzip
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import v15_parallel as p


class ParallelStarts(unittest.TestCase):
    def test_gate(self):
        self.assertEqual(p.decision(1, [9]), "repeat")
        self.assertEqual(p.decision(1, [10]), "advance")
        self.assertEqual(p.decision(3, [0] * 5), "repeat")
        self.assertEqual(p.decision(3, [0] * 6), "stall")
        self.assertEqual(p.decision(3, [0] * 5 + [1]), "repeat")
        self.assertEqual(p.decision(3, [0] * 5 + [1] + [0] * 3), "stall")
        self.assertEqual(p.decision(None, [0]), "full")

    def test_distance_by_venue(self):
        for a, b in [(1, 31), (None, 7), (127, None), (None, None)]:
            for cell in ("escape22", "escape30", "deathmatch22", "deathmatch30"):
                args = cell, p.s.FIRST, 3, {"actor": p.s.initial()}, 3
                games, _ = p.design(*args, {"arena": a, "browser": b})
                arena, _ = p.h.design(*args, a)
                browser, _ = p.h.design(*args, b)
                self.assertEqual(len(games), 12)
                for g, ar, br in zip(games, arena, browser, strict=True):
                    self.assertEqual(g, br if "fleet" in g["mixed"] else ar)

    def simulate(self, counts):
        stats = [
            {v + "/escape": {"away": pair[i]} for i, v in enumerate(p.VENUES)}
            for pair in counts
        ]
        with (
            TemporaryDirectory() as tmp,
            patch.object(p, "collect", return_value=[{"seed": 0, "audit": {}}]),
            patch.object(p.s, "breakdown", side_effect=stats),
            patch.object(
                p.h, "update", side_effect=[(p.s.initial(), {}) for _ in stats]
            ),
            patch("builtins.print"),
        ):
            root = Path(tmp)
            p.train(root, root, 1, root / "snapshots")
            return json.loads((root / "training.json").read_bytes())["stages"]

    def test_asymmetric_and_recovery(self):
        stages = self.simulate([(0, 10)] * 6 + [(10, 10)] + [(0, 0)] * 6)
        self.assertEqual(len(stages), 13)
        self.assertEqual(
            stages[5]["decisions"], {"arena": "stall", "browser": "advance"}
        )
        self.assertEqual(stages[6]["decisions"]["arena"], "advance")
        self.assertEqual(stages[7]["radii"], {"arena": 3, "browser": None})
        self.assertEqual(stages[-1]["decision"], "stall")

    def test_full(self):
        stages = self.simulate([(10, 10)] * 7 + [(0, 0)])
        self.assertEqual(stages[-1]["decision"], "full")
        self.assertEqual(len(stages), 8)

    def test_matching_first_update(self):
        def first(root):
            weights = json.loads((root / "model.json").read_bytes())
            rows = json.loads(gzip.decompress((root / "starts.json.gz").read_bytes()))
            return (
                weights["step0"],
                weights["step1"],
                [
                    {k: v for k, v in r.items() if k != "study"}
                    for r in rows
                    if r["stage"] == 1
                ],
            )

        self.assertEqual(first(p.s.OUT), first(p.OUT))

    def test_probe(self):
        import hashlib

        import v15_parallel_depth as d

        report = json.loads((p.OUT / "depth.json").read_bytes())
        raw = (p.OUT / "depth.json.gz").read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), report["sha256"])
        rows = json.loads(gzip.decompress(raw))
        self.assertEqual(len(rows), 384 * len(d.BANDS))
        seeds = {r["seed"] for r in rows}
        self.assertEqual(len(seeds), 48)
        for root in (p.s.OUT, p.OUT):
            self.assertTrue(
                seeds.isdisjoint(
                    json.loads((root / "training.json").read_bytes())["seeds"]
                )
            )
        for radius in d.BANDS:
            block = [r for r in rows if r["radius"] == radius]
            self.assertEqual(
                d.summarize(block, ("parallel", "pooled")), report["bands"][str(radius)]
            )
            with self.assertRaises(ValueError):
                d.summarize(block[:-1], ("parallel", "pooled"))
