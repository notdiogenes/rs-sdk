"""Reload must observe the reconnected Lite client's own advancing tick counter."""
from unittest import TestCase
from unittest.mock import Mock, patch

from local_game import LocalGame


class AttachmentTest(TestCase):
    def test_old_frame_does_not_anchor_new_client_ticks(self):
        game = LocalGame.__new__(LocalGame)
        game.bun, game.account, game.gateway_port = 'bun', 'test', 1234
        game.engine, game.task_env = None, {}
        game._spawn = Mock(return_value=Mock())
        frames = [dict(stateAge=age, state=dict(tick=tick, inGame=True, player={"hp": 90}))
                  for age, tick in [(2000, 903), (2, 1), (2, 2), (2, 3)]]

        def observe(callback, *_):
            self.assertIsNone(callback())
            self.assertIsNone(callback())
            self.assertIsNone(callback())
            return callback()

        with patch('local_game.time.monotonic', side_effect=[10, 10.1, 10.2, 10.3, 10.4]), \
             patch('local_game.read_json', side_effect=frames), patch('local_game.wait_for', observe):
            self.assertEqual(game.attach('reload-lite.log')['tick'], 3)


class CheckpointTest(TestCase):
    @staticmethod
    def save_bytes(version, payload=b'player'):
        from zlib import crc32
        body = b'\x20\x04' + version.to_bytes(2, 'big') + payload
        return body + crc32(body).to_bytes(4, 'big')

    def test_reload_waits_for_a_new_complete_save(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as directory:
            game = LocalGame.__new__(LocalGame)
            game.directory = game.candidate = Path(directory)
            game.save = game.directory / 'test.sav'
            game.save.write_bytes(self.save_bytes(6))
            game.start_script = Mock(return_value=Mock(wait=Mock(return_value=0)))
            game.lite = Mock()
            final = self.save_bytes(10)
            checkpoint = game.directory / 'checkpoint.sav'
            game.attach = Mock(side_effect=lambda _: checkpoint.read_bytes())
            writes = iter([b'', final[:6], final[:-1] + bytes([final[-1] ^ 1]), final])

            def flush(_):
                self.assertFalse(checkpoint.exists())
                game.save.write_bytes(next(writes))

            with patch('local_game.time.sleep', side_effect=flush):
                self.assertEqual(game.reload(), final)
            game.attach.assert_called_once_with('reload-lite.log')

    def test_complete_autosave_cannot_stand_in_for_logout(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from local_game import checkpoint_bytes
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'player.sav'
            path.write_bytes(self.save_bytes(10, b'earlier'))
            import os
            os.utime(path, (100, 100))
            previous = path.stat()
            self.assertIsNone(checkpoint_bytes(path, previous))
            path.unlink()
            self.assertIsNone(checkpoint_bytes(path, previous))
            replacement = path.with_suffix('.new')
            final = self.save_bytes(10, b'after logout')
            replacement.write_bytes(final)
            replacement.replace(path)
            self.assertEqual(checkpoint_bytes(path, previous), final)
