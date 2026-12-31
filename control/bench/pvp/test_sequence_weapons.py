from unittest import TestCase
from unittest.mock import patch
import sequence_referee as ref
import sequence_train as s


class WeaponSequences(TestCase):
    def test_learned_states(self):
        for i in range(2):
            data = s.overview(i)
            self.assertTrue(all(data["ready"]))
            self.assertEqual([len(b) for b in data["bins"]], [5, 5, 4, 3])
            self.assertEqual(data["fights"], data["branches"] * 8)

    def test_short_and_long_credit(self):
        r = dict(
            seq=[[8, "branch"]],
            win=0,
            observed=[
                [8, 0, 0, 32, 0],
                [9, 0, 0, 15, 10],
                [20, 0, 0, 2, 0],
                [21, 0, 0, 0, 12],
            ],
        )
        self.assertEqual(s.outcome(r), 7 / 198)
        self.assertEqual(s.outcome(dict(r, win=1)), 1 + 7 / 198)

    def test_no_seed_reuse(self):
        with patch.object(ref, "DESIGN", s.VALID):
            with self.assertRaisesRegex(ValueError, "Reused seeds"):
                ref.panel()

    def test_rolls_separate_from_requests(self):
        rows = [
            dict(
                sent=[[1, "button", 4153], [3, "button", 4153]],
                observed=[[1, 4153, 1000, 0, 0], [2, 4153, 500, 0, 0]],
                specialRolls=[[4153, dict(accurate=True, damage=16)]],
            )
        ]
        counts = s.execution(rows)["4153"]
        self.assertEqual(
            [counts[k] for k in ("button", "spends", "rolls", "rolledDamage")],
            [2, 1, 1, 16],
        )

    def test_referee(self):
        result = ref.report()
        self.assertEqual(result, s.b.parity.read(ref.FOLDER / "comparison.json"))
        self.assertEqual(result["seeds"], 416)
        self.assertEqual(result["fights"], 3200)
        self.assertEqual(result["passed"], all(result["checks"].values()))
