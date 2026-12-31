from unittest import TestCase
from unittest.mock import patch
import v164_consensus_referee as ref
from v164_consensus import b, OUT, paired, transfer, prior


class Consensus(TestCase):
    def test_no_reused_seed(self):
        with patch.object(ref, "DESIGN", ref.DESIGN + [ref.transferref.MATCH[-1]]):
            with self.assertRaisesRegex(ValueError, "overlap"):
                ref.check()

    def test_every_rival(self):
        model = b.parity.read(OUT / "model.json")
        source = b.parity.read(transfer.OUT / "model.json")
        self.assertEqual(model["heads"], source["heads"])
        self.assertEqual(model["tree"]["split"][3], source["tree"]["split"][3])
        for row in model["field"]:
            self.assertEqual(set(row["support"]), {prior.RIVAL, *b.RIVALS})
            stock = [0] * 7
            for k, x in zip(model["features"], row["context"], strict=True):
                stock[k] = x
            j = paired.context.select(stock, model["tree"])
            self.assertEqual(j, row["selected"])
            if j:
                self.assertEqual(j, row["pooled"])
                for r in row["support"].values():
                    self.assertGreater(r["delta"][j], 1.96 * r["noise"][j])
                    self.assertLessEqual(r["extraTimeouts"][j], 0)
