from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

import elastic as e
import monolith as m


class Monolith(TestCase):
    def test_disjoint_panels(self):
        seen = set()
        for study in (24, 996):
            for rep in range(2):
                design = m.schedule(study, rep)
                groups = [(s, 20) for s in design["training"]]
                for p in design["panels"]:
                    groups.extend([(p["opening"],p["encounters"]), (p["matched"],p["count"]),
                                   (p["direct"],p["duels"])])
                for seed, count in groups:
                    keys = set(range(seed, seed+count))
                    self.assertFalse(keys & seen)
                    seen.update(keys)
        self.assertEqual(len(seen), 4*(12*20+7*(40+32+16)))
        self.assertEqual(m.GOALS, dict(practice=24*20*2*3*5, validation=14*(40*8+32*24),
                                       referee=14*16*12))

    def test_mirrored_perturbations(self):
        p = dict(arch=dict(name="mono", weights=list(range(458)), leave=[0.]*24))
        a, b, c = [m.proposals(m.initialize(p, key), 456) for key in m.ARMS]
        self.assertEqual(b, c)
        self.assertEqual(a[0]["arch"]["weights"], b[0]["arch"]["weights"])
        for i in range(5):
            x, y = [t[i]["arch"] for t in (a,b)]
            self.assertEqual(x["leave"], y["leave"])
            self.assertEqual(x["weights"][32:462:33], [0.]*14)
            self.assertEqual(bool(i), any(y["weights"][32:462:33]))
            aligned = y["weights"][:]
            aligned[32:462:33] = [0.]*14
            self.assertEqual(aligned, x["weights"])
            self.assertEqual(y["opening"], "learned")

    def test_training_counts(self):
        pool = [{}] + [dict(arch=dict(slot=i)) for i in range(15)]
        rows = [dict(actor=i, end="timeout", hp=[50, 50], healing=[0, 0])
                for i in range(15) for _ in range(40)]
        for i in (2, 8, 14):
            rows[i*40]["end"] = "win"
        winners, _ = m.select(rows, pool)
        self.assertEqual([p["arch"]["slot"] for p in winners], [2, 8, 14])
        with self.assertRaises(ValueError):
            m.select(rows[:-1], pool)

    def test_queue(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        prior = e.queue.add(root, "intent", 8)
        e.finish(root, prior, "paused")
        task = e.queue.add(root, m.KEY, 4)
        plan = e.next_plan(root, {})
        self.assertEqual((plan["number"], plan["generations"]), (task, 12))
        self.assertIsNone(e.next_plan(root, {task: True}))
        e.finish(root, task, "done", "benchmarked")
        self.assertEqual(e.next_plan(root, {})["number"], prior)

    def test_parallel_report_includes_both_seeds_in_replica_order(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        for i, started in ((2, 103.), (1, 100.)):
            m.a.write(root / f"seed-{i}/review.json", dict(
                replicate=i, generation=12, rounds=[{"label": str(i)}],
                phase="review" if i==2 else "paused", stage=None, checkpoints=[],
                timings=[dict(started=started, seconds=5., ticks=800, fights=50)]))
        result = m.merge(root, final=True)
        self.assertEqual(result["phase"], "paused")
        self.assertEqual(result["rounds"], [{"label": "1"}, {"label": "2"}])
        self.assertEqual(result["meter"], dict(ticks=1600, fights=100, seconds=8., tps=200.))
        first = root / "seed-1/review.json"
        m.a.write(first, dict(m.a.read(first), phase="review"))
        self.assertEqual(m.merge(root, final=True)["phase"], "review")
        self.assertEqual(m.merge(root, final=True, error="oops")["phase"], "failed")
