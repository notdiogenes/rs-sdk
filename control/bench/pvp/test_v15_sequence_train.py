import unittest

import numpy as np

import v15_sequence_train as t


class SequenceTests(unittest.TestCase):
    def test_single_assignment(self):
        arms = {"a": t.pack(*t.init()), "b": t.OLD}
        for c in ("escape30", "deathmatch22"):
            games, _ = t.schedule(c, t.START, 8, arms, True)
            keys = {
                (g["seed"], g["side"], g["candidate"], "fleet" in g["mixed"])
                for g in games
            }
            self.assertEqual(len(keys), 8 * 2 * 2 * 2)
            self.assertEqual(len(games), len(keys))
            for g in games:
                m = g["mixed"]
                self.assertEqual(
                    m.get("rivalV15"), t.OLD if g["rival"] == "v15" else None
                )
                self.assertEqual(bool(m.get("hunter")), c.startswith("escape"))
                self.assertIn("explore", m)

    def test_temporal_credit(self):
        self.assertTrue(
            np.allclose(t.advantages(1, np.zeros(4), 0.5), [0.125, 0.25, 0.5, 1])
        )
        self.assertTrue(np.allclose(t.advantages(0, np.ones(3), 1), [-1, -1, -1]))
        self.assertEqual(t.advantages(0, np.zeros(1)).tolist(), [0])

    def test_policy_gradient(self):
        g = t.categorical(
            np.eye(2),
            np.array([0, 1]),
            np.zeros((2, 2)),
            np.zeros((2, 2)),
            np.array([1.0, -1.0]),
        )
        self.assertGreater(g[0, 0], 0)
        self.assertLess(g[1, 1], 0)
        self.assertTrue(np.allclose(g.sum(axis=0), 0))

    def test_eval_only(self):
        arms = {"a": t.pack(*t.init())}
        games, _ = t.schedule("escape30", t.START, 4, arms, False)
        self.assertFalse(
            any("explore" in g["mixed"] or "development" in g["mixed"] for g in games)
        )
