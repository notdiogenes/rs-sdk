"""Check the budget-only training contract and archived states."""

import unittest

import zero_budget as b


class BudgetTrainingTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parent = b.z.read(b.prior.BASE / "training.json")["replicas"][0]
        cls.chunks = b.z.read(b.BASE / "extensions-0.json.gz")
        cls.models = {key: b.z.read(b.BASE / f"{key}.json.gz") for key in b.STAGES}

    def check(self, chunks, models=None):
        return b.check_trajectory(chunks, 0, self.parent, models or self.models)

    def test_archived_training(self):
        data = b.verify()
        self.assertEqual((data["start"], data["double"], data["quadruple"]), (7680, 15360, 30720))
        self.assertEqual(data["extraStarts"], 115200)
        self.assertEqual(data["batch"], 768)
        self.assertEqual(len(data["replicas"]), 5)
        for replica in data["replicas"]:
            self.assertEqual(len({replica[k] for k in ("plain", *b.STAGES)}), 3)

    def test_broken_history(self):
        with self.assertRaisesRegex(ValueError, "Missing training batches"):
            self.check(self.chunks[:-1])
        with self.assertRaisesRegex(ValueError, "Broken Plain"):
            self.check([self.chunks[1], *self.chunks[1:]])
        for override in ({"prayer": "practice"}, {"system": "credit"}, {"configuration": "other"}):
            with self.subTest(override=override), self.assertRaisesRegex(ValueError, "Broken Plain"):
                self.check([{**self.chunks[0], **override}, *self.chunks[1:]])

    def test_swapped_weights_at_either_checkpoint(self):
        for label in b.STAGES:
            wrong = {**self.models, label: list(reversed(self.models[label]))}
            with self.subTest(label=label), self.assertRaisesRegex(ValueError, "checkpoint mismatch"):
                self.check(self.chunks, wrong)

    def test_resume_state_must_preserve_optimizer_and_archive(self):
        state = b.z.read(b.BASE / "resume-0.json.gz")
        last = self.chunks[-1]
        for override in (
            {"optimizer": {**state["optimizer"], "t": b.START // 8}},
            {"hall": state["hall"][1:]},
            {"draws": 0},
            {"baseline": list(reversed(state["baseline"]))},
        ):
            with (
                self.subTest(field=next(iter(override))),
                self.assertRaisesRegex(ValueError, "Invalid Plain"),
            ):
                b.check_state({**state, **override}, 0, b.END, last["state"], last["checkpoint"])
