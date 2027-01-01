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
    (folder / str(block[2])).touch()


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
        self.assertEqual(self.d.finished, 16)
        self.assertEqual(len(list(self.home.glob("study-*/round-01/?"))), 8)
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
            {"updated": 999, "limit": 3, "active": {"2": 1, "3": 2}},
        )
        data = progress.research_snapshot(self.home, 1000)
        self.assertEqual(data["plan"]["number"], 2)
        self.assertEqual(data["pool"]["studies"]["3"]["fights"], 30)
        self.assertNotIn("pool", progress.research_snapshot(self.home, 1040))
