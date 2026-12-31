from unittest import TestCase
import weapon_train as train
import weapon_select as validation
import weapon_referee as ref


class Weapons(TestCase):
    def test_policy_space(self):
        self.assertEqual(
            {(p["regular"], p["special"]) for p in train.GRID[1:]},
            {(r, s) for r in train.IDS for s in (0, *train.IDS)},
        )
        self.assertEqual(train.fit()["retry"], train.PARENT["retry"])

    def test_validation(self):
        candidate = validation.select()
        self.assertEqual(
            {k: v for k, v in candidate.items() if k != "weapons"}, train.PARENT
        )

    def test_leakage(self):
        for block in (ref.MATCH[0], ref.FROZEN[0], ref.DIRECT[0]):
            with self.assertRaisesRegex(ValueError, "Candidate leakage"):
                ref.validate(
                    block, [dict(arm=ref.RIVAL, trial=0, weaponLog={"save4151": 1})]
                )

    def test_referee(self):
        result = ref.report()
        self.assertEqual(result, ref.b.parity.read(ref.FOLDER / "comparison.json"))
        self.assertEqual(result["seeds"], 416)
        self.assertEqual(result["fights"], 3200)
        self.assertEqual(result["passed"], all(result["checks"].values()))
