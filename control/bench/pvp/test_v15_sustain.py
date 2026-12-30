"""Curriculum, model provenance and saved per-update evidence."""

import gzip
import hashlib
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import v15_sustain as s


class SustainedIntent(unittest.TestCase):
    def test_source(self):
        self.assertEqual(
            s.initial(), json.loads(s.SOURCE.read_text())["intent4"]["weights"]
        )
        self.assertEqual(len(s.initial()), 1187)
        self.assertEqual(s.initial()[-1], 0.15)

    def test_gate(self):
        self.assertEqual(s.decision(3, [19]), "repeat")
        self.assertEqual(s.decision(7, [20]), "advance")
        self.assertEqual(s.decision(127, [19] * 5 + [20]), "advance")
        self.assertEqual(s.decision(None, [0]), "full")

    def test_rolling_stall(self):
        self.assertEqual(s.decision(7, [0] * 5), "repeat")
        self.assertEqual(s.decision(7, [0] * 6), "stall")
        self.assertEqual(s.decision(7, [2, 3, 4, 3, 4, 2]), "stall")
        self.assertEqual(s.decision(7, [2, 3, 4, 3, 4, 3]), "repeat")
        self.assertEqual(s.decision(7, [2, 3, 4, 3, 4, 3, 0]), "stall")

    def test_schedule(self):
        for radius in s.h.RADII:
            games, _ = s.h.design(
                "escape30", s.FIRST, 24, {"actor": s.initial()}, 1, radius
            )
            self.assertEqual(len(games), 96)
            for g in games:
                m = g["mixed"]
                self.assertEqual(m["safety"], 50)
                self.assertTrue(m["development"])
                if radius is None:
                    self.assertNotIn("curriculumDepth", m)
                else:
                    self.assertLessEqual(m["curriculumDepth"], radius)
                    self.assertGreaterEqual(
                        m["curriculumDepth"], 0 if radius == 1 else radius // 2 + 1
                    )

    def simulate(self, counts):
        radii = []

        def collect(folder, step, weights, radius, jobs):
            radii.append(radius)
            return [{"seed": step, "audit": {}}]

        with (
            TemporaryDirectory() as tmp,
            patch.object(s, "collect", collect),
            patch.object(s, "breakdown", return_value={}),
            patch.object(
                s.h,
                "update",
                side_effect=[(s.initial(), {"escape": {"away": n}}) for n in counts],
            ),
            patch("builtins.print"),
        ):
            root = Path(tmp)
            s.train(root, root, 1, root / "snapshots")
            for name in ("model.json", "training.json", "starts.json.gz"):
                self.assertEqual(
                    (root / name).read_bytes(),
                    (root / "snapshots" / str(len(counts)) / name).read_bytes(),
                )
        return radii

    def test_full_batch_included(self):
        self.assertEqual(self.simulate([20] * 7 + [0]), list(s.h.RADII))

    def test_patience_resets(self):
        self.assertEqual(
            self.simulate([1, 1, 1, 1, 1, 20] + [0] * 6), [1] * 6 + [3] * 6
        )

    def test_ledger(self):
        ledger = json.loads((s.OUT / "training.json").read_text())
        bank = (s.OUT / "model.json").read_bytes()
        records = (s.OUT / "starts.json.gz").read_bytes()
        for blob, key in ((bank, "modelSha256"), (records, "sha256")):
            self.assertEqual(hashlib.sha256(blob).hexdigest(), ledger[key])
        rows = json.loads(gzip.decompress(records))
        self.assertEqual(len(rows), 384 * len(ledger["stages"]))
        self.assertEqual(len(ledger["stages"]) + 1, len(json.loads(bank)))
        for i, stage in enumerate(ledger["stages"], 1):
            group = [r for r in rows if r["stage"] == i]
            self.assertEqual(s.breakdown(group), stage["byMode"])
            self.assertEqual(
                sum(r["away"] for r in s.h.closed(group, "escape")),
                stage["escape"]["away"],
            )
        self.assertIn(ledger["stages"][-1]["decision"], ("stall", "full"))

    def test_trajectory_progress_and_separation(self):
        import v15_sustain_analysis as audit

        row = {
            "arm": "actor",
            "side": 0,
            "seed": 40,
            "rival": "v14",
            "depth": 15,
            "away": 1,
            "win": 0,
            "timeout": 0,
            "audit": {"hash": 2, "counts": {"walk": 6}},
        }
        raw = {
            **row,
            "sample": {
                "full": {"v15": {"hash": 2}},
                "frames": [[1, 3535, 4, 3535], [1, 3520, 13, 3520], [1, 3526, 7, 3526]],
            },
            "outcome": "logout",
        }
        sample = audit.metrics(row, raw)
        self.assertEqual(sample["maxGap"], 12)
        self.assertEqual(sample["progress"], 15)
        self.assertEqual(sample["logout"], 1)
        self.assertEqual(sample["exit"], 0)
        self.assertIsNone(audit.summary([sample])["maxExitDepth"])
        with self.assertRaisesRegex(ValueError, "Wrong depth"):
            audit.metrics({**row, "depth": 8}, raw)
        with self.assertRaisesRegex(ValueError, "Wrong fight"):
            audit.metrics(row, {**raw, "seed": 41})
