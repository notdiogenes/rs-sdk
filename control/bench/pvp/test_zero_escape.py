import unittest
from unittest.mock import patch

import zero_escape as study


class DecisionTests(unittest.TestCase):
    def setUp(self):
        self.history = study.z.read(study.history.BASE / "qualification.json")
        self.arena = {
            "actors": self.history["actors"],
            "seeds": 1024,
            "starts": 20480,
            "ticks": 1,
            "timeouts": 0,
            "deathmatch": study.z.digest(study.z.TIMED["deathmatch"]),
            "decisions": {
                k: dict.fromkeys(("passed", "majority", "improved", "noTimeout"), True)
                for k in study.CANDIDATES
            },
        }
        self.effects = [
            {"panel": k, "reference": "blue", "candidate": "red", "low": -2, "high": -1}
            for k in ("all", "distinct", "duel")
        ]

    def verdict(self):
        return study.decide(self.arena, self.history, self.effects)

    def test_qualified_is_not_always_the_leader(self):
        self.assertEqual(self.verdict()["clearLeader"], "blue")
        self.effects[-1]["high"] = 0
        result = self.verdict()
        self.assertIsNone(result["clearLeader"])
        self.assertEqual(result["escapeQualified"], ["blue"])
        self.assertEqual(result["starts"], 27200)
        self.assertCountEqual(result["failedChecks"]["red"], ["escape30/score", "escape22/score"])
        with patch.dict(self.arena["decisions"]["blue"], majority=False, passed=False):
            self.assertFalse(self.verdict()["escapeQualified"])

    def test_requires_all_three_intervals_and_unchanged_deathmatch(self):
        with patch.dict(self.arena, deathmatch="other"), self.assertRaisesRegex(ValueError, "mismatch"):
            self.verdict()
        self.effects.pop()
        with self.assertRaisesRegex(ValueError, "Missing"):
            self.verdict()

    def test_failed_historical_score_overrides_duel(self):
        for row in self.effects:
            row.update(low=1, high=2)
        self.assertIsNone(self.verdict()["clearLeader"])
        self.assertEqual(self.verdict()["escapeQualified"], ["blue"])
