"""Reload must observe the reconnected Lite client's own advancing tick counter."""
from unittest import TestCase
from unittest.mock import Mock, patch

from local_game import LocalGame, stop


class AttachmentTest(TestCase):
    def test_logout_write_after_disconnect_is_captured(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as directory:
            game = LocalGame.__new__(LocalGame)
            game.directory = game.candidate = Path(directory)
            game.save = game.directory / "player.sav"
            game.save.write_bytes(b"seed")
            game.start_script = Mock()
            game.start_script.return_value.wait.return_value = 0
            game.lite = Mock()

            def reattach(_):
                game.lite.wait.assert_called_once()
                game.save.write_bytes(b"after logout")
                return {"tick": 3}

            game.attach = reattach
            self.assertEqual(game.reload(), {"tick": 3})
            self.assertEqual((game.directory / "checkpoint.sav").read_bytes(), b"after logout")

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


class WorkerCleanupTest(TestCase):
    def test_no_resume_signal_on_windows(self):
        worker = Mock()
        worker.poll.return_value = None
        with patch('local_game.signal', object()):
            stop(worker)
        worker.send_signal.assert_not_called()
        worker.terminate.assert_called_once()
        worker.wait.assert_called_once()

    def test_resume_suspended_worker_before_termination(self):
        worker = Mock()
        worker.poll.return_value = None
        with patch('local_game.signal') as signals:
            stop(worker)
        worker.send_signal.assert_called_once_with(signals.SIGCONT)
        worker.terminate.assert_called_once()


class LocalFixtureTest(TestCase):
    def test_engine_preload_follows_manifest_and_scope(self):
        from pathlib import Path
        helper = Path(__file__).resolve()
        game = LocalGame(Path.cwd(), Path.cwd(), "bun", Path.cwd(), 1, "sp123456789")
        with self.assertRaises(ValueError):
            game.prepare_engine(helper, {}, [])
        with self.assertRaises(ValueError):
            game.prepare_engine(helper, {"LOGIN_SERVER": "true"}, [helper])
        game.scope = {"preloads": set()}
        with self.assertRaises(ValueError):
            game.prepare_engine(helper, {}, [helper])
        game.scope["preloads"].add(helper)
        game.prepare_engine(helper, {"RS_BENCH_TEST": "yes"}, [helper])
        self.assertEqual(game.engine_args, ["--preload", helper])
        self.assertEqual(game.engine_env, {"RS_BENCH_TEST": "yes"})
        self.assertNotIn("RS_BENCH_TEST", game.task_env)
        game.processes.append(Mock())
        with self.assertRaises(ValueError):
            game.prepare_engine(helper, {}, [helper])

    def test_optional_shared_lite_assets_preserve_account_isolation(self):
        from pathlib import Path
        root = Path.cwd()
        def game(name):
            return LocalGame(root, root, 'bun', root / name, 1, name)
        with patch.dict('os.environ', {'RS_BENCH_LITE_CACHE_DIR': ''}):
            self.assertEqual(game('a').task_env['RS_LITE_CACHE_DIR'], str(root / 'a/cache'))
        with patch.dict('os.environ', {'RS_BENCH_LITE_CACHE_DIR': str(root / 'assets')}):
            first, second = game('a'), game('b')
            for world in (first, second):
                self.assertEqual(world.task_env['RS_LITE_CACHE_DIR'], str(root / 'assets'))
            self.assertNotEqual(first.save, second.save)
            self.assertNotEqual(first.bot_env, second.bot_env)
