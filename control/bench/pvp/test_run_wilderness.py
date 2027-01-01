from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import concurrent.futures as futures
import json
import run_wilderness as r
import wilderness_capacity as caps


class Runner(TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.folder = self.root / "round-01"

    def test_hardware(self):
        with patch.object(caps, "bounds", return_value=dict(cpus=12, memory_slots=14)):
            self.assertEqual(caps.capacity(), 12)
        with patch.object(caps, "bounds", return_value=dict(cpus=12, memory_slots=5)):
            self.assertEqual(caps.capacity(), 5)
        self.assertEqual({c[0] for c in r.candidates(12)}, {6, 8, 10, 12})
        self.assertTrue(all(w <= 3 for w, _, _ in r.candidates(3)))

    def test_calibration(self):
        path = self.root / "tuning.json"
        path.write_text('{"old": true}')
        with patch.object(r.w, "initial", return_value={}), patch.object(
            r.w, "checked", return_value={}
        ), patch.object(r, "capacity", return_value=12), patch.object(
            r.w, "version", return_value="v"
        ), patch.object(
            r, "trial"
        ) as trial:
            trial.side_effect = [dict(digest="a", fps=35), dict(digest="b", fps=62)]
            with self.assertRaisesRegex(ValueError, "mismatch"):
                r.tune(path, 12)
            self.assertEqual(json.loads(path.read_text()), dict(old=True))
            trial.side_effect = lambda cfg, parent: dict(
                config=cfg, digest="a", fps=cfg[0] - cfg[2] * 0.01
            )
            r.tune(path, 12)
            self.assertEqual(
                json.loads(path.read_text())["winner"]["config"], [12, 1, 1]
            )

    def test_resume_and_order(self):
        saved = []

        def fake(folder, block, pool, history):
            _, _, start, count = block
            saved.append(start)
            return [
                dict(seed=s, side=i, trial=1, rival=0)
                for s in range(start, start + count)
                for i in range(2)
            ]

        blocks = r.w.blocks(3200000000, 16, practice=True)
        with patch.object(r, "piece", fake), patch.object(
            r.futures, "ProcessPoolExecutor", futures.ThreadPoolExecutor
        ):
            args = (self.folder, blocks, [{}], dict(held=False, pairs=[[1, 0]]), 1)
            with self.assertRaises(r.a.Paused):
                with r.Scheduler(2) as runner:
                    runner.simulate(*args, stop=lambda: bool(saved))
            self.assertEqual(len(list(self.folder.glob("*.json.gz"))), 1)
            with r.Scheduler(1) as runner:
                runner.simulate(*args)
            self.assertEqual(len(saved), 12)
            for b in blocks:
                with r.gzip.open(r.a.destination(self.folder, b)) as f:
                    self.assertEqual(
                        [x["seed"] for x in json.load(f)],
                        [v for v in range(b[2], b[2] + 8) for _ in range(2)],
                    )
            with self.assertRaisesRegex(ValueError, "Changed inputs"):
                r.Scheduler(4).simulate(
                    self.folder, blocks, [{"changed": True}], args[3], 2
                )

    def test_independent_referee(self):
        with patch.object(r, "original") as default:
            r.Scheduler(1).simulate(self.root / "referee", [], [], dict(held=True), 10)
            default.assert_called_once()

    def test_lifetime(self):
        from unittest.mock import Mock

        pool = Mock()
        with r.Scheduler(2) as schedule, patch.object(r, "original") as held:
            schedule.executor = pool
            schedule.simulate(self.root / "validation", [], [], dict(held=True), 12)
            pool.shutdown.assert_called_once_with(wait=True)
            self.assertIsNone(schedule.executor)
            held.assert_called_once()

    def test_reload(self):
        import os

        if not os.environ.get("PVP_WORKER_SMOKE"):
            self.skipTest("requires built engine")
        parent = r.w.initial(self.root)
        block = ("wilderness", "escape30", r.SEED, 1)
        cases = []
        for j in range(2):
            pool = r.w.population(parent, r.SEED + 64 * j, j) + [parent]
            pairs = [(i, 9) for i in range(9)]
            name = f"round-{j+1:02d}"
            cold = r.w.play(
                self.root / "cold" / name, [block], pool, pairs, 1, lambda: False
            )
            cases.append((name, pool, cold))
        self.assertNotEqual(cases[0][2], cases[1][2])
        with r.Scheduler(1) as scheduler, patch.object(
            r.a, "simulate", scheduler.simulate
        ):
            for name, pool, cold in cases:
                warm = r.w.play(
                    self.root / name, [block], pool, pairs, 1, lambda: False
                )
                self.assertEqual(warm, cold)
