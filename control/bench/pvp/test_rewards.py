from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

import elastic as e
import rewards as r


class Rewards(TestCase):
    def test_outcomes(self):
        for end in r.w.ref.VALUE:
            row = dict(end=end, hp=[50, 50], healing=[20, 40])
            control = 1 if end == "win" else 0 if end == "double" else -1
            self.assertEqual(r.reward(row, "control"), control)
            if end not in ("death", "win"):
                self.assertEqual([r.reward(row, arm) for arm in r.ARMS], [control]*4)
        loss = dict(end="death", hp=[0, 99], healing=[20, 0])
        self.assertEqual(r.reward(loss, "scaled"), -1)
        loss["hp"][1] = 1
        self.assertGreater(r.reward(loss, "scaled"), -.11)
        self.assertAlmostEqual(r.reward(loss, "margin"), -1-1/99)
        self.assertAlmostEqual(r.reward(loss, "supplies"), -1-21/99)
        win = dict(end="win", hp=[1, 0], healing=[0, 20])
        self.assertAlmostEqual(r.reward(win, "supplies"), 1+21/99)

    def test_budgets_and_disjoint_seeds(self):
        seen = set()
        for host in (22, 992):
            for rep in range(2):
                d = r.schedule(host, rep)
                spans = [(s, 16) for s in d["training"]]
                self.assertEqual([p["generation"] for p in d["panels"]], [0, 4, 8, 12])
                for p in d["panels"]:
                    spans.extend([(p["matched"], p["count"]), (p["direct"], p["count"]//2)])
                for start, count in spans:
                    seeds = set(range(start, start+count))
                    self.assertFalse(seen & seeds)
                    seen |= seeds
        self.assertEqual(len(seen), 4*(192+224+112))
        self.assertEqual(sum(r.GOALS.values()), 59520)

    def test_ties_and_budgets(self):
        pool = [dict(arch=i) for i in range(20)]
        rows = [dict(end="death", hp=[0, 99], healing=[0, 0], trial=i)
                for i in range(20) for _ in range(96)]
        self.assertEqual(r.select(rows, pool)[0], pool[::5])
        for i in range(4):
            rows[(i*5+2)*96].update(hp=[0, 5])
        self.assertEqual(r.select(rows, pool)[0], [pool[i] for i in (0, 7, 12, 17)])
        with self.assertRaises(ValueError):
            r.select(rows[1:], pool)

    def test_queue(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        prior = e.queue.add(root, "intent", 8)
        e.finish(root, prior, "paused")
        task = e.queue.add(root, r.KEY, 4)
        self.assertEqual(e.next_plan(root, {})["number"], task)
        self.assertIsNone(e.next_plan(root, {task: True}))
        e.finish(root, task, "done", "benchmarked")
        self.assertEqual(e.next_plan(root, {})["number"], prior)
