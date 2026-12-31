from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
import numpy as np
import v164_paired as train
import v164_paired_referee as ref
from v164_paired import b, OUT, read, context


class Selection(TestCase):
    def test_noisy_wins_and_timeouts(self):
        x = (0, 1, 0, 3, 1, 1, 3)

        def choose(n, timeout):
            data = [
                (i, x, np.array([0, 0, 0, 1, 0]), np.array([0, 0, 0, timeout, 0]))
                for i in range(n)
            ]
            return context.select(x, train.compile_tree(train.estimate(data)))

        self.assertEqual(choose(1, 0), 0)
        self.assertEqual(choose(20, 1), 0)
        self.assertEqual(choose(20, 0), 3)

    def test_identical_openings(self):
        rows = read(OUT / "round-0.json.gz")
        rows[0]["stock"][1] += 1
        with self.assertRaisesRegex(ValueError, "Inconsistent inventory"):
            list(train.observations(rows))

    def test_duplicate_seed(self):
        with patch.object(ref, "DESIGN", ref.DESIGN + train.schedule(0)):
            with self.assertRaisesRegex(ValueError, "Repeated seed"):
                ref.check()

    def test_executable(self):
        model = b.parity.read(OUT / "model.json")
        expected = {tuple(r["context"]): r["selected"] for r in model["contexts"]}
        for g in train.dataset():
            for s, x, _, _ in train.observations(g):
                if x:
                    self.assertEqual(
                        context.select(x, model["tree"]),
                        expected[tuple(x[k] for k in train.FEATURES)],
                    )
        self.assertEqual(context.select([40] * 7, model["tree"]), 0)
