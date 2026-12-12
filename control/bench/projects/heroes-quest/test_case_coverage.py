"""Exercise receipt matching independently from gameplay and release gates."""
import unittest
from pathlib import Path

import case_coverage as report


class CaseCoverageTests(unittest.TestCase):
    def setUp(self):
        self.case = dict(id='bank', values={'gang': 'phoenix'}, fixture={'item': 1583},
                         scenarios=['I02'], outcome='pass', supplyTarget={'id': 1583})
        self.availability = dict(planned=2, seeded=2, missingSources=0, pendingTests=0, errors=[])
        self.receipt = dict(case=self.case, finishedAt='2026-11-01T00:00:00+00:00',
                            outcome='pass', checkpointSaveSha256='abc')

    def summarize(self, records):
        cases = {report.identity(self.case): self.case}
        history, excluded = report.classify({'reward': cases}, records)
        return report.summarize('reward', cases, self.availability, history), excluded

    def test_repeated_slots_and_retries_count_once_and_preserve_latest_failure(self):
        failed = dict(self.receipt, outcome='fail', finishedAt='2026-11-02T00:00:00+00:00')
        hit = ('reward', self.receipt, Path('ok'))
        (row, link, problems), _ = self.summarize([('reward', failed, Path('failed')), hit, hit])
        self.assertEqual((row['slots'], row['total'], row['matched'], row['sources']), (2, 1, 1, 1))
        self.assertEqual(link, Path('ok'))
        self.assertEqual(problems, [('reward', 'bank', Path('failed'), True)])

    def test_different_cohort_setup_scenarios_values_and_incomplete_runs_are_excluded(self):
        changed = [dict(self.case, **override) for override in (
            {'fixture': {'item': 2149}}, {'scenarios': []}, {'values': {'gang': 'black-arm'}})]
        rows = [('reward', dict(self.receipt, case=c), Path('changed')) for c in changed]
        rows.append(('reward--rerun', self.receipt, Path('pair')))
        rows.append(('reward', dict(self.receipt, finishedAt=None), Path('unfinished')))
        (row, link, problems), excluded = self.summarize(rows)
        self.assertEqual(excluded, dict(different=4, unfinished=1))
        self.assertEqual(row['untried'], 1)
        self.assertFalse(link or problems)

    def test_refusal_is_only_a_match_for_an_expected_block(self):
        record = ('reward', dict(self.receipt, outcome='block'), Path('refusal'))
        (wrong, _, _), _ = self.summarize([record])
        self.assertEqual((wrong['failed'], wrong['matched']), (1, 0))
        self.case['outcome'] = 'block'
        (right, _, _), _ = self.summarize([record])
        self.assertEqual((right['block'], right['matched'], right['pass']), (1, 1, 0))

    def test_invalid_checkpoints_fail_the_audit(self):
        for override in ({'checkpointSaveSha256': None}, {'checkpointCrcValid': False}):
            with self.subTest(override=override), self.assertRaisesRegex(ValueError, 'checkpoint'):
                self.summarize([('reward', dict(self.receipt, **override), Path('bad'))])
