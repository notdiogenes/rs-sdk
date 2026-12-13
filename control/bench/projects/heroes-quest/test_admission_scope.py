"""The bench must permit the actual preloads for each admission fixture."""
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'script-project'))
try:
    from adapter import acceptance_choices
finally:
    sys.path.pop(0)


class AdmissionScopeTest(unittest.TestCase):
    def test_stale_client_rejection_does_not_count_as_a_second_dispatch(self):
        apply = dict(name='clickDialogOption', option="I'm a hero, may I apply to join?", outcome='dispatched')
        leave = dict(name='clickDialogOption', option="I'll start looking for all those things then.", outcome='dispatched')
        rejected = dict(leave, outcome='failed', reason='stale_dialog', resultPhase='validation')
        self.assertEqual(acceptance_choices([apply, leave, rejected]), [apply['option'], leave['option']])
        with self.assertRaises(AssertionError):
            acceptance_choices([apply, leave, leave])

    def test_admission_preloads_have_a_declared_owner(self):
        suite = json.loads(Path(__file__).with_name('suite.json').read_text())
        stages = suite['dependencyScopes']['stages']
        for cohort in ('preflight', 'accept', 'preflight--accept'):
            declared = set().union(*(stages[step] for step in cohort.split('--')))
            for case in suite['cohorts'][cohort]['cases']:
                with self.subTest(cohort=cohort, fixture=case['id']):
                    if 'R02' in case['scenarios']:
                        self.assertIn('stale.ts', declared)
                    if case['fixture'].get('fault') and 'accept' in cohort:
                        self.assertIn('accept-faults.ts', declared)
                    if case['fixture'].get('deaths'):
                        self.assertIn('heroes-death.ts', declared)
