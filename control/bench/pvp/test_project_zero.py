"""Check seed pairing and the selection rule posted before the tournament."""

import unittest

import project_zero as zero


class ZeroTest(unittest.TestCase):
    def test_fixture(self):
        games, nets = zero.fixtures(3600000000, 16, False)
        for i, g in enumerate(games):
            self.assertEqual(g["seed"], 3600000000 + i // 2)
            self.assertEqual(g["side"], i % 2)
            self.assertEqual(g["gear"][0], g["gear"][1])
            self.assertEqual(g["gear"][0]["spare"], 4675)
            self.assertEqual(g["encounter"]["successor"], g["encounter"]["rivalPolicy"])
            self.assertEqual(g["zero"], {"actor": "zero", "train": False})
            self.assertTrue(all(a in nets for a in g["agents"]))
        with self.assertRaises(ValueError):
            zero.fixtures(10, 9)

    def test_rank(self):
        records = [{"summary": {"method": m, "init": i}} for i in range(2) for m in zero.METHODS]
        rows = [
            {
                "index": k,
                "cell": zero.CELLS[j // 2 % 4],
                "side": j % 2,
                "seed": 3600000000 + j // 2,
                "outcome": "ko",
                "win": False,
                "dead": True,
            }
            for k in range(6)
            for j in range(128)
        ]
        rows[128 * 3].update(outcome="timeout", dead=False)
        rows[128 * 4].update(dead=False, win=True)
        scores, winners = zero.rank(records, rows)
        self.assertEqual(winners, {"pure": 0, "imitation": 4, "evolution": 2})
        self.assertEqual(scores[4]["units"], 9)
        rows[4]["side"] = 1
        with self.assertRaises(ValueError):
            zero.rank(records, rows)

    def test_archive(self):
        zero.audit()
