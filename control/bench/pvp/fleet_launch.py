"""Stage the pinned local build in the web service's private temporary directory."""
import hashlib
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def stage(dest):
    archive = dest/'fleet-runtime.tar.gz'
    digest = hashlib.sha256()
    with archive.open('xb') as stream:
        for part in sorted((HERE/'fleet-pack').glob('part-??')):
            chunk = part.read_bytes()
            digest.update(chunk)
            stream.write(chunk)
    if digest.hexdigest() != (HERE/'fleet-runtime.sha256').read_text().split()[0]:
        raise RuntimeError('Arena pack mismatch')
    subprocess.run(['tar', '--no-same-owner', '-xzf', archive, '-C', dest], check=True)
    archive.unlink()
    bench = dest/'control/bench/pvp'
    for pattern in ('*.py', '*-model.json', 'style-champion.json', 'opponent-history.json', 'arena-ratings.json', 'arena-roster.json', 'arena.html'):
        for path in HERE.glob(pattern):
            shutil.copyfile(path, bench/path.name)
    (bench/'frozen-range').mkdir()
    shutil.copyfile(HERE/'frozen-range/policies.json', bench/'frozen-range/policies.json')
    timed = Path('timed-close/policies.json')
    (bench/timed).parent.mkdir(parents=True)
    shutil.copyfile(HERE/timed, bench/timed)
    for model in ('unified', 'stride-stable'):
        (bench/model).mkdir()
        shutil.copyfile(HERE/model/'model.json', bench/model/'model.json')
    helpers = bench.parent/'script-project'
    helpers.mkdir()
    for name in ('local_game.py', 'suite.py'):
        shutil.copyfile(HERE.parent/'script-project'/name, helpers/name)
    for rel in ('server/engine/data/config', 'server/engine/data/raw', 'server/engine/public/client',
                'server/content/maps'):
        path = dest/rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.symlink_to(ROOT/rel, target_is_directory=True)
    return bench/'arena.py'


if __name__ == '__main__':
    directory = Path(sys.argv[1]).resolve()
    launcher = stage(directory)
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        port = listener.getsockname()[1]
    os.chdir(directory)
    os.execv(sys.executable, [sys.executable, '-B', '-u', str(launcher), '--fleet', '--port', str(port)])
