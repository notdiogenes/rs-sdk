from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import continuation as c
import elastic as e


def score(win, death, escape=0, double=0, timeout=0):
    return dict(games=96, outcomes=locals())


class Continuation(TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))

    def test_separation(self):
        parent = score(10, 15)
        self.assertEqual(c.select([parent, score(9, 0, 80)]), 0)
        self.assertEqual(c.select([parent, score(20, 16), score(16, 15, double=1)]), 0)
        self.assertEqual(c.select([parent, score(10, 15, 60), score(10, 15)]), 0)
        self.assertEqual(c.select([parent, score(10, 2), score(11, 15, timeout=2), score(11, 15)]), 3)
        with self.assertRaises(ValueError):
            c.select([parent, dict(parent, games=95)])

    def test_replay_and_archive(self):
        policy, method = c.start({}, self.root, 993)
        self.assertEqual(method, "replay")
        self.assertEqual(c.a.checkpoint_id(policy["arch"]), c.POLICY)
        folder = self.root/"study-020"
        folder.mkdir()
        c.a.write(folder/"2-12.json", [{}, policy])
        with self.assertRaises(ValueError):
            c.start({}, self.root/"study-021", 21)
        with patch.object(c, "CHECKPOINT", c.a.checkpoint_id(policy)):
            self.assertEqual(c.start({}, self.root/"study-021", 21)[0], policy)

    def test_seeds(self):
        seen = set()
        for number in (21, 993):
            d = c.schedule(number)
            self.assertEqual(len(d["training"]), 12)
            spans = [(s, 16) for s in d["training"]]
            for p in d["panels"]:
                spans.extend([(p["matched"], p["count"]), (p["direct"], p["duels"])])
            for start, count in spans:
                starts = set(range(start, start+count))
                self.assertFalse(seen & starts)
                seen |= starts
        self.assertEqual(len(seen), 1856)

    def test_queue(self):
        prior = e.queue.add(self.root, "intent", 8)
        e.finish(self.root, prior, "paused")
        task = e.queue.add(self.root, c.KEY, 4)
        plan = e.next_plan(self.root, {})
        self.assertEqual((plan["number"], plan["generations"]), (task, 12))
        self.assertIsNone(e.next_plan(self.root, {task: True}))
        e.finish(self.root, task, "done", "benchmarked")
        self.assertEqual(e.next_plan(self.root, {})["number"], prior)
