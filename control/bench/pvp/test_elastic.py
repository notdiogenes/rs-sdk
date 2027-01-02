import time
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import elastic as e
import progress


def tiny(controller, home, source, plan, workers, size):
    n = plan["number"]
    folder = home / f"study-{n:03d}" / "round-01"
    folder.mkdir(parents=True)
    # Both studies must be live before either can complete.
    peer = home / f"study-{5 - n:03d}" / "round-01"
    for _ in range(200):
        if peer.exists():
            break
        time.sleep(0.01)
    assert peer.exists()
    history = {"held": False, "pairs": [(0, 1)], "threshold": 99}
    controller.send(
        ("batch", (folder, [("w", "22", j, 1) for j in range(4)], [], history, 4))
    )
    result = controller.recv()
    if result == "paused":
        controller.send(("end", ("paused", None)))
    elif result:
        controller.send(("error", result))
    else:
        controller.send(("end", ("review", "screened-out")))


def batch(folder, block, pool, history, size, scratch):
    time.sleep(0.025)
    e.r.w.sim.P.save(e.a.destination(folder, block), [{"ticks": 10}, {"ticks": 31}])


class Elastic(TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(TemporaryDirectory()))
        self.d = e.Dispatcher(self.home, self.home, [8, 1, 8])
        self.enterContext(
            patch.object(e, "bounds", return_value={"cpus": 3, "memory_slots": 4})
        )

    def pair(self):
        for mode in ("intent-chains", "combat-chains"):
            e.queue.add(self.home, mode, 8)

    def test_concurrent_jobs(self):
        self.pair()
        with patch.object(e, "study", tiny), patch.object(e, "perform", batch):
            self.d.run()
        self.assertEqual(self.d.meter.fights, 16)
        self.assertEqual(self.d.meter.ticks, 8 * 41)
        self.assertEqual(len(list(self.home.glob("study-*/round-01/*.json.gz"))), 8)
        self.assertTrue(
            all(task["status"] == "done" for task in e.queue.read(self.home))
        )
        self.assertFalse((self.home / "pool.json").exists())

    def test_twelve_workers_admit_three_studies(self):
        self.pair()
        e.queue.add(self.home, "joint-chains", 8)
        e.queue.add(self.home, "intent-chains", 8)
        self.d.limit = 12
        with patch.object(e, "child", return_value=(None, None)):
            self.d.claim()
        self.assertEqual(list(self.d.lanes), [2, 3, 4])
        self.assertEqual(e.queue.read(self.home)[-1]["status"], "waiting")

    def test_failure_stops_before_next_job(self):
        self.pair()
        e.queue.add(self.home, "joint-chains", 8)
        with (
            patch.object(e, "study", tiny),
            patch.object(e, "perform", side_effect=ValueError("broken worker")),
            self.assertRaisesRegex(RuntimeError, "broken worker"),
        ):
            self.d.run()
        states = [i["status"] for i in e.queue.read(self.home)]
        self.assertIn("failed", states)
        self.assertEqual(states[-1], "waiting")
        self.assertNotIn("running", states)

    def test_budget_and_feedback(self):
        for live, cpus, extra, expected in [
            (0, 12, 14, 12),
            (8, 12, 2, 10),
            (10, 12, -1, 9),
            (9, 6, 1, 6),
        ]:
            self.assertEqual(
                e.target(live, {"cpus": cpus, "memory_slots": extra}), expected
            )
        pace = e.Pace()
        self.assertEqual(pace.choose(1, 12, 0, True), 12)
        self.assertEqual(pace.choose(241, 12, 12000, True), 11)
        self.assertEqual(pace.choose(481, 12, 21000, True), 12)
        self.assertEqual(pace.choose(482, 9, 21000, True), 9)

    def test_ticks_win_even_when_fewer_fights_finish(self):
        self.pair()
        meter = self.d.meter

        def measure(now):
            return self.d.pace.choose(now, 12, meter.ticks, True)

        self.assertEqual(measure(0), 12)
        meter.add(240, 12000, 1200000)
        self.assertEqual(measure(240), 11)
        meter.add(480, 9000, 1500000)
        self.assertEqual(measure(480), 11)
        self.assertEqual(self.d.pace.last, {"limit": 11, "tps": 6250, "seconds": 240})
        meter.add(720, 9000, 1500000)
        self.assertEqual(measure(720), 10)
        meter.add(960, 16000, 1500000)
        self.assertEqual(measure(960), 11)
        self.assertEqual(self.d.pace.best, 11)

    def test_dispatcher_uses_measured_ticks(self):
        self.pair()
        original = self.d.receive
        with (
            patch.object(e, "study", tiny),
            patch.object(e, "perform", batch),
            patch.object(self.d.pace, "choose", wraps=self.d.pace.choose) as choice,
            patch.object(self.d, "receive", wraps=self.d.receive) as read,
        ):

            def every_batch():
                original()
                self.d.refresh = 0

            read.side_effect = every_batch
            self.d.run()
        self.assertEqual(choice.call_args.args[2], 328)

    def test_rate_window_and_resume(self):
        m = e.Throughput(50)
        self.assertEqual(m.rates(50), {"window": 0, "tps": 0, "fps": 0})
        m.add(60, 10, 100)
        m.add(65, 30, 300)
        self.assertEqual(m.rates(70), {"window": 20, "tps": 20, "fps": 2})
        self.assertEqual(m.rates(360), {"window": 300, "tps": 1, "fps": 0.1})
        self.assertEqual(m.rates(365), {"window": 300, "tps": 0, "fps": 0})
        self.assertEqual(m.ticks, 400)
        self.assertEqual(e.Throughput(365).rates(366)["tps"], 0)

    def test_invalid_receipt_is_rejected(self):
        with (
            patch.object(e, "perform"),
            patch.object(e.a.train, "read", return_value=[{"ticks": 1}]),
            self.assertRaises(ValueError),
        ):
            e.receipt(
                self.home,
                ("w", "22", 1, 1),
                [],
                {"pairs": [(0, 1)], "threshold": 2},
                4,
                self.home,
            )

    def test_benchmark_barrier(self):
        for mode in ("combat", "benchmark", "intent"):
            e.queue.add(self.home, mode, 2)
        first = e.next_plan(self.home, {})
        self.assertIsNone(e.next_plan(self.home, {first["number"]}))
        e.finish(self.home, first["number"], "done")
        self.assertEqual(e.next_plan(self.home, {})["preset"], "benchmark")

    def test_progress_uses_active_studies(self):
        self.pair()
        for n in (2, 3):
            e.next_plan(self.home, {2} if n == 3 else {})
            root = self.home / f"study-{n:03d}"
            e.a.write(
                root / "review.json",
                {
                    "plan": {"number": n, "generations": 8},
                    "phase": "practice",
                    "generation": 1,
                },
            )
            e.a.write(root / "round-01/result.json", {"games": 10 * n})
        e.a.write(
            self.home / "pool.json",
            {
                "updated": 999,
                "limit": 3,
                "active": {"2": 1, "3": 2},
                "tps": 7250,
                "fps": 40.5,
                "window": 244,
                "probe": {"limit": 3, "tps": 7400, "seconds": 240},
            },
        )
        data = progress.research_snapshot(self.home, 1000)
        self.assertEqual(data["plan"]["number"], 2)
        self.assertEqual(data["pool"]["tps"], 7250)
        self.assertEqual(data["pool"]["fps"], 40.5)
        self.assertEqual(data["pool"]["window"], 244)
        self.assertEqual(data["pool"]["probe"]["tps"], 7400)
        self.assertEqual(data["pool"]["studies"]["3"]["fights"], 30)
        self.assertNotIn("pool", progress.research_snapshot(self.home, 1040))

    def test_two_seed_lanes_share_one_job(self):
        task = e.queue.add(self.home, "monolith", 2)
        with patch.object(e.monolith, "prepare", return_value=()), patch.object(
            e, "child", return_value=(None, None)
        ):
            self.d.limit = 12
            self.d.claim()
            self.assertEqual(list(self.d.lanes), [(task, 1), (task, 2)])
            self.assertEqual(len(e.queue.read(self.home)), 1)
            self.assertIsNone(e.next_plan(self.home, self.d.lanes))
            e.queue.add(self.home, "intent", 2)
            self.assertIsNone(e.next_plan(self.home, self.d.lanes))
            second = e.queue.add(self.home, "monolith", 2)
            self.assertEqual(e.next_plan(self.home, self.d.lanes)["number"], second)

    def test_monolith_controller_failure_drains_sibling(self):
        task = e.queue.add(self.home, "monolith", 4)
        def fail(pipe, home, source, plan, workers, size, replica, prepared):
            if replica == 1:
                pipe.send(("error", "invalid generation"))
            else:
                pipe.send(("end", ("paused", None)))
        with patch.object(e.monolith, "prepare", return_value=()), patch.object(
            e, "study", fail
        ), self.assertRaisesRegex(RuntimeError, "invalid generation"):
            self.d.run()
        self.assertTrue(self.d.stop.exists())
        self.assertEqual(e.queue.read(self.home)[0]["status"], "failed")
        self.assertFalse(self.d.lanes)
