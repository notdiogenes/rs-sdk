"""Independent checks of unified checkpoints, holdouts and existing gates."""

import gzip
import json
import tempfile
import unittest
from itertools import product
from pathlib import Path
from unittest.mock import patch

import unified_referee as ref
from unified_referee import STUDY, shared


class UnifiedRefereeTests(unittest.TestCase):
    def test_holdout(self):
        self.assertEqual(len(STUDY.holdout), 768)
        self.assertEqual(len(STUDY.sweep), 128)
        self.assertEqual(shared.digest(STUDY.design), ref.SCHEDULE_SHA256)
        self.assertFalse(STUDY.holdout & shared.HOLDOUT)
        self.assertFalse(STUDY.holdout.intersection(ref.DEVELOPMENT))
        self.assertTrue(all(0 <= s < 2**32 for s in STUDY.holdout))
        self.assertEqual(
            5120,
            4 * sum(n for _, _, _, n, _ in shared.panels(STUDY.design))
            + sum(len(STUDY.fixtures(s)) for s in shared.duel_batches(STUDY.design)),
        )
        with self.assertRaises(ValueError):
            ref.audit([ref.DEVELOPMENT.start] * 2)

    def test_duplicate_development_stage(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            payload = gzip.compress(json.dumps([{"seed": 1}, {"seed": 2}]).encode())
            (folder / "a.json.gz").write_bytes(payload)
            self.assertEqual(ref.development_seeds(folder), {1, 2})
            (folder / "b.json.gz").write_bytes(payload)
            with self.assertRaisesRegex(ValueError, "overlapping"):
                ref.development_seeds(folder)

    def test_duel_weights_bound_to_frozen_entry(self):
        for start in shared.duel_batches(STUDY.design):
            for f in STUDY.fixtures(start):
                self.assertTrue(f["unified"])
                self.assertNotIn("weights", f)
                self.assertNotIn("adaptive", f)
                self.assertEqual(f["safety"], 50)

    def test_same_model(self):
        weights = list(range(230))
        for panel, cell, first, _, safety in shared.panels(STUDY.design):
            games, _ = shared.schedule(
                {"v14": {"weights": weights}, "reversal": None}, safety, cell, first, 8
            )
            self.assertEqual(len(games), 32)
            for g in games:
                m = g["mixed"]
                self.assertEqual((g["safety"], m["safety"]), (safety, safety))
                self.assertEqual(m["verifyEscape"], panel == shared.ESCAPE)
                self.assertEqual(
                    m.get("weights"), weights if g["candidate"] == "v14" else None
                )
                self.assertEqual(
                    (m["defender"], m["attacker"]), shared.base.pair(g["seed"])
                )

    def test_loop_detection(self):
        a, b, c = [3101, 3689], [3101, 3691], [3102, 3691]
        self.assertEqual(
            ref.movement([a] * 99), {"alternations": 0, "positionChanges": 0}
        )
        self.assertEqual(ref.movement([a, a, b, a, a, b, a, b, b])["alternations"], 1)
        self.assertEqual(ref.movement([a, b, a, b, c, a, b])["alternations"], 0)

    def test_matching_arms(self):
        rows = [
            {
                "seed": s,
                "side": side,
                "arm": a,
                "utility": 10 * int(side == (a == "v14")),
            }
            for s, side, a in product(STUDY.holdout, (0, 1), shared.ARMS)
        ]
        paired = list(shared.bootstrap(rows, STUDY))
        self.assertEqual([p["lower95"] for p in paired], [0, 0, 0])
        self.assertEqual([p["passes"] for p in paired], [False, True, True])
        with self.assertRaisesRegex(ValueError, "Missing starts"):
            shared.validate([], {}, STUDY)

    @unittest.skipUnless(
        (ref.MODEL.with_name("training.json")).exists(), "No freeze yet"
    )
    def test_reject_wrong_checkpoint(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "model.json"
            candidate = shared.read(ref.MODEL)
            candidate["weights"][0] += 0.01
            path.write_text(json.dumps(candidate))
            path.with_name("training.json").write_bytes(
                ref.MODEL.with_name("training.json").read_bytes()
            )
            path.with_name("validation.json.gz").write_bytes(
                ref.MODEL.with_name("validation.json.gz").read_bytes()
            )
            with (
                patch.object(ref, "MODEL", path),
                self.assertRaisesRegex(ValueError, "Wrong frozen"),
            ):
                ref.frozen()

    @unittest.skipUnless((ref.OUT / "study.json").exists(), "No scored ledger yet")
    def test_saved_study(self):
        report = ref.verify()
        self.assertEqual(report["starts"], 5120)
        self.assertEqual(report["mainStarts"], 3072)
        self.assertEqual(report["scheduleSHA256"], ref.SCHEDULE_SHA256)
        self.assertEqual(report["passed"], all(report["gates"].values()))
        self.assertEqual(
            report["promotable"], report["developmentEligible"] and report["passed"]
        )
