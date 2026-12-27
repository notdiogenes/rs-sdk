import json
from pathlib import Path
import unittest

from league import (BIS, LOW, POOL, SETS, TRAIN, SELF, VALID, TEST, constrained,
                    kits, panel, schedule, shared)
from mobile_compare import check_effect


class LeagueTest(unittest.TestCase):
    def test_pairs_and_seeds(self):
        splits = [TRAIN, SELF, VALID, TEST]
        self.assertEqual(len(set().union(*splits)), sum(map(len, splits)))
        self.assertEqual(kits('low', 123, 0), [LOW, LOW])
        self.assertEqual(kits('bis', 123, 0), [BIS, BIS])
        self.assertNotEqual(kits('random', 123, 0), kits('random', 124, 0))
        matches = list(schedule([123], shared({'a': LOW, 'b': BIS}), shared(POOL), False))
        self.assertEqual(len(matches), len(SETS)*len(POOL)*4)
        for a, b, c, d in zip(*(matches[i::4] for i in range(4))):
            self.assertEqual(a['gear'], b['gear'][::-1])
            self.assertEqual(a['mobile'], b['mobile'][::-1])
            self.assertEqual(a['gear'], c['gear'])
            self.assertEqual(b['gear'], d['gear'])

    def test_maximum_safety(self):
        self.assertGreater(144*constrained((0, 1, ''), 100), 143*constrained((1, 1, ''), 100))
        model = json.loads(Path(__file__).with_name('league-model.json').read_text())
        for g, candidates in panel(model).items():
            entry = model[g]['100']
            score = entry['validation'][entry['generation']]
            self.assertEqual(score['fights'], score['survived'])
            self.assertNotEqual(candidates['learned100'], candidates['learned50'])

    def test_shield_must_be_worn(self):
        view = dict(shield=1187, shieldSlot=1, worn=[-1]*14)
        after = dict(view, shieldSlot=-1)
        with self.assertRaises(ValueError):
            check_effect(view, {'equip': 1187}, after)
        after['worn'][5] = 1187
        check_effect(view, {'equip': 1187}, after)
