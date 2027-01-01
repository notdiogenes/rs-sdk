import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch, call

import server as portal


class Watchdog(TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.object(portal, "DATA", root))
        self.busy = self.enterContext(patch.object(portal, "busy", return_value=False))
        self.invoke = self.enterContext(patch.object(portal, "invoke"))
        self.current = root / "current"
        self.current.mkdir()
        (self.current / "tuning.json").write_text("{}")
        self.run = portal.run_directory()
        self.run.mkdir(parents=True)
        self.assertEqual(portal.control("rotate")[0], 202)
        self.assertEqual(
            self.invoke.call_args_list,
            [
                call("systemctl", "--user", "enable", "--now", "rs-pvp-watch.timer"),
                call("systemctl", "--user", "start", "rs-pvp-job@rotate.service"),
            ],
        )
        self.invoke.reset_mock()

    def test_manual_study(self):
        self.busy.return_value = True
        self.assertEqual(portal.control("research")[0], 409)
        self.busy.return_value = False
        self.assertEqual(portal.control("research")[0], 202)
        self.invoke.assert_called_once_with(
            "systemctl", "--user", "start", "rs-pvp-job@research.service"
        )
        self.assertFalse(portal.watchdog_state()["enabled"])
        self.invoke.reset_mock()
        portal.watchdog()
        self.invoke.assert_not_called()
        with patch.object(portal, "activity", return_value="research"):
            self.assertEqual(portal.control("pause")[0], 202)
            self.invoke.assert_called_once_with(portal.CLI, "stop")

    def test_reload_recovers_only_idle_rotation(self):
        portal.watchdog()
        self.invoke.assert_called_once_with(
            "systemctl", "--user", "start", "rs-pvp-job@rotate.service"
        )
        self.assertEqual(portal.watchdog_state()["attempts"], 1)
        self.invoke.reset_mock()
        portal.publish_update("launcher")
        portal.watchdog()
        self.invoke.assert_not_called()
        portal.publish_update("complete")
        (self.run / "rotation.stop").touch()
        portal.watchdog()
        self.assertFalse(portal.watchdog_state()["enabled"])
        self.invoke.assert_not_called()

    def test_pause_disarms_recovery(self):
        self.assertEqual(portal.control("pause")[0], 202)
        self.invoke.assert_called_once_with(portal.CLI, "stop")
        self.invoke.reset_mock()
        portal.watchdog()
        self.invoke.assert_not_called()

    def test_change_of_release_or_mode(self):
        self.current.rename(self.current.parent / "old")
        self.current.symlink_to(self.current.parent / "old")
        portal.watchdog()
        self.invoke.assert_not_called()
        self.assertFalse(portal.watchdog_state()["enabled"])
        portal.control("rotate")
        with patch.object(portal, "capacity", return_value=1):
            self.assertEqual(portal.control("2")[0], 409)
            self.assertTrue(portal.watchdog_state()["enabled"])
        with patch.object(portal, "capacity", return_value=2):
            self.assertEqual(portal.control("2")[0], 202)
        self.assertFalse(portal.watchdog_state()["enabled"])

    def test_active_and_stalled(self):
        self.busy.return_value = True

        def sample(n):
            return json.dumps(
                dict(
                    fights=80,
                    status={"updated": "utc"},
                    pursuit=dict(fights=2),
                    wilderness=dict(fights=n),
                )
            )

        self.invoke.side_effect = [
            sample(1),
            sample(1),
            sample(2),
            sample(2),
            "1",
            "active",
            "",
        ]
        with patch.object(
            portal.time, "time", side_effect=[100, 120, 1920, 3720]
        ), patch.object(Path, "read_text", return_value="10000 0"):
            for _ in range(3):
                portal.watchdog()
            self.assertEqual(portal.watchdog_state()["saved"], 84)
            self.assertEqual(self.invoke.call_count, 3)
            portal.watchdog()
        self.invoke.assert_called_with(
            "systemctl", "--user", "--no-block", "restart", "rs-pvp-job@rotate.service"
        )
        self.assertEqual(portal.watchdog_state()["attempts"], 1)

    def test_failed_recovery_reported(self):
        self.invoke.side_effect = OSError()
        with self.assertRaises(OSError):
            portal.watchdog()
        self.assertEqual(portal.watchdog_state()["result"], "Recovery failed")
