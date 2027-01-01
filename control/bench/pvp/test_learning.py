from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

import elastic as e
import learning as l


class Learning(TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))

    def test_disjoint(self):
        seen = set()
        for host in (20, 994):
            for rep in range(2):
                d = l.schedule(host, rep)
                self.assertEqual(len(d["training"]), 12)
                panels = [(s, 16) for s in [d["teacher"], *d["training"]]]
                for p in d["panels"]:
                    panels.extend([(p["matched"], p["count"]), (p["direct"], p["count"]//2)])
                for seed, n in panels:
                    starts = set(range(seed, seed+n))
                    self.assertFalse(seen & starts)
                    seen |= starts

    def test_queue(self):
        old = e.queue.add(self.root, "combat", 8)
        e.finish(self.root, old, "paused")
        new = e.queue.add(self.root, l.KEY, 4)
        plan = e.next_plan(self.root, {})
        self.assertEqual((plan["number"], plan["generations"]), (new, 12))
        self.assertIsNone(e.next_plan(self.root, {new: True}))
        e.finish(self.root, new, "done", "benchmarked")
        self.assertEqual(e.next_plan(self.root, {})["number"], old)

    def test_student(self):
        base = l.w.initial(self.root)
        def init(action, seed):
            lesson = [1]+[0]*31+[action]+[0]*32
            return l.initialize(base, seed, [dict(lesson=[lesson])])[0]
        players = init(1, 22)
        other = init(2, 22)
        self.assertEqual(players[0], other[0])
        self.assertEqual(players[2], other[2])
        self.assertNotEqual(players[1], other[1])
        self.assertNotEqual(players[0], init(1, 23)[0])
        for g in range(12):
            for p in players:
                options = l.candidates(p, 222+g, g)
                self.assertEqual(len(options), 5)
                self.assertEqual(options[0], p)
                self.assertEqual(len(set(map(l.a.checkpoint_id, options))), 5)
