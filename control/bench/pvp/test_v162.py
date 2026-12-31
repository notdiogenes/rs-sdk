import copy
import unittest
import numpy as np
import v162_bench as bench
import v162_referee as referee
import v162_train as trainer


class PairedTraining(unittest.TestCase):
    def setUp(self):
        self.rows = referee.read(bench.OUT / "round-1.json.gz")
        self.blocks = bench.schedule(1)

    def update(self):
        return trainer.update(bench.PARENT, self.rows, self.blocks)

    def test_only_movement_learns(self):
        parent = copy.deepcopy(bench.PARENT)
        result, stats = self.update()
        self.assertEqual(parent, bench.PARENT)
        self.assertEqual(parent["attack"], result["attack"])
        self.assertAlmostEqual(
            np.linalg.norm(np.subtract(result["motion"], parent["motion"])), 0.35
        )
        self.assertEqual(stats["starts"], stats["openings"] * bench.DRAWS)

    def test_equal_returns_give_no_update(self):
        for r in self.rows:
            r.update(score=0, win=0)
        result, stats = self.update()
        self.assertEqual(result, bench.PARENT)
        self.assertEqual(stats["mixed"], 0)

    def test_rejects_mismatched_kit(self):
        self.rows[0]["kit"] = "different"
        with self.assertRaisesRegex(ValueError, "Changed opening"):
            self.update()

    def test_rejects_missing_attempt(self):
        self.rows.pop()
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            self.update()

    def test_rejects_wrong_movement_stream(self):
        self.rows[0]["stream"] ^= 1
        with self.assertRaisesRegex(ValueError, "Invalid training pair"):
            self.update()

    def test_rejects_attack_change_before_simulation(self):
        with self.assertRaisesRegex(ValueError, "Attack weights changed"):
            bench.run([], dict(bench.PARENT, attack=[]))


class FrozenBenchmark(unittest.TestCase):
    def setUp(self):
        self.block = referee.DESIGN[0]
        self.rows = referee.read(referee.path(self.block))

    def test_referee_rejects_exploration(self):
        self.rows[0]["collect"] = True
        with self.assertRaisesRegex(ValueError, "Exploration"):
            referee.validate(self.block, self.rows)

    def test_referee_rejects_changed_position(self):
        self.rows[0]["opening"][0] += 1
        with self.assertRaisesRegex(ValueError, "Unpaired match"):
            referee.validate(self.block, self.rows)

    def test_zero_delta_for_matched_scores(self):
        for r in self.rows:
            r["score"] = 0
        for arm in bench.RIVALS:
            self.assertEqual(referee.compare(self.rows)[arm]["interval95"], [0, 0])

    def test_matched_changes_are_counted_in_candidate_direction(self):
        for r in self.rows:
            r["score"] = 0
            r["timeout"] = r["violations"] = 0
        for arm, count in ((bench.CANDIDATE, 3), (bench.CONTROL, 1)):
            rows = [r for r in self.rows if r["arm"] == arm]
            for r in (rows[:count] if arm == bench.CANDIDATE else rows[-count:]):
                r["score"] = 1
        comparison = referee.compare(self.rows)[bench.CONTROL]
        self.assertEqual(comparison["higherScore"], 3)
        self.assertEqual(comparison["lowerScore"], 1)
        self.assertEqual(comparison["equalScore"], comparison["starts"] - 4)
