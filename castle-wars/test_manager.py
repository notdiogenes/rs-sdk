import io
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import manager


class Management(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.release = Path(__file__).resolve().parent
        self.config = self.root / 'game/engine/data/config/private.pem'
        self.config.parent.mkdir(parents=True)
        self.config.write_bytes(b'fixture')
        self.old = self.root / 'game/engine/app.js'
        self.old.write_text('previous')
        self.state = 'inactive'
        self.calls = []
        for context in [patch.object(manager, 'PREFIX', self.root),
                        patch.object(manager, 'systemctl', self.systemctl)]:
            context.start()
            self.addCleanup(context.stop)

    def systemctl(self, *args):
        if args[0] == 'show':
            return f'ActiveState={self.state}\nMainPID=17\nCPUUsageNSec=2300\nMemoryCurrent=12000000\n'
        self.calls.append(args)
        self.state = 'inactive' if args[0] == 'stop' else 'active'

    def test_release_while_stopped(self):
        result = manager.manage('update', self.release)
        self.assertTrue(result['current'])
        self.assertEqual(result['state'], 'inactive')
        self.assertEqual(self.calls, [])
        self.assertEqual(self.config.read_bytes(), b'fixture')
        self.assertGreater(self.old.stat().st_size, 1000000)
        self.assertEqual(manager.manage('start', self.release)['state'], 'active')
        with self.assertRaises(manager.Refused):
            manager.manage('update', self.release)
        self.assertEqual(manager.manage('restart', self.release)['memory'], 12000000)
        self.assertEqual(manager.manage('stop', self.root / 'missing')['state'], 'inactive')
        self.assertEqual(self.calls, [('start',), ('restart',), ('stop',)])

    def test_sharing_is_informational_only(self):
        with patch.object(manager, 'same_runtime', return_value=True) as probe:
            self.assertNotIn('sharedBun', manager.manage('status', self.release))
            manager.manage('start', self.release)
            probe.assert_not_called()
            self.assertTrue(manager.manage('status', self.release)['sharedBun'])
            probe.assert_called_once_with(17)
            probe.reset_mock()
            manager.manage('restart', self.release)
            manager.manage('stop', self.root / 'missing')
            probe.assert_not_called()
            self.assertEqual(self.calls, [('start',), ('restart',), ('stop',)])

    def test_reject_commands_and_bad_data(self):
        for cmd in ('stop other', 'restart', 'shell', 'start\nstop', 'enable'):
            with self.assertRaises(manager.Refused):
                manager.manage(cmd, self.release)
        with self.assertRaises(manager.Refused):
            manager.install(self.release, '0' * 64)
        self.assertEqual(self.calls, [])
        self.assertEqual(self.old.read_text(), 'previous')

    def test_block_unsafe_archive_entries(self):
        for name, kind in [('../outside', tarfile.REGTYPE), ('engine/../escape', tarfile.REGTYPE),
                           ('engine/config', tarfile.SYMTYPE), ('engine/file', tarfile.LNKTYPE),
                           ('engine/data/config/private.pem', tarfile.REGTYPE), ('/absolute', tarfile.REGTYPE)]:
            data = io.BytesIO()
            with tarfile.open(fileobj=data, mode='w:gz') as tf:
                record = tarfile.TarInfo(name)
                record.type = kind
                tf.addfile(record)
            with self.assertRaisesRegex(manager.Refused, 'Invalid release contents'):
                manager.unpack(data.getvalue(), self.root / 'staging')

    def test_restore_on_failed_swap(self):
        rename = Path.rename
        def fail(path, target):
            if path.name == 'game' and path.parent != self.root:
                raise OSError('Simulated failure')
            return rename(path, target)
        with patch.object(Path, 'rename', fail), self.assertRaises(OSError):
            manager.manage('update', self.release)
        self.assertEqual(self.old.read_text(), 'previous')
        self.assertEqual(self.config.read_bytes(), b'fixture')
        self.assertEqual(self.calls, [])
