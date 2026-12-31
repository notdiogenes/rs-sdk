"""Rebuild the chosen policy and account for each previous level-22 timeout."""

import hashlib
import unittest

import stride_stable as s


class StableStride(unittest.TestCase):
    def test_selection(self):
        selected = s.select(lines=True)
        frozen = s.d.q.read(s.OUT / "model.json")
        self.assertEqual(frozen, dict(s.tune()[selected], selected=selected))
        previous = s.P["weights"]
        current = frozen["weights"]
        self.assertEqual(current[:230], previous[:230])
        edited = {
            (i - 230) // 6
            for i, (x, y) in enumerate(zip(current, previous, strict=True))
            if x != y
        }
        self.assertEqual(
            edited, {s.n.leaf(previous, r["trace"][-1]) for r in s.risks()}
        )
        for node in edited:
            self.assertEqual(previous[230 + 6 * node], -1)

    def test_records(self):
        receipt = s.d.q.read(s.OUT / "training.json")
        self.assertEqual(
            receipt["parent"],
            hashlib.sha256((s.n.OUT / "model.json").read_bytes()).hexdigest(),
        )
        for tag, metrics in receipt["metrics"].items():
            self.assertEqual(metrics, s.d.metrics(s.read(tag)))

    def test_history(self):
        def key(r):
            return (r["seed"], r["side"], r["safety"])

        cases = set(map(key, s.prior_cases()))
        replay = s.read("final")
        self.assertEqual(len(replay), 38)
        self.assertEqual(len(set(map(key, replay))), len(replay))
        self.assertFalse(any(r["timeout"] for r in replay))
        targets = [r for r in replay if key(r) in cases]
        self.assertEqual(len(targets), len(cases))
        self.assertEqual(
            [sum(r[f] for r in targets) for f in ("win", "away", "alive")], [2, 3, 5]
        )
