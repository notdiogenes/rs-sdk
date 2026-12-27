"""Regression tests for the pass evidence contract. No engine or quest invocation."""
import json
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
adapter = runpy.run_path(str(HERE / 'adapter.py'))
from main import verify_outcome
from suite import plan


class PassEvidence(unittest.TestCase):
    def check(self, name, rows):
        case, = plan(json.loads((HERE / 'suite.json').read_text()), 'reward', 216, only=name)
        checks = dict(entry=True, clock=True, observed=True)
        faults = {}
        with patch.object(adapter['native'], 'verify', return_value={'unit': 'source only'}):
            adapter['replacement_passes'](None, rows, case, checks, faults)
        verify_outcome(dict(outcome='pass', checks=checks, faults=faults,
                            handoffs=[dict(step='reward', tick=90, evidence=True)]), case)
        self.assertEqual(checks['required-items'], dict(id=1854, count=1, counts=[1, 1]))
        return faults['I02']['tick']

    def test_bank_per_life(self):
        def restored(tick):
            return [dict(name='quest-resumed'),
                    dict(name='bankWithdraw', outcome='dispatched', parameters=dict(amount=1), before=dict(tick=tick)),
                    dict(name='quest-bank-loadout', outcome='complete', supplies=[dict(id=1854, carried=1)])]

        rows = restored(10) + restored(20)
        self.assertEqual(self.check('banked-pass', rows), 20)
        rows[-1]['supplies'][0]['carried'] = 2
        with self.assertRaisesRegex(ValueError, 'exactly one pass'):
            self.check('banked-pass', rows)

    def test_earn_per_life(self):
        def purchase(tick):
            return [dict(name='quest-resumed'),
                    dict(name='requirement-source-outcome', itemId=995, acquired=10, source='citizen'),
                    dict(name='supply-shop-purchase', itemId=1854, before=0, acquired=1, requested=1,
                         coinsSpent=5, source='shantay', state=dict(tick=tick))]

        rows = purchase(11) + purchase(29)
        self.assertEqual(self.check('earn-pass', rows), 29)
        rows[1]['acquired'] = 0
        with self.assertRaisesRegex(ValueError, 'newly funded'):
            self.check('earn-pass', rows)
