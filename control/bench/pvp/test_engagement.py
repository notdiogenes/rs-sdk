from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

import elastic as e
import engagement as en


class Engagement(TestCase):
    def test_balance_and_disjoint_seeds(self):
        seen = set()
        for task in (23, 991):
            for rep in range(2):
                schedule = en.schedule(task, rep)
                groups = [(s, 10, 1) for s in schedule["training"]]
                groups.extend((d["matched"], d["count"], 2) for d in schedule["panels"])
                for start, size, chunk in groups:
                    counts = Counter()
                    for _, cell, seed, length in en.blocks(start, size, chunk):
                        for k in range(seed, seed+length):
                            self.assertNotIn(k, seen)
                            seen.add(k)
                            counts[cell, en.scene(k)["kind"]] += 1
                    self.assertEqual(len(counts), 10)
                    self.assertEqual(set(counts.values()), {size // 10})
        self.assertEqual(len(seen), 1600)
        self.assertEqual(en.GOALS, {"practice": 24*10*2*60, "validation": 6*40*2*13,
                                    "referee": 2*160*2*21})
        for invalid in (0, True, 1000):
            with self.assertRaises(ValueError):
                en.schedule(invalid, 0)

    def test_perspective(self):
        for target, actor in (("win", "death"), ("death", "win"), ("escape", "opponentEscape"),
                              ("opponentEscape", "escape"), ("mutual", "mutual"),
                              ("double", "double"), ("timeout", "timeout")):
            raw = dict(rival=3, end=target, hp=[10, 30], healing=[1, 2])
            row = en.as_attacker(raw)
            self.assertEqual((row["actor"], row["end"], row["hp"], row["healing"]),
                             (2, actor, [30, 10], [2, 1]))
            self.assertEqual(raw["end"], target)

    def test_equal_budgets_and_independent_selection(self):
        pool = [{}]+[dict(arch=dict(opening=o, slot=j)) for _,o in en.CELLS for j in range(5)]
        rows = [dict(actor=i, end="timeout", hp=[50, 50], healing=[0, 0])
                for i in range(60) for _ in range(20)]
        for ix in range(12):
            rows[20*(ix*5+ix%5)]["end"] = "win"
        winners, summary = en.select(rows, pool)
        self.assertEqual(len(summary), 12)
        self.assertEqual([p["arch"]["slot"] for p in winners], [i%5 for i in range(12)])
        with self.assertRaises(ValueError):
            en.select(rows[:-1], pool)

    def test_opener_is_not_a_reward(self):
        for reward in en.rw.ARMS:
            row = dict(end="opponentEscape", hp=[99, 99], healing=[20, 20])
            self.assertEqual(en.rw.reward(dict(row, first=1592, firstHeld=1), reward),
                             en.rw.reward(dict(row, first="wait"), reward))

    def test_queue(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        prior = e.queue.add(root, "intent", 8)
        e.finish(root, prior, "paused")
        task = e.queue.add(root, en.KEY, 4)
        plan = e.next_plan(root, {})
        self.assertEqual((plan["number"], plan["generations"]), (task, 12))
        self.assertIsNone(e.next_plan(root, {task: True}))
        e.finish(root, task, "done", "benchmarked")
        self.assertEqual(e.next_plan(root, {})["number"], prior)

    def test_only_freeze_in_range(self):
        for fallback in ("wait", "walk", 12871):
            en.verify_offense(fallback, False)
            with self.assertRaises(ValueError):
                en.verify_offense(fallback, True)
        for attack in ("attack", 1160):
            en.verify_offense(attack, True)
