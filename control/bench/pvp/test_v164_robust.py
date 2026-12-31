from unittest import TestCase
from unittest.mock import patch
import v164_robust as train
import v164_robust_referee as ref
from v164_robust import b, OUT, context, SOURCE


class Robust(TestCase):
    def test_distinct_partitions(self):
        for block in [ref.previous.MATCH[-1], ("duel", "duel", 3923030047, 1)]:
            with patch.object(ref, "DESIGN", ref.DESIGN + [block]):
                with self.assertRaisesRegex(ValueError, "overlap"):
                    ref.check()

    def test_cross_distribution_decisions(self):
        policy = b.parity.read(OUT / "model.json")
        self.assertEqual(policy["tree"]["split"][:3], [0, 0, SOURCE["tree"]])
        for r in policy["duel"]:
            stock = [0] * 7
            for f, x in zip(train.FEATURES, r["context"], strict=True):
                stock[f] = x
            j = r["selected"]
            slot = context.select(stock, policy["tree"])
            self.assertEqual(slot, j + len(SOURCE["heads"]) - 1 if j else 0)
            if j:
                for d in r["domains"]:
                    self.assertGreater(d["delta"][j], 1.96 * d["noise"][j])
                    self.assertLessEqual(d["extraTimeouts"][j], 0)
