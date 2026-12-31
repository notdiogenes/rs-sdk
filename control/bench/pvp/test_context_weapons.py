from unittest import TestCase
from unittest.mock import patch
import context_referee as ref
import context_confirm as confirm
import context_train as train
import context_followup as later
import context_maul as diag


class Contextual(TestCase):
    def test_maul(self):
        results = diag.run(False)
        self.assertEqual(results, train.b.parity.read(train.OUT / "maul.json"))
        self.assertEqual(len(results), 8)
        self.assertTrue(all(r["wornTicks"] for r in results))
        self.assertGreater(
            train.b.parity.read(train.OUT / "training.json")["probes"][7]["energyUse"][
                "4153"
            ],
            0,
        )

    def test_prefix(self):
        with patch.object(
            later, "records", return_value=[[{"prefix": [1]}, {"prefix": [2]}]]
        ):
            with self.assertRaisesRegex(ValueError, "intervention"):
                later.later_rows()

    def test_disjoint(self):
        with patch.object(confirm, "DESIGN", ref.DESIGN):
            with self.assertRaisesRegex(ValueError, "Reused"):
                confirm.panel()

    def test_both_panels(self):
        for module in (ref, confirm):
            result = module.report()
            self.assertEqual(
                result, train.b.parity.read(module.FOLDER / "comparison.json")
            )
            self.assertEqual(result["seeds"], 416)
            self.assertEqual(result["fights"], 3200)
            self.assertEqual(result["passed"], all(result["checks"].values()))
