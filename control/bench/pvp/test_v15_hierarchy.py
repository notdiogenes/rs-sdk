import unittest

import numpy as np

import v15_hierarchy as h
import v15_hierarchy_referee as ref


class Discovery(unittest.TestCase):
    def test_anonymous_transition_clusters(self):
        changes = np.repeat(np.eye(3, 10), 10, axis=0)
        # Jitter avoids identical initial centroids.
        changes += np.random.default_rng(8).normal(0, 0.001, size=changes.shape)
        goals = h.discover(changes)
        self.assertEqual(goals, h.discover(changes.copy()))
        self.assertEqual(sum(goals["counts"]), len(changes))
        self.assertTrue(min(goals["counts"]) > 0)

    def test_deltas_exclude_actions(self):
        trace = [[0.0] * 90 for _ in range(49)]
        for j, t in enumerate(trace):
            t[3 + 56 + 8 * ((j // 24) % 3)] = 1
            t[5] = 1 - j / 100
        _, modes, d = h.segments(trace)
        np.testing.assert_array_equal(modes, [0, 1, 2])
        np.testing.assert_allclose(d[:, 0], [-0.24, -0.24])
        for t in trace:
            t[:3] = [6, -1, 5]
            t[3 + 17] = 1
            t[3 + 44] = 1
        np.testing.assert_array_equal(h.segments(trace)[2], d)
        self.assertEqual(len(h.segments(trace[:-1])[2]), 1)
        self.assertEqual(len(h.segments([])[2]), 0)

    def test_parent_weights(self):
        parent = ref.read(h.SOURCE)["step8"]
        initial = h.initialize()["step0"]
        self.assertEqual(initial[:-2], parent[:-1])
        self.assertEqual(initial[-2:], [24, parent[-1]])


class Records(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models, cls.rows, cls.report = ref.audit()

    def test_assignments(self):
        results = ref.alignment(self.rows, self.report)
        self.assertEqual(len(results), 8)
        self.assertEqual(results[0]["total"], sum(self.report["goals"]["counts"]))
        for i in range(1, 9):
            before = self.models[f"step{i - 1}"]
            after = self.models[f"step{i}"]
            self.assertNotEqual(before[290:1570], after[290:1570])
            self.assertNotEqual(before[1570:-2], after[1570:-2])

    def test_disjoint(self):
        fresh = {r["seed"] for r in self.rows if "archive" not in r}
        for leak in (ref.FIRST, ref.MONITOR[0][1], ref.replay.FIRST, ref.prior.FIRST):
            with self.assertRaises(ValueError):
                ref.check_seeds(fresh - {min(fresh)} | {leak})

    def test_fixed_replay(self):
        def keys(rows):
            return [
                (r["step"], r["archive"], ref.replay.opening(r), r["branch"])
                for r in rows
                if "archive" in r
            ]

        previous = ref.unpack(h.SOURCE.parent / "starts.json.gz")
        self.assertEqual(keys(previous), keys(self.rows))

    def test_qualification(self):
        rows = ref.unpack(ref.OUT / "starts.json.gz")
        report = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(len(rows), 7168)
        self.assertEqual(report["model"], self.report["model"])
        pairs = {}
        for r in rows:
            key = (
                r["trial"],
                r["kit"],
                r["seed"],
                r["side"],
                r["venue"],
                r["role"],
                r.get("depth"),
            )
            fixture = (r["gear"], r["start"])
            self.assertEqual(pairs.setdefault(key, fixture), fixture)
        for reference, name in (
            ("parent", "vsParent"),
            ("step0", "vsInitialHierarchy"),
        ):
            part = ref.replay.subset(rows, reference, "step8")
            ref.prev.validate(part, ref.DESIGN)
            self.assertEqual(ref.prev.pooled(part), report[name])

    def test_monitor(self):
        rows = ref.unpack(ref.OUT / "monitor.json.gz")
        report = ref.read(ref.OUT / "retention.json")
        self.assertEqual(len(rows), 1280)
        for key, value in ref.retention(rows, self.models).items():
            self.assertEqual(value, report[key])
        rows[33]["stream"] = None
        with self.assertRaises(ValueError):
            ref.retention(rows, self.models)


if __name__ == "__main__":
    unittest.main()
