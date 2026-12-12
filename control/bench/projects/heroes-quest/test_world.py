"""Test disposable world checkpoint routing without launching a server."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock, patch
from zlib import crc32

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    import world
finally:
    sys.path.pop(0)


def checkpoint(payload):
    body = b'\x20\x04\x00\x0a' + payload
    return body + crc32(body).to_bytes(4, 'big')


class LairCheckpointTest(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        case = dict(steps=['ice-lair'], outcome='pass', fixture=dict(group='lair'))
        game = self.game = world.create_game(case, root, root, 'bun', root, 1, 'sp123456001')
        game.save = root / 'player.sav'
        game.save.write_bytes(checkpoint(b'seed'))
        (root / 'initial.sav').write_bytes(game.save.read_bytes())
        self.saved = root / 'checkpoint.sav'
        game.version = {'revision': 289}
        game.start_script = Mock()
        game.attach = Mock(return_value={'tick': 3})
        game.lite = Mock(poll=Mock(return_value=None), wait=Mock(return_value=0))
        self.engine = Mock(poll=Mock(return_value=None), wait=Mock(return_value=0))
        self.restart = Mock(poll=Mock(return_value=None))
        self.start = (['bun', 'src/app.ts'], root, {'NODE_PROFILE': game.profile, 'LOGIN_SERVER': 'false'})
        spawn = patch.object(world.LocalGame, '_spawn', side_effect=[self.engine, self.restart])
        self.spawn = spawn.start()
        self.addCleanup(spawn.stop)
        version = patch.object(world, 'read_json', return_value=game.version)
        self.version = version.start()
        self.addCleanup(version.stop)

    def flush_on_shutdown(self, data):
        def write_save(**kwargs):
            self.engine.terminate.assert_called_once_with()
            if data is not None:
                temp = self.game.save.with_suffix('.new')
                temp.write_bytes(data)
                temp.replace(self.game.save)
            return 0
        self.engine.wait.side_effect = write_save

    def test_shutdown_uses_new_checkpoint_and_restarts_without_death_probe(self):
        game = self.game
        game.case.update(steps=['rockslide', 'ice-lair'], fixture=dict(group='death', deaths=2, skull=True))
        game._spawn(*self.start, 'engine.log')
        command, _, env, _ = self.spawn.call_args.args
        self.assertIn('--preload', command)
        self.assertIn('HEROES_LADDER_TRIGGER', env)
        final = checkpoint(b'cavern')
        self.flush_on_shutdown(final)
        self.assertEqual(game.reload(), game.attach.return_value)
        self.engine.wait.assert_called_once()
        game.lite.wait.assert_called_once()
        self.assertEqual(self.saved.read_bytes(), final)
        self.spawn.assert_called_with(*self.start, 'reload-engine.log')
        self.version.assert_called_once_with(f'http://127.0.0.1:{game.web_port}/api/version')
        game.attach.assert_called_once_with('reload-lite.log')
        game.start_script.assert_not_called()

    def test_stale_corrupt_or_repeated_seed_cannot_restart(self):
        self.game._spawn(*self.start, 'engine.log')
        complete = checkpoint(b'cavern')
        corrupt = complete[:-1] + bytes([complete[-1] ^ 1])
        for data in (None, corrupt, checkpoint(b'seed')):
            with self.subTest(data=data):
                self.engine.terminate.reset_mock()
                self.flush_on_shutdown(data)
                with self.assertRaisesRegex(ValueError, 'Missing fresh cavern save'):
                    self.game.reload()
                self.assertFalse(self.saved.exists())
                self.assertEqual(self.spawn.call_count, 1)
                self.game.attach.assert_not_called()

    def test_disconnected_process_or_unclean_exit_is_not_a_checkpoint(self):
        self.game._spawn(*self.start, 'engine.log')
        self.game.lite.poll.return_value = 1
        with self.assertRaisesRegex(ValueError, 'disconnected'):
            self.game.reload()
        self.engine.terminate.assert_not_called()
        self.game.lite.poll.return_value = None
        self.engine.wait.return_value = 1
        with self.assertRaisesRegex(ValueError, 'failed to shut down'):
            self.game.reload()
        self.assertFalse(self.saved.exists())
        self.assertEqual(self.spawn.call_count, 1)
        self.game.attach.assert_not_called()

    def test_engine_revision_must_match_before_reattachment(self):
        self.game._spawn(*self.start, 'engine.log')
        self.flush_on_shutdown(checkpoint(b'cavern'))
        self.version.return_value = {'revision': 290}
        with self.assertRaisesRegex(ValueError, 'version changed'):
            self.game.reload()
        self.game.attach.assert_not_called()

    def test_refusals_that_stay_under_attack_use_cavern_save(self):
        self.game._spawn(*self.start, 'engine.log')
        self.game.case.update(steps=['ice-gloves'], outcome='block')
        for fixture in ('queen-untrained', 'queen-no-exit'):
            self.game.case['id'] = fixture
            self.game.lite.poll.return_value = 1
            with self.assertRaisesRegex(ValueError, 'disconnected'):
                self.game.reload()
        self.engine.terminate.assert_not_called()

    def test_other_stages_and_refusals_keep_standard_logout(self):
        with patch.object(world.LocalGame, 'reload', return_value={'tick': 99}) as original:
            for step, outcome in [('ice-kit', 'pass'), ('rockslide', 'pass'), ('ice-lair', 'block'),
                                  ('ice-gloves', 'pass'), ('ice-gloves', 'block')]:
                self.game.case.update(steps=[step], outcome=outcome)
                self.assertEqual(self.game.reload(), {'tick': 99})
            self.assertEqual(original.call_count, 5)
        self.spawn.assert_not_called()
