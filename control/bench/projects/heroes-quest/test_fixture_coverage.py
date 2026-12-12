"""Check fixture availability without launching a server, logging in or reading receipts."""
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
import unittest
from unittest.mock import Mock, patch

import fixture_coverage as coverage


class FixtureCoverageTests(unittest.TestCase):
    def test_real_plans_account_for_every_variant_without_gameplay(self):
        spec = coverage.load(coverage.PROJECT / 'suite.json')
        adapter = coverage.load_adapter(coverage.PROJECT / 'adapter.py')
        with patch.object(adapter, 'create_game', side_effect=AssertionError('No worlds')) as game:
            report = coverage.inventory(spec, adapter)
        game.assert_not_called()
        self.assertEqual(set(report['rows']), set(coverage.cohort_layout(spec)))
        for key, row in report['rows'].items():
            with self.subTest(cohort=key):
                self.assertFalse(row['errors'], row['errors'][:1])
                self.assertGreaterEqual(row['planned'], row['declared'])
                self.assertEqual(row['planned'], row['seeded'] + row['missingSources'] + row['pendingTests'])
                self.assertEqual(len(row['pending']), row['missingSources'] + row['pendingTests'])
        self.assertGreater(report['rows']['preflight']['planned'], report['rows']['preflight']['declared'])
        self.assertEqual(report['totals']['end-to-end']['cohorts'], 1)

    def test_known_pending_scenarios_and_supply_sources_are_distinct(self):
        target = dict(id=995, source='bank', count=1)
        rows = [
            dict(id='pending-n01', fixture=dict(group='gang-pending', probe='N01'),
                 scenarios=['N01'], seed=101),
            dict(id='i995-bank', fixture=dict(item=995, force='bank', disableEarlier=True),
                 scenarios=['I02'], seed=102, supplyTarget=target),
            dict(id='transfer-bank', fixture=dict(group='phoenix-pair', pending=True, itemId=995, source='bank'),
                 scenarios=['I02'], seed=103, supplyTarget=target),
        ]
        adapter = Mock()
        adapter.seed_config.side_effect = [ValueError('Pending Phoenix probe: pending-n01'),
                                           ValueError('Pending Phoenix probe: i995-bank'),
                                           ValueError('Pending Phoenix transition probe: transfer-bank')]
        with patch.object(coverage, 'plan', return_value=rows):
            result = coverage.inspect_cohort(dict(cohorts={}), adapter, 'phoenix', 193)
        self.assertEqual((result['pendingTests'], result['missingSources']), (1, 2))
        self.assertFalse(result['errors'])
        self.assertEqual([p['seed'] for p in result['pending']], [101, 102, 103])
        self.assertEqual(result['pending'][1]['supplyTarget'], target)
        self.assertEqual(result['pending'][2]['reason'], 'Pending Phoenix transition probe: transfer-bank')

    def test_only_declared_stubs_and_expected_refusals_are_pending(self):
        supported = dict(id='clean', fixture=dict(group='phoenix'), seed=1, scenarios=[])
        pending = dict(id='pending-n01', fixture=dict(group='gang-pending', probe='N01'), seed=2, scenarios=['N01'])
        rows = [supported, supported, pending, pending, pending]
        adapter = Mock()
        adapter.seed_config.side_effect = [ValueError('Pending Phoenix probe: clean'), None,
                                           ValueError('wrong starting tile'), AssertionError('invalid source'), {}]
        with patch.object(coverage, 'plan', return_value=rows):
            result = coverage.inspect_cohort(dict(cohorts={}), adapter, 'phoenix', 193)
        self.assertEqual(adapter.seed_config.call_count, len(rows))
        self.assertEqual(result['seeded'], 0)
        self.assertFalse(result['pending'])
        self.assertEqual([r['error'] for r in result['errors']],
                         ['ValueError', 'ValueError', 'ValueError', 'AssertionError', 'RuntimeError'])

    def test_bad_plan_fails_command_and_keeps_other_groups_visible(self):
        spec = dict(cohorts={'first': {}, 'second': {}})
        with (patch.object(coverage, 'load', return_value=spec),
              patch.object(coverage, 'load_adapter', return_value=Mock()),
              patch.object(coverage, 'cohort_layout', return_value=spec['cohorts']),
              patch.object(coverage, 'plan', side_effect=[ValueError('missing cases'), []]),
              redirect_stderr(StringIO()) as err, redirect_stdout(StringIO()) as out):
            self.assertEqual(coverage.main(['--json', '--seed', '17']), 1)
        report = json.loads(out.getvalue())
        self.assertEqual(report['seed'], 17)
        self.assertEqual(report['rows']['first']['errors'][0]['phase'], 'plan')
        self.assertIn('missing cases', err.getvalue())
        self.assertIn('second', report['rows'])
