import gzip
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import tuning as t
from tuning import journal as real_journal


class Diagnostics(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.enterContext(
            patch.object(t.tempfile, "gettempdir", return_value=temp.name)
        )
        self.enterContext(patch.object(t.time, "time", return_value=500))
        self.enterContext(patch.object(t, "tune_start", return_value=300))
        self.folder = self.root / "tmp12345678"
        self.folder.mkdir(mode=0o700)
        self.save(
            self.folder / "inputs.json",
            dict(
                actors=["x"] * 9, blocks=[["arena", "deathmatch22", 4098000000, 16]] * 6
            ),
            480,
        )
        self.base = dict(
            config=None, fights=1728, seconds=100, digest="a" * 64, fps=17.28
        )
        self.fast = dict(self.base, config=[2, 1, 8], seconds=80, fps=21.6)
        self.lines = [
            "Benchmark original",
            json.dumps(self.base),
            "Benchmark (2, 1, 8)",
            json.dumps(self.fast),
            "Benchmark (3, 1, 8)",
        ]
        self.log = self.root / "tuning.log"
        self.journal = self.enterContext(patch.object(t, "journal", return_value=[]))

    def save(self, path, data, stamp):
        path.write_text(json.dumps(data))
        os.utime(path, (stamp, stamp))

    def batch(self, folder, name, n):
        dest = folder / (name + ".json.gz")
        dest.write_bytes(gzip.compress(json.dumps([{}] * n).encode()))
        os.utime(dest, (490, 490))

    def test_read_job_already_running(self):
        self.journal.return_value = [
            (310 + i, line) for i, line in enumerate(self.lines)
        ]
        self.batch(self.folder, "arena-4098000000", 288)
        scratch = self.folder / "tmpabcdefgh"
        scratch.mkdir()
        for start in (4098000000, 4098000008, 4098010000):
            self.batch(scratch, "arena-" + str(start), 144)
        (scratch / "duel-4098020000.json.gz").write_bytes(b"\x1f\x8b")
        d = t.diagnostics(self.root, True, {})
        self.assertEqual(d["number"], 3)
        self.assertEqual(d["current"], [3, 1, 8])
        self.assertEqual(d["fights"], 432)
        self.assertEqual(d["fps"], 21.6)
        self.assertEqual(d["elapsed"], 190)
        self.assertEqual(d["last"], 490)
        self.assertEqual(d["eta"], 600)
        self.assertEqual(d["rows"], [self.base, self.fast])

    def test_live_terminal_without_log(self):
        self.batch(self.folder, "duel-4098020000", 288)
        self.journal.return_value = [(100, "Benchmark original")]
        d = t.diagnostics(self.root, True, {})
        self.assertIsNone(d["number"])
        self.assertIsNone(d["eta"])
        self.assertEqual(d["fights"], 288)

    def test_completed_profile(self):
        saved = dict(
            trials=[self.base, self.fast], reference_workers=4, winner=self.fast
        )
        self.save(self.root / "tuning.json", saved, 450)
        self.log.write_text("Started 300.1\n" + "\n".join(self.lines))
        d = t.diagnostics(self.root, False, saved)
        self.assertEqual(d["status"], "complete")
        self.assertEqual(d["elapsed"], 180)
        self.assertEqual(d["total"], 2)
        self.assertEqual(d["rows"], saved["trials"])

    def test_old_winner_and_failure(self):
        saved = dict(
            trials=[self.base, self.fast], reference_workers=4, winner=self.fast
        )
        self.save(self.root / "tuning.json", saved, 250)
        self.log.write_text(
            "Started 300.2\n"
            + "\n".join(self.lines[:3])
            + "\nValueError: Combat replay mismatch for (2, 1, 8). PRIVATE"
        )
        d = t.diagnostics(self.root, False, saved)
        self.assertEqual(d["status"], "failed")
        self.assertIn("parity failed", d["error"])
        self.assertEqual(d["rows"], [self.base])
        self.assertNotIn("PRIVATE", json.dumps(d))
        self.journal.assert_not_called()

    def test_missing_and_malformed(self):
        self.assertIsNone(t.diagnostics(self.root, False, {}))
        self.journal.return_value = [
            (300, "Benchmark original"),
            (305, '{"config":'),
            (310, "RuntimeError: PRIVATE"),
        ]
        d = t.diagnostics(self.root, False, {})
        self.assertTrue(d["error"])
        self.assertNotIn("PRIVATE", json.dumps(d))
        self.assertFalse(d["rows"])
        self.assertFalse(t.trial(dict(self.base, fps=float("inf"))))
        self.assertFalse(t.trial(dict(self.base, config=[100, 1, 8])))

    def test_journal_scope_and_recent_run(self):
        records = [
            {"MESSAGE": line, "__REALTIME_TIMESTAMP": str(1000000 * (300 + i))}
            for i, line in enumerate(self.lines)
        ]
        stdout = b"\n".join(json.dumps(row).encode() for row in records)
        with patch.object(
            t.subprocess, "run", return_value=SimpleNamespace(stdout=stdout)
        ) as run:
            d = t.parse(real_journal())
            self.assertEqual(d["number"], 3)
            self.assertEqual(d["last"], 304)
            self.assertIn(t.UNIT, run.call_args.args[0])
            self.assertIn("--user", run.call_args.args[0])

    def test_ram_and_interruption(self):
        for error, match in [
            ("Insufficient available RAM for two simulator jobs.", "RAM"),
            ("Benchmark original\nKeyboardInterrupt PRIVATE", "interrupted"),
            (
                "Benchmark original\nValueError: Incomplete calibration: 5 fights",
                "Incomplete",
            ),
        ]:
            self.log.write_text("Started 300.2\n" + error)
            d = t.diagnostics(self.root, False, {})
            self.assertIn(match, d["error"])
            self.assertNotIn("PRIVATE", json.dumps(d))

    def test_ignores_symlinks_and_old_files(self):
        self.batch(self.folder, "arena-4098000000", 288)
        (self.folder / "arena-4098010000.json.gz").symlink_to(
            self.folder / "arena-4098000000.json.gz"
        )
        self.assertEqual(t.completed(self.folder)[0], 288)
        self.assertEqual(t.live_folder(495), (None, None))
        self.folder.chmod(0o755)
        self.assertEqual(t.live_folder(300), (None, None))

    def test_warm_progress(self):
        d = self.folder
        (d / "inputs.json").unlink()
        for j in range(2):
            folder = d / f"round-{j+1:02d}"
            folder.mkdir()
            seed = 4098000000 + j * 64
            self.save(
                folder / "inputs.json",
                dict(
                    actors=["x"] * 11, blocks=[["wilderness", "escape30", seed, 8]] * 8
                ),
                460 + j * 20,
            )
            for i in range(8 if j == 0 else 3):
                self.batch(folder, "wilderness-" + str(seed + 8 * i), 144)
        self.log.write_text(
            "Started 300.2\nWarm Wilderness trials 12\nBenchmark (8, 1, 8)\n"
        )
        report = t.diagnostics(self.root, True, {})
        self.assertTrue(report["warm"])
        self.assertEqual(report["fights"], 1584)
        self.assertEqual(report["total"], 12)
        row = dict(
            config=[8, 1, 8],
            rounds=2,
            fights=2304,
            seconds=48,
            warmup=9,
            ticks=360000,
            fps=48,
            digest="a" * 64,
        )
        self.assertEqual(t.trial(row)["tps"], 7500)
        self.assertIsNone(t.trial(dict(row, warmup=-1)))
        saved = dict(workload="wilderness", warm_rounds=2, trials=[row], winner=row)
        self.save(self.root / "tuning.json", saved, 490)
        done = t.diagnostics(self.root, False, saved)
        self.assertTrue(done["warm"])
        self.assertEqual(done["elapsed"], 57)
