"""The bench must permit the actual preloads for each admission fixture."""
import json
from pathlib import Path
import unittest


class AdmissionScopeTest(unittest.TestCase):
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
