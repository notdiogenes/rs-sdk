"""Reload must observe the reconnected Lite client's own advancing tick counter."""
from unittest import TestCase
from unittest.mock import Mock, patch

from local_game import LocalGame, stop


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
