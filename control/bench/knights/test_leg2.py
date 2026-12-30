import unittest

from leg2.report import replenished


class TestSupply(unittest.TestCase):
    start = (2, 100, 0, 0, 1000, 0)
    bank = (10, 0, 100, 0, 1000, 1)
    take = (11, 0, 100, 5, 995, 1)
    leave = (12, 0, 100, 5, 995, 0)
    earn = (15, 50, 100, 5, 995, 0)

    def test_requires_return(self):
        records = [self.start, self.bank, self.take, self.leave]
        self.assertEqual(replenished(records), [])
        self.assertEqual(
            replenished([*records, self.earn, [18, 100, 100, 5, 995, 0]]), [15]
        )

    def test_same_visit(self):
        self.assertEqual(
            replenished(
                [
                    self.start,
                    self.bank,
                    [11, 0, 100, 0, 1000, 0],
                    [12, 0, 100, 5, 995, 1],
                    [13, 0, 100, 5, 995, 0],
                    self.earn,
                ]
            ),
            [],
        )

    def test_roundtrip_is_not_supply(self):
        self.assertEqual(
            replenished(
                [
                    self.start,
                    self.bank,
                    self.take,
                    [12, 0, 100, 0, 1000, 1],
                    [13, 0, 100, 0, 1000, 0],
                    [15, 50, 100, 0, 1000, 0],
                ]
            ),
            [],
        )

    def test_no_double_credit(self):
        self.assertEqual(
            replenished(
                [
                    self.start,
                    self.bank,
                    self.take,
                    self.leave,
                    self.earn,
                    [20, 150, 0, 5, 995, 1],
                    [21, 50, 100, 10, 990, 1],
                    [22, 50, 100, 10, 990, 0],
                    [25, 100, 100, 10, 990, 0],
                ]
            ),
            [15],
        )
