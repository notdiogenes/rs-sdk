import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from mobile_compare import check_effect
import tick_league as league


class TickLeagueTests(unittest.TestCase):
    def setUp(self):
        self.state = dict(champions=league.initial(), generation=0, archive=[])

    def test_seed_partitions_and_seat_symmetry(self):
        a, b = league.training_seeds(0)
        c, d = league.training_seeds(1)
        all_seeds = [*a, *b, *c, *d]
        self.assertEqual(len(set(all_seeds)), len(all_seeds))
        self.assertGreater(min(all_seeds), 9999999)
        choices = {k: [league.start(int(k[1]))] for k in league.KEYS}
        pairs = list(league.schedule(self.state, choices, a))
        self.assertEqual(len(pairs), 18*9*2)
        for left, right in zip(pairs[::2], pairs[1::2]):
            self.assertEqual(left['mobile'], right['mobile'][::-1])
            self.assertEqual(left['gear'], right['gear'][::-1])
            self.assertEqual(left['seed'], right['seed'])
            self.assertEqual((left['side'], right['side']), (0, 1))
        self.assertEqual(len({m['rival'] for m in pairs}), 6)

    def test_archive_and_mirrors(self):
        old = league.initial()
        old['hide'] = {s: league.start(int(s), 0) for s in league.ARENA}
        self.state['archive'] = [old]
        panel = league.rivals(self.state, 'hide', '50', 42)
        self.assertIn(panel['past'], old['hide'].values())
        self.assertEqual(panel['mirror'], league.start(50))
        self.assertEqual(panel['arena100'], league.ARENA['100'])

    def test_resume_and_failure_preserve_last_generation(self):
        def advance(root, state, jobs):
            return dict(state, generation=state['generation']+1)
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            with patch.object(league, 'generation', side_effect=advance):
                self.assertEqual(league.train(root, 1, 2)['generation'], 2)
                self.assertEqual(league.train(root, 1, 1)['generation'], 3)
            with patch.object(league, 'generation', side_effect=RuntimeError):
                with self.assertRaises(RuntimeError):
                    league.train(root, 1, 1)
            self.assertEqual(json.loads((root/'checkpoint.json').read_text())['generation'], 3)

    def test_reject_unpaired_and_unconfirmed(self):
        with self.assertRaises(ValueError):
            league.comparison([(1, 1, 0, 9, 'a', 0)], [(1, 1, 0, 9, 'a', 1)])
        view = dict(x=1, z=3525, hp=1, dead=False, hits=[dict(type='damage_taken', damage=10)])
        action = dict(walk=[1, 3519])
        dead = dict(view, dead=True)
        check_effect(view, action, view, view, dict(hp=10), dead)
        for prev, last in ((10, view), (11, dead)):
            with self.assertRaisesRegex(ValueError, 'No movement'):
                check_effect(view, action, view, view, dict(hp=prev), last)
        bar = dict(weapon=1231, energy=25, armed=False, dead=False)
        with self.assertRaisesRegex(ValueError, 'special'):
            check_effect(bar, dict(special=True), bar)
        check_effect(bar, dict(special=True), dict(bar, energy=0))
