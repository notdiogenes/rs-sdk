"""Run a disposable real-time browser duel with one local Lite opponent."""
import argparse
import json
import os
from pathlib import Path
import secrets
import shutil
import signal
import subprocess
import tempfile
import time

from league import SETS, SAFETY, kits
from run import HERE, ROOT, stop

ENGINE = ROOT / 'server/engine'


def play(root, port, group, safety):
    bun = shutil.which('bun')
    if not bun or not (ROOT/'server/webclient/out/standard/client.js').is_file() or not (
            ENGINE/'data/pack/server/script.dat').is_file():
        raise RuntimeError('Install Bun and build the engine and standard browser client first')
    host = f'127.0.0.1:{port}'
    model = json.loads((HERE/'league-model.json').read_text())
    while True:
        profile = 'sp'+secrets.token_hex(8)
        names = ['sp'+secrets.token_hex(5)[:9] for _ in range(2)]
        out = root/profile
        out.mkdir(mode=0o700)
        selection = model[group][str(safety)]["generation"]
        manifest = out/'spec.json'
        seed = secrets.randbits(32)
        spec = dict(out=str(out), profile=profile, round=profile, names=names, host=host, seed=seed,
                    group=group, safety=safety, selection=selection, food=2, gear=kits(group, seed, 0), mobile=True)
        manifest.write_text(json.dumps(spec))
        env = dict(os.environ, RS_PVP_SPEC=str(manifest), NODE_PROFILE=profile,
                   NODE_TICKRATE='400', NODE_MEMBERS='true', WEB_PORT=str(port),
                   LOGIN_SERVER='false', EASY_STARTUP='false', WEB_TRANSPORT_WORKER='false',
                   BUILD_VERIFY='false', BUILD_LIVE_RELOAD='false', GE_ENABLED='false',
                   GE_DATABASE=str(out/'market.sqlite'), NODE_RATELIMIT_DEVICE_LOGIN='20')
        saves = ENGINE/'data/players'/profile
        saves.mkdir(mode=0o700, parents=True)
        children = []

        def spawn(path, cwd, log):
            with (out/log).open('w') as stream:
                children.append(subprocess.Popen([bun, path], cwd=cwd, env=env, stdout=stream,
                                                 stderr=subprocess.STDOUT, start_new_session=True))

        try:
            subprocess.run([bun, HERE/'seed.mjs'], cwd=ROOT, env=env, check=True)
            spawn('tools/lockstep/manual.ts', ENGINE, 'engine.log')
            while not (out/'reset').exists():
                if children[0].poll() is not None:
                    raise RuntimeError(f'Engine stopped, see {out}/engine.log')
                if len(children) == 1 and (out/'listening').exists():
                    spawn(HERE/'arena-bot.mjs', ROOT, 'bot.log')
                    print(f'http://{host}/  {group}  safety {safety}  {selection}', flush=True)
                if len(children) == 2 and children[1].poll() is not None and not (out/'stop').exists() and not (out/'bot-lost').exists():
                    (out/'bot-lost').touch()
                time.sleep(0.1)
            settings = json.loads((out/'reset').read_text())
            group, safety = settings['group'], settings['safety']
        finally:
            for process in reversed(children):
                stop(process)
            shutil.rmtree(saves)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8790)
    parser.add_argument('--group', choices=SETS, default='bis')
    parser.add_argument('--safety', type=int, choices=SAFETY, default=50)
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535:
        parser.error('Expected port 1024 through 65535')
    root = Path(tempfile.mkdtemp(prefix='rs-arena-')).resolve()
    print(f'Local round records in {root}', flush=True)

    def terminate(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, terminate)
    if hasattr(signal, "SIGHUP"):
        signal.signal(signal.SIGHUP, terminate)
    try:
        play(root, args.port, args.group, args.safety)
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
