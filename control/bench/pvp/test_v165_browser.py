from unittest import TestCase
from v165_browser import OUT, archive, b, read, BLOCKS
from v165_weapons import report


class Browser(TestCase):
    def test_parity_coverage(self):
        record = b.parity.read(OUT / "browser-parity.json")
        for block, actual in zip(BLOCKS, record["blocks"], strict=True):
            rows = [
                r
                for r in read(archive.FOLDER / f"duel-duel-{block[2]}.json.gz")
                if r["trial"] == 1
            ]
            self.assertEqual(actual["matched"], len(rows))
            self.assertEqual(
                actual["actionDigests"], b.parity.digest([r["actions"] for r in rows])
            )

    def test_sword_cases(self):
        traces = [read(OUT / f"trace-{i}.json.gz") for i in range(2)]
        result = report(traces)
        self.assertEqual(result, b.parity.read(OUT / "weapons.json"))
        self.assertEqual(result["starts"], 72)
        for case in result["cases"]:
            self.assertEqual(case["expert"], 0)
            self.assertEqual(
                case["rejected"],
                dict(
                    accepted=False, delayed=True, present=4151, prior=1231, after=1231
                ),
            )
            self.assertEqual(case["excludedTick"] - case["whipTick"], 3)
            self.assertLessEqual(case["excludedTick"], case["swordTick"])
            self.assertTrue(case["stillPacked"])
