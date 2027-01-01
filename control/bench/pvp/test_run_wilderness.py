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
        self.assertEqual({c[0] for c in r.candidates(12)}, {8, 9, 10, 11, 12})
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
            trial.side_effect = lambda cfg, parent, count: dict(
                config=cfg, digest="a", fps=cfg[0] - cfg[2] * 0.01
            )
            r.tune(path, 12)
            self.assertEqual(
                json.loads(path.read_text())["winner"]["config"], [12, 1, 2]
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

    def test_distribution(self):
        configs = list(r.candidates(12))
        self.assertEqual(len(configs), len(set(configs)))
        self.assertEqual(configs[0], (8, 1, 8))
        for n in range(8, 13):
            for size in (2, 4):
                self.assertIn((n, 1, size), configs)
                blocks = r.w.blocks(r.SEED, 64, practice=True)
                pieces = r.distribute(blocks, size, n)
                self.assertEqual(sum(map(len, pieces.values())) % n, 0)
                for b, parts in pieces.items():
                    self.assertEqual(
                        [s for p in parts for s in range(p[2], p[2] + p[3])],
                        list(range(b[2], b[2] + 8)),
                    )
                    self.assertTrue(all(1 <= p[3] <= size for p in parts))

    def test_compact(self):
        same = [1, 2]
        games = [
            dict(mixed=dict(weights=same, rivalWeights=[2, 3], policies=same))
            for _ in range(3)
        ]
        games[-1]["mixed"]["weights"] = [1, 3]
        r.compact(games)
        self.assertEqual(games[1]["mixed"]["practiceShared"], ["weights", "policies"])
        self.assertEqual(games[2]["mixed"]["weights"], [1, 3])
        self.assertEqual(games[1]["mixed"]["rivalWeights"], [2, 3])
        self.assertEqual(games[0]["mixed"]["weights"], same)

    def test_warm_timing(self):
        calls = []

        def play(folder, design, pool, pairs, workers, stop):
            calls.append(
                (folder.name, r.a.simulate.__self__, r.a.simulate.__self__.size)
            )
            return [dict(ticks=5)] * (sum(b[3] for b in design) * len(pairs) * 2)

        p = r.w.initial(self.root)
        with patch.object(r.w, "play", play), patch.object(
            r.time, "monotonic", side_effect=[0, 50, 51, 61, 65, 75]
        ):
            report = r.trial((8, 1, 4), p)
        self.assertEqual([c[2] for c in calls], [1, 4, 4])
        self.assertEqual(len({c[1] for c in calls}), 1)
        self.assertEqual(report["warmup"], 50)
        self.assertEqual(report["seconds"], 20)
        self.assertEqual(report["fights"], 2304)
        self.assertEqual(report["tps"], 576)
