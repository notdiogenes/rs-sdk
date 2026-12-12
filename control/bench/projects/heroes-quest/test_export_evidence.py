"""Verify report integrity and privacy against synthetic runner outputs."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zlib import crc32

from export_evidence import PREFIX, export, publish
from ice_replays import completed_replay


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.run = Path(directory.name)
        self.meta = dict(cohort='ice-kit', campaignSeed=193, engine='1' * 40, candidate='2' * 40,
                         accountTag='ab0123', bun='1.3.14', python='3.12', tickMs=400, liteBackend='bun',
                         world=None, jobs=1, candidateChecksums={'control/quest.ts': '3' * 64},
                         suiteChecksums={'adapter.py': '4' * 64})
        self.case = dict(id='clean', seed=123, outcome='pass', steps=['ice-kit'])
        self.plan = dict(self.meta, fixtures=[self.case])
        self.summary = dict(self.meta, gate='replay', verified=1, expectedBlocks=0, incomplete=0,
                            unchanged=True, interrupted=False, failures=0, freshGatePasses=0)
        self.folder = self.run / '001-clean'
        self.folder.mkdir()
        data = b'\x20\x04\x00\x0a' + bytes(48)
        self.checkpoint = data + crc32(data).to_bytes(4, 'big')
        (self.folder / 'initial.sav').write_bytes(b'seed')
        (self.folder / 'checkpoint.sav').write_bytes(self.checkpoint)
        state = dict(tick=70, player=dict(worldX=2837, worldZ=3517, level=0, name='Spab0123001', hp=70),
                     inventory=[dict(id=379, count=1)], questJournal={'7363': 'in-progress'}, questPoints=55,
                     equipment=[], dialog=dict(isOpen=False), modalInterface=-1)
        self.receipt = dict(self.meta, case=self.case, account='spab0123001', outcome='pass',
                            startedAt='2026-12-12T02:10:00+00:00', finishedAt='2026-12-12T02:12:00+00:00',
                            saveSha256=sha256(b'seed').hexdigest(), checkpointSaveSha256=sha256(self.checkpoint).hexdigest(),
                            observation=dict(outcome='pass', handoffs=[dict(step='ice-kit', tick=70)]),
                            reloadChecks={'saved-checkpoint': dict(stage=1)}, initial=state, final=state, reloaded=state,
                            scriptExits=[dict(script='/private/control/tasks/quests/heroes-quest.ts', log='task.log', exit=0),
                                         dict(script='/private/control/bench/script-project/logout.ts', log='logout.log', exit=0)])
        (self.folder / 'task.log').write_text('private log\n' + PREFIX + json.dumps(
            dict(kind='action', name='interactLoc', parameters=dict(locId=4277, password='private'),
                 before=dict(tick=14, player=dict(x=2637, z=3672, plane=0, name='private')))) + '\n')
        (self.folder / 'logout.log').write_text('Checkpoint logout deferred after combat 80 91\n')
        self.write()

    def write(self):
        (self.run / 'plan.json').write_text(json.dumps(self.plan))
        (self.run / 'summary.json').write_text(json.dumps(self.summary))
        (self.folder / 'receipt.json').write_text(json.dumps(self.receipt))

    def test_replay_checksums_frames_and_private_fields(self):
        self.receipt['observation'].update(chat='private', authToken='private', actor='Rpab0123001',
                                           peer=dict(partner='Hpab0123001', role='black-arm'))
        self.write()
        out = publish(self.run, 'ice-kit-trial', self.run)
        data = json.loads(out.read_text())
        self.assertEqual(completed_replay(data, (self.meta['candidateChecksums'], self.meta['suiteChecksums'])),
                         ('clean', 193, 123))
        row, = data['fixtures']
        self.assertEqual(row['elapsedSeconds'], 120)
        self.assertEqual(row['observation']['peer'], dict(partner='[local]', role='black-arm'))
        self.assertEqual(row['scriptExits'][0]['script'], 'control/tasks/quests/heroes-quest.ts')
        self.assertEqual(row['frames']['reloaded']['tile'], [2837, 3517, 0])
        self.assertEqual(row['audit'][0]['parameters'], {'locId': 4277})
        self.assertEqual(row['logoutAudit'][0]['tick'], 91)
        self.assertTrue(row['checkpointCrcValid'])
        self.assertEqual(row['receiptSha256'], sha256((self.folder / 'receipt.json').read_bytes()).hexdigest())
        self.assertNotRegex(out.read_text().lower(), 'private|ab0123|password|authtoken|account')
        with self.assertRaises(FileExistsError):
            publish(self.run, 'ice-kit-trial', self.run)
        with self.assertRaises(ValueError):
            publish(self.run, '../unsafe', self.run)

    def test_failed_controller_before_checkpoint(self):
        self.summary.update(gate='fail', verified=0, failures=1)
        self.receipt.update(error='AssertionError', outcome='fail', scriptExits=self.receipt['scriptExits'][:1])
        for key in ('final', 'reloaded', 'observation', 'reloadChecks', 'checkpointSaveSha256'):
            del self.receipt[key]
        (self.folder / 'task.log').write_text("error: Cannot find module '../../server/vendor/rsmod-pathfinder'\n" +
            PREFIX + json.dumps(dict(kind='failure', name='heroes-exit', message='a},{b token=private')) + '\n')
        self.write()
        data = json.loads(publish(self.run, 'ice-kit-failure', self.run).read_text())
        row, = data['fixtures']
        self.assertEqual(row['audit'][0]['module'], 'rsmod-pathfinder')
        self.assertEqual(row['audit'][1]['message'], 'a},{b [redacted]')
        self.assertNotIn('checkpointHeader', row)
        self.assertEqual(data['freshGatePasses'], 0)

    def test_fresh_pass_with_separate_refusal(self):
        self.plan['fixtures'] = []
        for i in range(1, 12):
            folder = self.run / f'{i:03}-clean'
            if i != 1:
                from shutil import copytree
                copytree(self.folder, folder)
            outcome = 'block' if i == 11 else 'pass'
            case = dict(self.case, seed=i, outcome=outcome)
            self.plan['fixtures'].append(case)
            receipt = dict(self.receipt, case=case, outcome=outcome,
                           observation=dict(self.receipt['observation'], outcome=outcome))
            (folder / 'receipt.json').write_text(json.dumps(receipt))
        self.summary.update(gate='pass', verified=10, expectedBlocks=1, freshGatePasses=10)
        (self.run / 'plan.json').write_text(json.dumps(self.plan))
        (self.run / 'summary.json').write_text(json.dumps(self.summary))
        data = export(self.run)
        self.assertEqual(data['freshGatePasses'], 10)
        self.assertEqual(data['expectedBlocks'], 1)
        self.assertEqual(len(data['fixtures']), 11)

    def test_no_credit_for_mixed_or_changed_inputs(self):
        for obj, key, invalid in [(self.summary, 'candidate', '0' * 40), (self.receipt, 'suiteChecksums', {}),
                                  (self.summary, 'verified', 2), (self.summary, 'freshGatePasses', 1),
                                  (self.receipt, 'case', dict(self.case, seed=124)),
                                  (self.receipt, 'reloadChecks', {})]:
            with self.subTest(key=key):
                previous = obj[key]
                obj[key] = invalid
                self.write()
                with self.assertRaises(ValueError):
                    export(self.run)
                obj[key] = previous

    def test_checkpoint_hash_and_crc_are_independent(self):
        corrupt = self.checkpoint[:-1] + bytes([self.checkpoint[-1] ^ 1])
        (self.folder / 'checkpoint.sav').write_bytes(corrupt)
        with self.assertRaisesRegex(ValueError, 'Changed checkpoint'):
            export(self.run)
        self.receipt['checkpointSaveSha256'] = sha256(corrupt).hexdigest()
        self.write()
        with self.assertRaisesRegex(ValueError, 'invalid verified checkpoint'):
            export(self.run)
