"""Check practice-only staging and the worker's completion signal."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless
from unittest.mock import patch

import speed
import wilderness as w
import wilderness_speed as fast


class PracticeWorker(TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.parent = w.initial(self.root)
        self.stage = self.root / "cycle-000000"

    def staged(self, name):
        folder = self.stage / name / "worker"
        folder.mkdir(parents=True)
        model = self.parent
        w.sim.stage(
            folder,
            [
                dict(
                    w.a.seq.policy(model["combat"]),
                    w=model["w"],
                    spells=model["spells"],
                )
            ],
        )
        return folder

    def test_stages(self):
        for name in ("validation", "referee", "round-01"):
            with self.subTest(name=name):
                root = self.staged(name)
                src = root / "server/engine/src"
                original = src.resolve()
                runner = Path("engine/script/ScriptRunner.ts")
                before = (original / runner).read_bytes()
                speed.enable_streams(root)
                enabled = name == "round-01"
                self.assertEqual((root / "practice-ready").exists(), enabled)
                self.assertFalse((root.parent / "practice-optimized").exists())
                self.assertEqual(src.is_symlink(), not enabled)
                self.assertEqual((original / runner).read_bytes(), before)
                self.assertEqual(
                    (src / runner).read_text().count("case ScriptOpcode.")
                    - before.count(b"case ScriptOpcode."),
                    15 if enabled else 0,
                )
                kit = root / w.sim.P.LOCK / "combat-loadout.ts"
                self.assertEqual("calculateSupplies" in kit.read_text(), enabled)

    def test_unreviewed_handler_falls_back(self):
        root = self.staged("round-01")
        with patch.dict(fast.SOURCES, {"handlers/CoreOps.ts": "changed"}):
            speed.enable_streams(root)
        self.assertTrue((root / "server/engine/src").is_symlink())
        self.assertFalse((root / "practice-ready").exists())
        self.assertNotIn(
            "cachedSupplies", (root / w.sim.P.LOCK / "combat-loadout.ts").read_text()
        )

    @skipUnless(os.environ.get("PVP_WORKER_SMOKE"), "requires built engine")
    def test_completed_batch_is_reported(self):
        path = self.stage / "round-01"
        rows = w.play(
            path,
            [("wilderness", "escape30", 3200000000, 1)],
            [self.parent],
            [(0, 0)],
            1,
            lambda: False,
        )
        self.assertEqual({r["side"] for r in rows}, {0, 1})
        self.assertTrue((path / "practice-optimized").is_file())
