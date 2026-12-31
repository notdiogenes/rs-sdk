from unittest import TestCase
from unittest.mock import patch

import numpy as np
import selfplay_train as t
import selfplay_referee as ref


class SelfPlay(TestCase):
    def test_parameter_exploration_is_symmetric(self):
        h = [t.INIT["policy"]]
        for i in range(t.GEN):
            pool = t.generation(h, i)
            self.assertEqual(pool[0], t.seq.policy(h[-1]))
            self.assertEqual(pool, t.generation(h, i))
            weights = [np.asarray(m["weapons"]["sequence"]["policy"]) for m in pool]
            for a, b in zip(weights[1::2], weights[2::2], strict=True):
                np.testing.assert_allclose(a + b, 2 * weights[0], atol=1e-12)

    def test_seed_overlap(self):
        ref.panel()
        with patch.object(ref, "DESIGN", t.TRAIN[0]):
            with self.assertRaisesRegex(ValueError, "Reused seed"):
                ref.panel()

    def test_reject_tampered_fights(self):
        block = t.TRAIN[0][0]
        rows = t.read(t.path(block))
        h = [t.INIT["policy"]]
        for broken in [
            rows[:-1],
            [dict(rows[0], foeIndex=999), *rows[1:]],
            [dict(rows[0], seq=[[0, "prefix"]]), *rows[1:]],
        ]:
            with patch.object(t, "read", return_value=broken):
                with self.assertRaises(ValueError):
                    t.ledger([block], t.generation(h, 0), h)

    def test_complete_both_actors(self):
        h = [t.INIT["policy"]]
        w, info = t.advance(0, h, t.generation(h, 0))
        self.assertEqual(info["games"], 1728)
        for counts in info["decisions"].values():
            self.assertTrue(min(counts) > 0)
        self.assertEqual(len(w), 7)

    def test_starting_model_is_pinned(self):
        with patch.object(t, "INIT", dict(policy=t.seq.ZERO)):
            with self.assertRaisesRegex(ValueError, "Initial weights"):
                t.train()

    def test_unchanged_controls(self):
        h = [t.INIT["policy"]] * 9
        pool = t.validation_pool(h)
        self.assertEqual(pool[0], t.PARENT)
        self.assertEqual(
            t.b.parity.digest(pool[-1]),
            t.b.parity.read(t.seq.OUT / "training.json")["candidate"],
        )

    def test_choices_cover_parent_and_all_actions(self):
        rows = [
            dict(
                seq=[[1, "select", 0], [2, "select", 7], [3, "ready", 7]],
                win=0,
                timeout=0,
                panel="duel",
            )
        ]
        self.assertEqual(t.score(rows)["selections"], [1, 0, 0, 0, 0, 0, 0, 1])

    def test_saved_referee(self):
        result = ref.report()
        self.assertEqual(result, t.b.parity.read(ref.FOLDER / "comparison.json"))
        self.assertEqual(result["seeds"], 416)
        self.assertEqual(result["fights"], 3200)
        self.assertEqual(result["passed"], all(result["checks"].values()))
        self.assertEqual(result["baseline"], t.b.parity.digest(t.PARENT))
        for side in ("incumbent", "challenger"):
            self.assertEqual(
                sum(g[side]["starts"] for g in result["kitExposure"].values()), 864
            )
