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

    def test_completed_small_plan_can_earn_fresh_credit(self):
        self.summary.update(gate='pass', freshGatePasses=1)
        self.write()
        result = export(self.run)
        self.assertEqual(result['gate'], 'pass')
        self.assertEqual(result['freshGatePasses'], 1)

    def test_travel_evidence_keeps_requested_and_actual_tiles(self):
        event = dict(kind='check', name='quest-travel', outcome='complete',
                     destination=dict(x=2808, z=3343, level=0, tolerance=2),
                     after=dict(tick=54, player=dict(x=2808, z=3344, plane=0, name='private')))
        (self.folder / 'task.log').write_text(PREFIX + json.dumps(event) + '\n')
        row, = export(self.run)['fixtures'][0]['audit']
        self.assertEqual(row['destination'], dict(x=2808, z=3343, level=0, tolerance=2))
        self.assertEqual(row['arrival'], dict(x=2808, z=3344, plane=0))
        self.assertEqual(row['tick'], 54)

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

    def test_failed_full_run_preserves_both_traces_without_raw_names_or_messages(self):
        for value in (self.plan, self.summary, self.receipt):
            value['cohort'] = 'end-to-end'
        self.case.update(steps=['completion'], values=dict(gang='phoenix'), fixture=dict(group='full'))
        self.summary.update(gate='fail', verified=0, failures=1)
        self.receipt.update(outcome='fail', scriptExits=self.receipt['scriptExits'][:1])
        self.receipt['scriptExits'][0]['exit'] = 143
        for key in ('final', 'reloaded', 'observation', 'reloadChecks', 'checkpointSaveSha256'):
            del self.receipt[key]
        self.write()
        # The primary may fail before the second controller can start.
        row, = export(self.run)['fixtures']
        self.assertEqual(row['partner'], dict(role='black-arm', frames={}, audit=[]))
        peer = self.folder / 'partner'
        peer.mkdir()
        state = dict(self.receipt['initial'], player=dict(self.receipt['initial']['player'],name='Hpab0123001'),
                     chat=['private'], questJournal={'7363': 'not-started'})
        (peer / 'initial.json').write_text(json.dumps(state))
        (peer / 'initial.sav').write_bytes(b'private seed')
        cfg = peer / 'seed-config.json'
        cfg.write_text(json.dumps(dict(varps={145:4,188:0})))
        events = [
            dict(kind='milestone', name='heroes-ice-queen-defeat', npcId=795, killTick=19, evidence='server_credit'),
            dict(kind='milestone', name='heroes-ice-gloves-received', tick=22, before=0, after=1,
                 itemId=1580, partner='Hpab0123001', account='Spab0123001', chat='private'),
            dict(kind='setback', name='travel-waypoint-stalled', tick=42, position=dict(x=2907,z=9720,name='private'),
                 waypoint=dict(x=2907,z=9696,level=0,secret=4)),
            dict(kind='check', name='heroes-eel-walk', rod=1, bait=10, jail=0, shield=1540,
                 before=dict(tick=42,inventory=['private']), after=dict(chat='private'), count='private',
                 received=dict(payload='private'), npc=['private']),
            dict(kind='failure', name='heroes-exit', message='Failure Hpab0123001 token=private',
                 state=dict(tick=48,player=dict(x=2907,z=9720,hp=99,name='private'))),
        ]
        log = peer / 'task.log'
        log.write_text('private\n' + ''.join(PREFIX + json.dumps(e) + '\n' for e in events))
        published = publish(self.run, 'end-to-end-trial', self.run).read_text()
        row, = json.loads(published)['fixtures']
        self.assertEqual(row['audit'][0]['name'], 'interactLoc')
        self.assertEqual(row['scriptExits'][0]['exit'], 143)
        other = row['partner']
        self.assertEqual(other['taskLogSha256'], sha256(log.read_bytes()).hexdigest())
        self.assertEqual(other['saveSha256'], sha256(b'private seed').hexdigest())
        self.assertEqual(other['frames']['initial']['journal'], 'not-started')
        kill, loot, stalled, walk, failed = other['audit']
        self.assertEqual((kill['npcId'], kill['killTick'], kill['evidence']), (795,19,'server_credit'))
        self.assertEqual((loot['before'], loot['after']), (0,1))
        self.assertEqual(stalled['position'], dict(x=2907,z=9720))
        self.assertEqual(stalled['waypoint'], dict(x=2907,z=9696,level=0))
        self.assertEqual((walk['rod'], walk['bait'], walk['jail'], walk['shield']), (1,10,0,1540))
        self.assertEqual(failed['state']['hp'], 99)
        self.assertNotRegex(published.lower(), 'private|ab0123|password|token|account|secret|chat')
        cfg.write_text(json.dumps(dict(varps={146:10,188:0})))
        with self.assertRaisesRegex(ValueError, 'Unexpected partner gang'):
            export(self.run)
        state['player']['name'] = 'Hpab0123999'
        (peer / 'initial.json').write_text(json.dumps(state))
        with self.assertRaisesRegex(ValueError, 'Partner login'):
            export(self.run)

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
