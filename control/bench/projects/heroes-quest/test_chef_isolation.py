"""A guild failure must not turn into an unrelated food search."""
import json
from pathlib import Path
import unittest

from meal_cases import ORDER, meal_cases, meal_options


class GuildSourceTests(unittest.TestCase):
    def test_isolate_guild_without_weakening_observed_exclusions(self):
        cases = meal_cases(json.loads(Path(__file__).with_name('suite.json').read_text()))
        seen = set()
        for case in cases:
            d = case['fixture']
            initial = list(d['unavailableMeals'])
            denied = meal_options(case)['unavailableMeals']
            self.assertEqual(d['unavailableMeals'], initial)
            if not d.get('chefSource'):
                self.assertEqual(denied, initial)
                continue
            seen.add(d['chefSource'])
            self.assertTrue(set(initial) <= set(denied))
            self.assertEqual(set(ORDER) - set(denied), {'cake-mix'})
            self.assertTrue({'tin-arhein', 'tin-frenita', 'cake-bank'} <= set(denied))
        self.assertEqual(seen, {'held', 'chef-bank', 'chef-varrock', 'drop-goblin-1949',
                                'drop-imp-1949', 'drop-pirate-1949'})
