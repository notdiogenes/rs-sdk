"""Cross-check the expanded selector against both source pools."""

from unittest import TestCase
from unittest.mock import patch
import v164_intent as train
import v164_intent_referee as ref
from v164_intent import b, OUT, read, context, SOURCE


class Intent(TestCase):
    def test_seed_reuse(self):
        for start in (3921000000, 3922070000, 3910000000):
            with patch.object(ref, "DESIGN", ref.DESIGN + [("duel", "duel", start, 1)]):
                with self.assertRaisesRegex(ValueError, "overlap"):
                    ref.check()

    def test_field_policy(self):
        model = b.parity.read(OUT / "model.json")
        self.assertEqual(model["heads"][: len(SOURCE["heads"])], SOURCE["heads"])
        self.assertEqual(model["tree"]["split"][:3], [0, 0, SOURCE["tree"]])

    def test_duel_routing(self):
        model = b.parity.read(OUT / "model.json")
        choices = {tuple(r["context"]): r["selected"] for r in model["duel"]}
        pool = train.candidates()
        for i in range(104, 108):
            for r in read(OUT / f"round-{i}.json.gz"):
                x = r["stock"]
                j = context.select(x, model["tree"])
                k = choices[tuple(x[f] for f in model["selected"]["features"])]
                self.assertEqual(model["heads"][j], pool[k]["cf"] or None)
                if j:
                    self.assertEqual(len(model["heads"][j]["w"]), 210)

    def test_failed_candidate_cannot_ship(self):
        from v164_qualify import checkpoint

        failed = b.parity.read(ref.prev.FOLDER / "comparison.json")
        with self.assertRaisesRegex(ValueError, "checks failed"):
            checkpoint(failed, {})
        failed["passed"] = True
        failed["checks"]["duel"] = True
        with self.assertRaisesRegex(ValueError, "checks failed"):
            checkpoint(failed, {})
