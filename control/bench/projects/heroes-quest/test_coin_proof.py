import unittest
from coin_proof import return_balance


class ReturnTests(unittest.TestCase):
    def setUp(self):
        self.gate = dict(gate=2882, east=True, accepted=True, start=70, tick=82,
                         fromX=3267, toX=3268, before=11, after=1)

    def test_exact_toll_paid_or_free(self):
        self.assertEqual(return_balance(11, 21, 149, 1, [self.gate]), [self.gate])
        free = dict(self.gate, accepted=False, after=11)
        self.assertEqual(return_balance(11, 21, 149, 11, [free]), [free])
        self.assertEqual(return_balance(11, 21, 149, 11, []), [])
        self.assertEqual(return_balance(11, 110, 149, 11, [self.gate]), [])

    def test_unexplained_debit(self):
        for changes in (dict(after=0),dict(before=12),dict(east=False),dict(toX=3267),
                        dict(accepted=False),dict(gate=1),dict(start=19),dict(tick=153)):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                return_balance(11, 21, 149, 1, [dict(self.gate, **changes)])
        for gates in ([], [self.gate,self.gate]):
            with self.assertRaises(ValueError):
                return_balance(11, 21, 149, 1, gates)
