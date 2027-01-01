from pathlib import Path
import tempfile
from unittest import TestCase
import study_queue as q
import research as r


class Queue(TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.calls = []
        self.root = self.home / "research"

    def complete(self, plan):
        self.calls.append(plan["number"])
        return dict(phase="review", outcome="screened-out")

    def test_append_and_remove(self):
        q.add(self.root, "balanced", 4)
        q.add(self.root, "combat", 2)

        def execute(plan):
            if plan["number"] == 2:
                with self.assertRaises(ValueError):
                    q.remove(self.root, 2)
                q.add(self.root, "intent", 8)
                q.remove(self.root, 3)
            return self.complete(plan)

        q.drain(self.root, execute, lambda: False)
        q.drain(self.root, execute, lambda: False)
        self.assertEqual(self.calls, [2, 4])
        self.assertEqual([i["status"] for i in q.read(self.root)], ["done", "done"])

    def test_pause_and_failure(self):
        q.add(self.root, "repeat", 2)
        q.add(self.root, "intent", 4)
        q.drain(self.root, lambda p: dict(phase="paused"), lambda: False)
        self.assertEqual(q.read(self.root)[0]["status"], "paused")
        with self.assertRaises(RuntimeError):
            q.drain(self.root, lambda p: dict(phase="incomplete"), lambda: False)
        self.assertEqual(
            [i["status"] for i in q.read(self.root)], ["failed", "waiting"]
        )
        q.drain(self.root, self.complete, lambda: len(self.calls) == 1)
        self.assertEqual(self.calls, [2])
        q.drain(self.root, self.complete, lambda: False)
        self.assertEqual(self.calls, [2, 3])

    def test_isolation(self):
        parent = r.w.initial(self.home)
        for mode, changed in (("intent", "intent"), ("combat", "combat")):
            plan = dict(r.PLAN, preset=mode)
            design = r.schedule(plan)[0][0]
            self.assertEqual({z[1] for z in design}, {"escape22", "escape30"})
            policies = r.proposals(parent, design[0][2], 0, plan)
            self.assertEqual(len(policies), 9)
            for p in list(policies.values())[1:]:
                self.assertEqual({k for k in p if p[k] != parent[k]}, {changed})

    def test_transfer_pairs_and_seed_isolation(self):
        parent = r.w.initial(self.home)
        for mode, changed in (("intent-transfer", "intent"), ("combat-transfer", "combat")):
            plan = dict(r.PLAN, preset=mode, number=4)
            training, *evaluation = r.schedule(plan)
            self.assertEqual(training[::2], training[1::2])
            partitions = training[::2] + evaluation
            seeds = [
                seed
                for design in partitions
                for _, _, first, count in design
                for seed in range(first, first + count)
            ]
            self.assertEqual(len(seeds), len(set(seeds)))
            for j, design in enumerate(training[::2]):
                seed = design[0][2]
                policies = r.proposals(parent, seed, j, plan)
                self.assertEqual(len(policies), 9)
                for p in list(policies.values())[1:]:
                    self.assertEqual({k for k in p if p[k] != parent[k]}, {changed})
            task = q.add(self.root, mode, 8)
            self.assertEqual(q.read(self.root)[-1]["number"], task)
