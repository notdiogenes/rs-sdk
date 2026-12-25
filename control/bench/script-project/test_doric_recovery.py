"""Regress the recorded loss and restart before Doric accepts the agreement."""
from pathlib import Path
import os
import subprocess
import sys
import unittest
from tempfile import TemporaryDirectory

from doric import fixture
from suite import ROOT, load, load_suite, plan


class DoricRecoveryTest(unittest.TestCase):
    def test_project_contract(self):
        suite = load_suite(ROOT / 'control/bench/projects/dorics-quest/suite.json')
        for key in ('accept', 'gather', 'deliver', 'accept--gather', 'gather--deliver', 'end-to-end'):
            cases = plan(suite, key, 100)
            self.assertIn('clean', {c['id'] for c in cases})
        self.assertEqual(set(suite['dependencyScopes']['stages']), {'accept', 'gather', 'deliver'})
        faults = {c['fixture'].get('fault') for row in suite['cohorts'].values() for c in row['cases']}
        self.assertTrue({'accept-twice', 'receipt', 'pre-credit', 'post-credit', 'mine-death', 'iron', 'drop'} <= faults)

    def test_required_mining_training_is_never_a_planned_block(self):
        suite = load_suite(ROOT / 'control/bench/projects/dorics-quest/suite.json')
        for key, case in [('gather', 'train-iron'), ('gather--deliver', 'resume-level-one'),
                          ('end-to-end', 'level-one')]:
            row, = plan(suite, key, 100, only=case)
            self.assertEqual(row['outcome'], 'pass')
            self.assertEqual(row['supplyTarget'], {'id': 440, 'count': 2, 'source': 'train-then-mine'})
            self.assertIn('saved-checkpoint', row['reloadChecks'])

    @unittest.skipUnless(os.environ.get('SCRIPT_BENCH_ENGINE'), 'Set SCRIPT_BENCH_ENGINE for local game tests')
    def test_interrupted_dialogue(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            suite = fixture(root)
            for fault in ('drop', 'restart'):
                with self.subTest(fault=fault):
                    output = root / fault
                    subprocess.run([sys.executable, Path(__file__).with_name('main.py'), 'run', suite, 'end-to-end',
                                    output, '--engine', os.environ['SCRIPT_BENCH_ENGINE'], '--seed', '100',
                                    '--chaos', fault, '--drop-at', '14'], cwd=ROOT, check=True)
                    summary = load(output / 'summary.json')
                    self.assertEqual((summary['status'], summary['gate'], summary['freshGatePasses']),
                                     ('PASS', 'simulation', 0))
                    receipt = load(output / '001-clean/receipt.json')
                    self.assertIn('reattached', receipt['observation']['checks']['handoff-1'])
                    self.assertEqual(receipt['reloadChecks']['saved-checkpoint'], {'quest': 'complete', 'questPoints': 1})
                    self.assertEqual([s['exit'] for s in receipt['scriptExits']
                                      if s['script'].endswith('dorics-quest.ts')], [0])
