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

from arena_model import selections
from league import SETS, SAFETY, kits
from run import HERE, ROOT, stop

ENGINE = ROOT / 'server/engine'


def fleet_match(group, safety):
    from loadouts import CONTENDERS, BIS, TRIBRID
    if group == 'tri':
        saved = json.loads((HERE/'tri-model.json').read_text())
        return [TRIBRID, TRIBRID], dict(selection='tri', generation=saved['generation'],
                                      policy=saved['champions'][str(safety)])
    guest = CONTENDERS['mixed']
    if group == 'mixed':
        saved = json.loads((HERE/'tick-model.json').read_text())
        return [guest, guest], dict(selection='tick', generation=saved['generation'],
                                    policy=saved['champions']['mixed'][str(safety)])
    if group == 'bis':
        return [guest, BIS], selections()['bis'][safety]
    raise ValueError('Unknown Fleet Desk opponent')


def play(root, port, group, safety, fleet=False):
    bun = shutil.which('bun')
    if not bun or not (ROOT/'server/webclient/out/standard/client.js').is_file() or not (
            ENGINE/'data/pack/server/script.dat').is_file():
        raise RuntimeError('Install Bun and build the engine and standard browser client first')
    host = f'127.0.0.1:{port}'
    model = selections()
    while True:
        profile = 'sp'+secrets.token_hex(8)
        names = ['sp'+secrets.token_hex(5)[:9] for _ in range(2)]
        out = root/profile
        out.mkdir(mode=0o700)
        manifest = out/'spec.json'
        seed = secrets.randbits(32)
        gear, opponent = fleet_match(group, safety) if fleet or group == 'tri' else (kits(group, seed, 0), model[group][safety])
        spec = dict(fleet=fleet, out=str(out), profile=profile, round=profile, names=names, host=host, seed=seed,
                    group=group, safety=safety, food=2, gear=gear, mobile=True, **opponent)
        manifest.write_text(json.dumps(spec))
        env = dict(os.environ, RS_PVP_SPEC=str(manifest), NODE_PROFILE=profile,
                   NODE_TICKRATE='400', NODE_MEMBERS='true', WEB_PORT=str(port),
                   LOGIN_SERVER='false', EASY_STARTUP='false', WEB_TRANSPORT_WORKER='false',
                   BUILD_VERIFY='false', BUILD_LIVE_RELOAD='false', GE_ENABLED='false',
                   GE_DATABASE=str(out/'market.sqlite'), NODE_RATELIMIT_DEVICE_LOGIN='20')
        saves = ENGINE/'data/players'/profile
        saves.mkdir(mode=0o700, parents=True)
        if fleet:
            env['BUN_JSC_useJIT'] = 'false'
        children = []

        def spawn(path, cwd, log):
            with (out/log).open('w') as stream:
                children.append(subprocess.Popen([bun, *(['--smol'] if fleet else []), path], cwd=cwd, env=env, stdout=stream,
                                                 stderr=subprocess.STDOUT, start_new_session=True))

        try:
            subprocess.run([bun, HERE/('seed.js' if fleet else 'seed.mjs')], cwd=ROOT, env=env, check=True)
            spawn('engine/manual.js' if fleet else 'tools/lockstep/manual.ts', ENGINE, 'engine.log')
            while not (out/'reset').exists():
                if children[0].poll() is not None:
                    raise RuntimeError(f'Engine stopped, see {out}/engine.log')
                if len(children) == 1 and (out/'listening').exists():
                    spawn(HERE/('arena-bot.js' if fleet else 'arena-bot.mjs'), ROOT, 'bot.log')
                    if fleet:
                        (ROOT/'listening').write_text(str(port))
                    print(f"http://{host}/  {group}  safety {safety}  {opponent['selection']}", flush=True)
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
    parser.add_argument('--group', choices=[*SETS, 'tri'], default='bis')
    parser.add_argument('--safety', type=int, choices=SAFETY, default=50)
    parser.add_argument('--fleet', action='store_true')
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
        play(root, args.port, 'tri' if args.fleet else args.group, args.safety, args.fleet)
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
