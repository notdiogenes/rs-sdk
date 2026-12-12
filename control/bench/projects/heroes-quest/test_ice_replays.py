import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from ice_replays import BENCH, PROJECT, ROOT, completed_replay, current_inputs, replays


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

    def test_checkout_uses_selected_inputs_and_local_evidence(self):
        controller, suite = current_inputs()
        with TemporaryDirectory() as tmp:
            checkout = Path(tmp) / 'candidate'
            files = [ROOT / name for name in controller]
            files.extend(BENCH / name.removeprefix('runner/') if name.startswith('runner/') else PROJECT / name
                         for name in suite)
            for file in files:
                target = checkout / file.relative_to(ROOT)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(file, target)

            # Keep this legacy checksum test independent of published scoped runs.
            report = Path(tmp) / 'report'
            project = report / PROJECT.relative_to(ROOT)
            bench = report / BENCH.relative_to(ROOT)
            evidence = project / 'evidence'
            nested = evidence / 'diagnostics'
            nested.mkdir(parents=True)
            shutil.copyfile(PROJECT / 'evidence/ice-kit-egg.json', evidence / 'ice-kit-egg.json')
            replay = nested / 'ice-kit-egg2.json'
            replay.write_text(json.dumps(dict(self.index, candidateChecksums=controller, suiteChecksums=suite)))

            with patch.multiple('ice_replays', ROOT=report, PROJECT=project, BENCH=bench):
                history = replays(checkout=checkout)
                egg = ('1944-spawn-2851-3372', 180486114475335, 62260052496281)
                self.assertEqual(history, {egg: ['ice-kit-egg']})
                self.assertEqual(current_inputs(checkout), (controller, suite))
                self.assertEqual(replays(pending=True, checkout=checkout), history)
                replay.rename(evidence / replay.name)
                self.assertEqual(replays(checkout=checkout), history)
                self.assertEqual(replays(pending=True, checkout=checkout), {})
                for file in (ROOT / next(iter(controller)), PROJECT / 'rockslide.py', BENCH / 'suite.py'):
                    with self.subTest(file=file.name):
                        target = checkout / file.relative_to(ROOT)
                        target.write_bytes(b'changed input')
                        self.assertNotEqual(current_inputs(checkout), (controller, suite))
                        self.assertEqual(replays(pending=True, checkout=checkout), history)
                        target.unlink()
                        with self.assertRaisesRegex(ValueError, 'Missing file'):
                            replays(pending=True, checkout=checkout)
                        shutil.copyfile(file, target)

    def test_recheck_campaign_seeds_against_the_selected_manifest(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / PROJECT.relative_to(ROOT) / 'suite.json'
            path.parent.mkdir(parents=True)
            suite = json.loads((PROJECT / 'suite.json').read_text())
            suite['cohorts']['ice-kit']['cases'].reverse()
            path.write_text(json.dumps(suite))
            with self.assertRaisesRegex(ValueError, 'Fixture changed'):
                replays(checkout=tmp)
