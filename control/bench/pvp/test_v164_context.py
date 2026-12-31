import unittest
from copy import deepcopy
import v164_context as learn
import v164_context_referee as ref
from v164_context import OUT, b, read


class Context(unittest.TestCase):
    def test_inventory_match(self):
        rows = read(OUT / "batch-0.json.gz")
        x, y = learn.paired(rows, 5)
        self.assertEqual(x.shape, (64, 7))
        self.assertEqual(y.shape, (64, 5))
        broken = deepcopy(rows)
        broken[0]["stock"][3] += 1
        with self.assertRaisesRegex(ValueError, "Opening mismatch"):
            learn.paired(broken, 5)

    def test_policy_choice(self):
        model = b.parity.read(OUT / "model.json")
        seen = 0
        with ref.context():
            for block in ref.MATCH:
                for r in read(ref.observer.path(block)):
                    if not r["trial"]:
                        self.assertNotIn("expert", r)
                        continue
                    self.assertEqual(
                        r["expert"], learn.select(r["stock"], model["tree"])
                    )
                    if r["expert"] == 0:
                        self.assertEqual(r["revised"], 0)
                    seen += 1
        self.assertEqual(seen, 1152)
