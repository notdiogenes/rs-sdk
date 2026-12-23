"""Run locally with python3 -B -m unittest test_shared_bun. No sudo or live units."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import manager

HERE = Path(__file__).resolve().parent
BUN = shutil.which('bun')


@unittest.skipUnless(BUN and Path('/proc/self/exe').exists(), 'Linux and Bun required')
class SharedRuntime(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.bun = self.root / 'bun'
        self.alias = self.root / 'game-bun'
        shutil.copyfile(BUN, self.bun)
        self.bun.chmod(0o755)
        os.link(self.bun, self.alias)
        self.web = self.launch(self.bun)
        self.reply = subprocess.CompletedProcess([], 0, stdout=str(self.web.pid))

    def launch(self, path):
        process = subprocess.Popen([path, '--no-env-file', '-e', 'setInterval(() => {}, 1000)'])
        self.addCleanup(self.close, process)
        return process

    @staticmethod
    def close(process):
        process.kill()
        process.wait(timeout=5)

    def prepare(self):
        # Same file via a second path stands in for the unit's private bind mount.
        # Exercise the actual Bun identity probe without invoking sudo.
        return subprocess.run(['bash', '-ec', """
            source ./shared-bun.sh
            systemctl() {
                [[ "$*" == 'show rs-sdk-public-status.service --property=MainPID --value' ]] || return 1
                echo "$webpid"
            }
            sudo() {
                [[ $1 == systemd-run ]] || return 1
                while (( $# )) && [[ $1 != "$alias" ]]; do shift; done
                (( $# )) || return 1
                "$@"
            }
            prepare_shared_bun "$alias" "$conf"
        """], cwd=HERE, capture_output=True, text=True, env=dict(
            os.environ, webpid=str(self.web.pid), alias=str(self.alias), conf=str(self.root / 'test.conf')))

    def test_same_file_then_identical_copy(self):
        result = self.prepare()
        self.assertEqual(result.returncode, 0, result.stderr)
        config = (self.root / 'test.conf').read_text()
        self.assertEqual(config, f'[Service]\nBindReadOnlyPaths=-{self.bun}:{self.alias}\n')
        game = self.launch(self.alias)
        with patch.object(manager.subprocess, 'run', return_value=self.reply):
            self.assertTrue(manager.same_runtime(game.pid))
        self.close(game)
        self.alias.unlink()
        shutil.copy2(self.bun, self.alias)
        other = self.launch(self.alias)
        with patch.object(manager.subprocess, 'run', return_value=self.reply):
            self.assertFalse(manager.same_runtime(other.pid))
        self.assertNotEqual(self.prepare().returncode, 0)
        self.assertEqual((self.root / 'test.conf').read_text(), config)

    def test_web_unavailable(self):
        self.close(self.web)
        self.assertNotEqual(self.prepare().returncode, 0)
        self.assertFalse((self.root / 'test.conf').exists())
        with patch.object(manager.subprocess, 'run', return_value=self.reply):
            self.assertIsNone(manager.same_runtime(os.getpid()))
        with patch.object(manager.subprocess, 'run', side_effect=subprocess.TimeoutExpired('show', 2)):
            self.assertIsNone(manager.same_runtime(os.getpid()))
