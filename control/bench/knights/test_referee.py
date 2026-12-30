import unittest

from referee import pool, score


class RefereeTest(unittest.TestCase):
    def test_withdraw_redeposit_is_not_income_or_a_return(self):
        ledger = [
            [2, 0, 0, 8, 1000, 0],
            [4, 50, 0, 7, 1000, 0],
            [5, 0, 50, 7, 1000, 1],
            [6, 50, 0, 7, 1000, 1],
            [7, 0, 50, 7, 1000, 1],
            [8, 0, 50, 8, 999, 0],
        ]
        row = {"food": 8, "heldGP": 0, "bankGP": 50, "sharks": 1}
        facts = score(ledger, row)
        self.assertEqual(
            (facts["completed"], facts["newDeposits"], facts["withdrawals"]), (0, 1, 1)
        )
        ledger.extend([[9, 50, 50, 8, 999, 0], [11, 100, 50, 8, 999, 0]])
        row["heldGP"] = 100
        self.assertEqual(score(ledger, row)["returnGaps"], [4])
        row["bankGP"] = 51
        with self.assertRaises(AssertionError):
            score(ledger, row)

    def test_rates_weighted_by_ticks(self):
        def row(ticks, gp):
            return {
                "ticks": ticks,
                "bankGP": gp,
                "savedGP": gp,
                "heldGP": 0,
                "xp": 0,
                "sharks": 0,
                "wins": 0,
                "stuns": 0,
                "deaths": 0,
                "visits": 0,
                "withdrawals": 0,
                "newDeposits": 0,
                "completed": 0,
                "late": 0,
            }

        self.assertEqual(pool([row(100, 100), row(800, 0)])["bankGPPerHour"], 1000)
