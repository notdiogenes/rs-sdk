import json
import unittest

from ice_replays import PROJECT, completed_replay


class IceReplayTests(unittest.TestCase):
    def setUp(self):
        self.index = json.loads((PROJECT / 'evidence/ice-kit-egg2.json').read_text())
        self.inputs = self.index['candidateChecksums'], self.index['suiteChecksums']

    def test_matches_preserved_case_and_both_seeds(self):
        self.assertEqual(completed_replay(self.index, self.inputs),
                         ('1944-spawn-2851-3372', 180486114475335, 62260052496281))

    def test_changed_controller_or_harness_is_still_pending(self):
        for field in ('candidateChecksums', 'suiteChecksums'):
            with self.subTest(field=field):
                self.assertIsNone(completed_replay({**self.index, field: {}}, self.inputs))

    def test_only_an_unchanged_complete_diagnostic_counts(self):
        for key, value in dict(unchanged=False, incomplete=1, interrupted=True, failures=1,
                               verified=0, fixtures=[], gate='pass').items():
            with self.subTest(field=key):
                self.assertIsNone(completed_replay({**self.index, key: value}, self.inputs))

    def test_requires_a_handoff_and_reload_from_a_new_save(self):
        row, = self.index['fixtures']
        for key, value in dict(outcome='fail', reloadChecks={}, observation={},
                               checkpointSaveSha256=row['saveSha256']).items():
            with self.subTest(field=key):
                self.index['fixtures'] = [{**row, key: value}]
                self.assertIsNone(completed_replay(self.index, self.inputs))
