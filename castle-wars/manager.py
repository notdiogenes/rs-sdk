"""One fixed action per systemd socket connection. Installed as a root-owned file."""
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import stat
import sys
import tarfile
import tempfile

PREFIX = Path('/opt/rs-castle-wars')
UNIT = 'rs-castle-wars.service'
ACTIONS = ('status', 'start', 'stop', 'restart', 'update')
LIMIT = 16 * 1024 * 1024


class Refused(Exception):
    pass


def systemctl(*args):
    return subprocess.run(['/usr/bin/systemctl', *args, UNIT], check=True, timeout=27,
                          stdout=subprocess.PIPE, text=True).stdout


def same_runtime(game_pid):
    """Observation only. Game lifecycle operations never require Fleet Desk."""
    try:
        web_pid = int(subprocess.run(
            ['/usr/bin/systemctl', 'show', '--property=MainPID', '--value', 'rs-sdk-public-status.service'],
            check=True, capture_output=True, text=True, timeout=2).stdout)
        if web_pid > 0 and game_pid:
            return os.path.samefile(f'/proc/{game_pid}/exe', f'/proc/{web_pid}/exe')
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    return None


def snapshot():
    raw = systemctl('show', '--property=ActiveState,MainPID,MemoryCurrent,CPUUsageNSec')
    fields = dict(line.split('=', 1) for line in raw.splitlines())
    def number(name):
        value = fields.get(name, '')
        return int(value) if value.isdecimal() and int(value) < 2**63 else None
    return dict(state=fields['ActiveState'], pid=number('MainPID'), memory=number('MemoryCurrent'),
                cpuNs=number('CPUUsageNSec'))


def read_asset(directory, name, limit):
    # Only regular files in the fixed release directory. Never follow links.
    fd = os.open(directory / name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_size > limit:
            raise Refused('Invalid release file')
        return stream.read(limit + 1)


def digest(directory):
    line = read_asset(directory, 'runtime.sha256', 100).decode('ascii')
    match = re.fullmatch(r'([0-9a-f]{64})  runtime\.tar\.gz\n?', line)
    if not match:
        raise Refused('Invalid release checksum')
    return match[1]


def unpack(data, destination):
    # Only materialize ordinary files in the game tree. Ignore archive modes,
    # ownership and timestamps. Configuration is always copied from the host.
    total = 0
    with tarfile.open(fileobj=io.BytesIO(data), mode='r|gz') as archive:
        for index, item in enumerate(archive):
            path = Path(item.name)
            total += item.size
            if (index >= 512 or total > LIMIT * 3 or item.size < 0 or
                    path.is_absolute() or '..' in path.parts or not path.parts or
                    path.parts[0] not in ('engine', 'content') or
                    path.parts[:3] == ('engine', 'data', 'config') or
                    not (item.isdir() or item.isreg())):
                raise Refused('Invalid release contents')
            if item.isdir():
                continue
            target = destination / path
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(item) as source, target.open('xb') as output:
                shutil.copyfileobj(source, output)
    for asset in ('engine/app.js', 'engine/start.ts', 'engine/client/client.js',
                  'engine/data/pack/server/frame-delays.dat', 'engine/view/client.ejs'):
        if not (destination / asset).is_file():
            raise Refused('Incomplete release')


def install(directory, checksum):
    data = read_asset(directory, 'runtime.tar.gz', LIMIT)
    if hashlib.sha256(data).hexdigest() != checksum:
        raise Refused('Release checksum mismatch')
    game = PREFIX / 'game'
    backup = PREFIX / '.castle-previous'
    if backup.exists():
        raise Refused('Previous update needs inspection')
    with tempfile.TemporaryDirectory(dir=PREFIX) as folder:
        staged = Path(folder) / 'game'
        unpack(data, staged)
        shutil.copytree(game / 'engine/data/config', staged / 'engine/data/config')
        (staged / '.release').write_text(checksum)
        if snapshot()['state'] != 'inactive':
            raise Refused('Stop Castle Wars before updating')
        game.rename(backup)
        try:
            staged.rename(game)
        except BaseException:
            backup.rename(game)
            raise
        shutil.rmtree(backup)


def manage(action, directory):
    if action not in ACTIONS:
        raise Refused('Unknown action')
    lock = os.open(PREFIX, os.O_DIRECTORY | os.O_RDONLY)
    try:
        if action != 'status':
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Refused('Another operation is in progress')
        info = snapshot()
        if action == 'update':
            if info['state'] != 'inactive':
                raise Refused('Stop Castle Wars before updating')
            install(directory, digest(directory))
        elif action != 'status':
            if action == 'restart' and info['state'] != 'active':
                raise Refused('Castle Wars is not running')
            if action == 'start' and info['state'] not in ('inactive', 'failed'):
                raise Refused('Castle Wars is not stopped')
            systemctl(action)
            info = snapshot()
        if action == 'status' and info['state'] == 'active':
            info['sharedBun'] = same_runtime(info['pid'])
        # A missing sync checkout must never prevent an emergency stop.
        try:
            info['current'] = (PREFIX / 'game/.release').read_text() == digest(directory)
        except (OSError, Refused, UnicodeError):
            info['current'] = False
        return info
    finally:
        os.close(lock)


def main():
    os.umask(0o022)
    line = sys.stdin.buffer.readline(16)
    action = next((name for name in ACTIONS if line == (name + '\n').encode()), None)
    if not action:
        print(json.dumps({'error': 'Unknown action'}))
        return
    if action != 'status':
        print('Fleet Desk requested', action, file=sys.stderr, flush=True)
    try:
        reply = manage(action, Path(sys.argv[1]))
    except Refused as exc:
        reply = {'error': str(exc)}
    except Exception as exc:
        print(type(exc).__name__, file=sys.stderr)
        reply = {'error': 'Castle Wars operation failed'}
    if action != 'status':
        print(action, reply.get('error', 'completed'), file=sys.stderr)
    print(json.dumps(reply))


if __name__ == '__main__':
    main()
