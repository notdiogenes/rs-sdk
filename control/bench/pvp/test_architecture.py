from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import elastic as e
import architecture as ar


class Architecture(TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))

    def test_separate_openings(self):
        seen = set()
        for number in (19, 995):
            seeds, matched, direct = ar.schedule(number)
            for first, n in [*((s, 16) for s in seeds), (matched, 96), (direct, 64)]:
                blocks = ar.blocks(first, n, 1)
                self.assertEqual(sum(b[1] == "escape22" for b in blocks), n//2)
                self.assertEqual(len(blocks), n)
                for block in blocks:
                    self.assertNotIn(block[2], seen)
                    seen.add(block[2])

    def test_priority_and_recovery(self):
        a = e.queue.add(self.root, "combat", 8)
        e.finish(self.root, a, "paused")
        b = e.queue.add(self.root, ar.KEY, 8)
        plan = e.next_plan(self.root, {})
        self.assertEqual((plan["number"], plan["generations"]), (b, 4))
        self.assertIsNone(e.next_plan(self.root, {b: True}))
        e.finish(self.root, b, "done", "benchmarked")
        self.assertEqual(e.next_plan(self.root, {})["number"], a)

    def test_treatment(self):
        base = ar.w.initial(self.root)
        with patch.object(ar, "Path", lambda name: Path(__file__).parent / name):
            initial = ar.initial(base)
        self.assertEqual([p["arch"]["name"] for p in initial], list(ar.ARMS))
        groups = [ar.proposals(p, 4242, 0) for p in initial]
        self.assertEqual([len(g) for g in groups], [5]*4)
        for six, every, persist, mono in zip(*groups):
            self.assertEqual(six["intent"], every["intent"])
            self.assertEqual(six["intent"], persist["intent"])
            self.assertEqual(six["combat"], every["combat"])
            self.assertEqual(six["combat"], persist["combat"])
            self.assertEqual(mono["intent"], base["intent"])
        self.assertNotEqual(groups[2][1]["arch"]["gate"], initial[2]["arch"]["gate"])
        self.assertNotEqual(groups[3][1]["arch"]["weights"], initial[3]["arch"]["weights"])
