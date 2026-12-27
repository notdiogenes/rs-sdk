"""Exercise private launch guards with temporary tools and no network access."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent


@unittest.skipUnless(shutil.which('flock') and shutil.which('bash'), 'Linux host scripts')
class ArenaHostTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.env = dict(os.environ, HOME=temp.name, XDG_CACHE_HOME=temp.name,
                        PATH=temp.name+os.pathsep+os.environ['PATH'])
        self.tool('bun', 'test "$1" = --version && echo 1.3.14')
        self.tool('awk', 'echo 2048')
        self.rev = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=HERE, text=True).strip()

    def tool(self, name, text):
        path = self.home/name
        path.write_text('#!/bin/bash\nset -eu\n'+text+'\n')
        path.chmod(0o700)

    def invoke(self, name, *args):
        return subprocess.run(['bash', HERE/name, *args], input='bad archive', text=True,
                              capture_output=True, env=self.env, cwd=HERE)

    def test_preflight(self):
        self.assertEqual(self.invoke('host.sh', 'check', self.rev).returncode, 10)
        self.assertEqual(self.invoke('host.sh', 'check', '0'*40).returncode, 1)
        self.tool('awk', 'echo 800')
        deferred = self.invoke('host.sh', 'check', self.rev)
        self.assertEqual(deferred.returncode, 1)
        self.assertIn('Arena deferred', deferred.stderr)

    def test_invalid_archive_is_discarded(self):
        failed = self.invoke('host.sh', 'prepare', self.rev, '0'*64)
        self.assertNotEqual(failed.returncode, 0)
        self.assertIn('FAILED', failed.stdout)
        self.assertEqual([p.name for p in (self.home/'rs-sdk-arena').iterdir()], ['arena.lock'])

    def test_cached_forward_and_access_failure(self):
        self.tool('ssh', 'echo "$@" >> "$HOME/calls"')
        warm = self.invoke('connect.sh', 'player@host')
        self.assertEqual(warm.returncode, 0)
        check, play = (self.home/'calls').read_text().splitlines()
        self.assertIn('check '+self.rev, check)
        self.assertIn('-L 127.0.0.1:8790:127.0.0.1:8790 player@host', play)
        self.assertTrue(play.endswith('play '+self.rev))
        self.tool('ssh', 'exit 255')
        self.assertEqual(self.invoke('connect.sh', 'player@host').returncode, 255)
        self.assertEqual(self.invoke('connect.sh', '-invalid').returncode, 2)
