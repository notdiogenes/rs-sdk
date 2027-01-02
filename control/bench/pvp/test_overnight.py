from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import elastic as e
import overnight as n
import monolith as m


class Overnight(TestCase):
    def test_schedule(self):
        seen = set()
        for study in (25, 26, 996):
            for rep in range(4):
                design = n.schedule(study, rep)
                self.assertEqual(len(design["training"]), 64)
                groups = [(seed+k, 30) for seed in design["training"] for k in (0,40,80)]
                self.assertEqual([p["generation"] for p in design["panels"]], list(range(0,65,8)))
                for p in design["panels"]:
                    groups.extend([(p["opening"], p["encounters"]), (p["matched"],p["count"]),
                                   (p["direct"],p["duels"])])
                for seed, count in groups:
                    keys = set(range(seed, seed+count))
                    self.assertFalse(keys & seen)
                    seen.update(keys)
        self.assertEqual(n.GOALS, dict(practice=4*64*15*120, validation=48*(40*8+32*24),
                                      referee=48*16*12))

    def test_preference(self):
        p = dict(arch=dict(name="mono", weights=[0.]*458, leave=[0.]*24))
        start = m.initialize(p, "supplies-first")
        bias = n.prefer_freeze(start)
        for x,y in zip(m.proposals(start, 7), m.proposals(bias, 7), strict=True):
            self.assertEqual(y["arch"]["opening"], "learned")
            self.assertEqual([j for j,(a,b) in enumerate(zip(x["arch"]["weights"],
                                                            y["arch"]["weights"])) if a != b], [164])
        self.assertNotEqual(m.proposals(bias, 7)[2]["arch"]["weights"][164], 2.)

    def test_selection(self):
        pool = [dict(arch=dict(slot=i)) for i in range(15)]
        rows = []
        for i in range(15):
            for j in range(120):
                row = dict(actor=i, end="win" if j==0 and i in (0,8,14) else "timeout",
                           hp=[50,50], healing=[0,0])
                if i<5 or j<60:
                    row.update(scene=dict(kind=m.en.SCENES[j%5]), first="wait", firstHeld=None,
                               early=False, requested=None, available=True)
                rows.append(row)
        winners, results = n.select(rows, pool)
        self.assertEqual([p["arch"]["slot"] for p in winners], [0,8,14])
        self.assertEqual([results[arm]["opening"]["n"] for arm in n.ARMS], [120,60,60])
        with self.assertRaises(ValueError):
            n.select(rows[:-1], pool)
        rows[0]["scene"]["kind"] = m.en.SCENES[1]
        with self.assertRaises(ValueError):
            n.select(rows, pool)

    def test_exclusive(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        prior = e.queue.add(root, "combat", 8)
        e.finish(root, prior, "paused")
        task = e.queue.add(root, n.KEY, 4)
        plan = e.next_plan(root, {})
        self.assertEqual((plan["number"], plan["generations"]), (task, 64))
        self.assertIsNone(e.next_plan(root, {(task, 3): True}))

    def test_finish_parks_older_work(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        old = e.queue.add(root, "combat", 8)
        e.finish(root, old, "paused")
        job = e.queue.add(root, n.KEY, 4)

        def complete(pipe, home, source, plan, workers, size, rep, prepared):
            m.a.write(home / f"study-{job:03d}/seed-{rep}/review.json",
                      dict(replicate=rep, generation=64, phase="review",
                           rounds=[], checkpoints=[], timings=[]))
            pipe.send(("end", ("review", "benchmarked")))

        with patch.object(e, "bounds", return_value=dict(cpus=4, memory_slots=4)), \
                patch.object(e, "study", complete), patch.object(m, "prepare", return_value=()):
            d = e.Dispatcher(root, root, [4,1,4])
            d.run()
        self.assertEqual([j["status"] for j in e.queue.read(root)], ["done", "paused"])
        self.assertEqual(len(m.a.read(root/f"study-{job:03d}/review.json")["lineages"]), 4)
        self.assertTrue(d.stop.exists())
