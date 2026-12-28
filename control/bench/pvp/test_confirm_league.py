"""Independent holdout balance and scoring checks for both snapshots."""
import unittest

from confirm_league import build, fixtures, pairs, schedule, validate


def examples(stage):
    for (seed, a, b, side), _ in fixtures(stage, 101):
        yield dict(seed=seed, candidate=a, rival=b, side=side, dead=[a == 'frontier', a != 'frontier'],
                   ticks=10, result='ko', direct=[12, 4], poison=[1, 2])


class ConfirmationTest(unittest.TestCase):
    def test_twice_seated_frozen_fighters(self):
        games, nets, hashes = schedule('confirmation', 150000000)
        self.assertEqual(len(games), 5632)
        self.assertEqual(len(hashes), 4)
        for context in hashes.values():
            self.assertEqual(set(context), {'blue', 'frontier'})
        self.assertEqual(len({g['seed'] for g in games}), 256)
        for a, b in zip(games[::2], games[1::2], strict=True):
            self.assertEqual((a['side'], b['side']), (0, 1))
            self.assertEqual(a['seed'], b['seed'])
            for k in ('gear', 'mobile', 'agents'):
                self.assertEqual(a[k], b[k][::-1])
            self.assertIn(a['agents'][0], nets)

    def test_fresh_and_complete(self):
        for first in (94100000, 530469000):
            with self.assertRaises(ValueError):
                schedule('confirmation', first)
        rows = list(examples('expanded'))
        self.assertEqual(len(rows), 768)
        for bad in (rows[1:], [*rows, rows[0]], [*rows[:-1], dict(rows[-1], result='exit')]):
            with self.assertRaises(ValueError):
                validate('expanded', 101, bad)

    def test_direct_and_shared_blue_reference(self):
        self.assertEqual(pairs('expanded'), (('expanded', 'blue'), ('frontier', 'blue'),
                                             ('expanded', 'frontier')))
        report = build('expanded', 101, examples('expanded'))
        for mode in ('escape', 'deathmatch'):
            data = report[mode]
            self.assertEqual(data['panel']['expanded']['wins'], 128)
            self.assertEqual(data['panel']['frontier']['losses'], 128)
            delta = data['differences']['expanded-frontier']
            self.assertEqual(delta['utility50']['interval95'], [1.8, 1.8])
            self.assertEqual(delta['dps']['interval95'], [0, 0])
            self.assertEqual(data['direct']['expanded-frontier']['difference']['dps']['delta'], 2)

    def test_confirmation_excludes_direct_from_historical_panel(self):
        report = build('confirmation', 101, examples('confirmation'))
        for mode in ('escape', 'deathmatch'):
            data = report[mode]
            self.assertEqual(data['panel']['blue']['starts'], 1280)
            self.assertEqual(data['direct']['blue-frontier']['starts'], 256)
