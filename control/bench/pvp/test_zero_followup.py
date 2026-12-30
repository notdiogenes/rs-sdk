import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import zero_curve as curve
import zero_followup as f


class ContinuationTest(unittest.TestCase):
    def test_verify(self):
        study = f.verify()
        self.assertEqual(study["extraStarts"], 23040)
        self.assertEqual(study["timeouts"], 0)

    def test_boundaries(self):
        with TemporaryDirectory() as name:
            folder = Path(name)
            for total, batch in [(768, 64), (1023, 64), (1024, 32), (1_000_064, 768)]:
                with self.assertRaisesRegex(ValueError, "64-fight"):
                    f.extend(folder, folder, total=total, batch=batch)

    def test_record_integrity(self):
        receipt = f.z.read(f.BASE / "extensions.json.gz")[0][0]

        def check():
            f.check_batch(receipt, 45000, 3_900_000_000, 768)

        check()
        start = receipt["rows"][0]
        for record, key, invalid in [
            (start, "seed", 1),
            (start["training"], "opponent", "v12"),
            (start["training"], "orders", [0] * 5),
            (start["training"], "score", -1),
            (receipt["history"][0]["members"][0], "wins", 99),
            (receipt, "ticks", 0),
        ]:
            with self.subTest(key=key):
                orig = record[key]
                record[key] = invalid
                with self.assertRaises(ValueError):
                    check()
                record[key] = orig

    def test_panel_order_and_difference(self):
        def panel(seed, stages):
            return [
                {
                    "cell": "deathmatch30",
                    "block": 0,
                    "seed": seed + j,
                    "arm": f"{stage}{i}",
                    "side": side,
                    "win": win,
                    "utility": 5 * win,
                }
                for stage, win in stages
                for j in range(128)
                for side in range(2)
                for i in range(5)
            ]

        early = panel(0, [("after", 0), ("scaled", 1)])
        late = panel(1000, [("scaled", 1), ("long", 1)])
        result = curve.contrast(early, late, "deathmatch")
        self.assertEqual(result["winPP"]["lateMinusEarly"], -100)
        self.assertEqual(result["score"]["interval"], [-1, -1])
        with self.assertRaisesRegex(ValueError, "disjoint"):
            curve.contrast(early, early, "deathmatch")
        with self.assertRaisesRegex(ValueError, "Unpaired"):
            curve.contrast(early, late[:-1], "deathmatch")
