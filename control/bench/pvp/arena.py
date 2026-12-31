"""Run a disposable real-time browser duel with one local opponent."""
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

# Player-facing releases are independent of each trainer's generation count.
RELEASES = {'pursuit': 8, 'reaper': 7, 'depth': 6, 'rush': 5}
OBSERVED = {
    'stride': (15, 'stride-stable/model.json'),
    'break-contact': (14, 'unified/model.json'),
    'blue': (13, 'ice-pursuit-v13-model.json'),
    'timed': (12, 'timed-close/policies.json'),
    'frozen-range': (11, 'frozen-range/policies.json'),
    'interceptor': (10, 'interceptor-model.json'),
    'adaptive': (9, 'adaptive-sara-model.json'),
}
ROSTER = json.loads((HERE/'arena-roster.json').read_text())
FLEET_OPPONENTS = ROSTER['names']


def fleet_ladder():
    ratings = json.loads((HERE/'arena-ratings.json').read_text())
    return dict(ROSTER, ratings=ratings)


def round_policy(policy, deathmatch):
    if not deathmatch:
        return policy
    result = dict(policy, flee=0, close=0, ahead=[0, 0])
    if 'tickRows' in policy:
        result['tickRows'] = [[burst, eat, 0, strength] for burst, eat, _, strength in policy['tickRows']]
    if 'openingAgainst' in policy:
        opening = policy['openingAgainst']
        result['openingAgainst'] = dict(opening, plan=round_policy(opening['plan'], True))
    return result


def feint_policy(safety, deathmatch):
    # Compose the same actor as the style experiment without any training
    # dependencies on the Fleet host. Keep the selected safety's base policy.
    def saved(name):
        return json.loads((HERE/(name+'.json')).read_text())

    base = saved('tri-rl-model')[str(safety)]['policy']
    champion = saved('style-champion')
    timing = saved('freeze-selective-model')[str(safety)]
    # The trained setup observes pursuit with a zero-margin, all-zero
    # predictor. Ties leave the normal chase controller in charge.
    passive = [[0.] * len(row) for row in saved('runner-model')['weights']]
    return dict(base, network=dict(base['network'], opponent=saved('opponent-history')),
                interventions=[], offense=champion['offense'], intercept=saved('intercept-signal-model'),
                freeze=dict(timing, queue='retry', deathmatch=deathmatch),
                pursuit=dict(weights=passive, margin=0., safety=safety),
                walkUnder=dict(safety=safety, probe='tight', adaptive=saved('adaptive-model'),
                               differential=saved('postfreeze-model'), strike=saved('strike-model'),
                               cover=champion['cover']))


def fleet_match(group, safety, deep=False, deathmatch=False, mid=False):
    from loadouts import CONTENDERS, BIS, TRIBRID
    if group in OBSERVED:
        from loadouts import ANCIENT_GOONDELF, GOONDELF
        if not deep or safety != 50:
            raise ValueError(f'{group.title()} qualified for level 22 or 30 at safety 50')
        version, filename = OBSERVED[group]
        if group in ('break-contact', 'stride'):
            from hashlib import sha256
            from ice_pursuit_v13 import policy
            frozen = (HERE/filename).read_bytes()
            model = json.loads(frozen)
            base = HERE/'ice-pursuit-v13-model.json'
            expected = 'db130208ecd5cad39ad594c14b8a63665b376c6673f4db13aefe683adc0939f4' if group == 'stride' else 'f56fba1375c477c11f36c981f15f0cebb4c6f06c0df1f7c462ab8c8084b446e0'
            if (sha256(frozen).hexdigest() != expected
                    or sha256(base.read_bytes()).hexdigest() != model['baseSHA256']):
                raise ValueError('Unified checkpoint changed since Arena qualification')
            return [dict(ANCIENT_GOONDELF, midReplay=mid)] * 2, dict(
                selection=group, generation=version, policy=policy(deathmatch, base), weights=model['weights'])
        if group == 'blue':
            from ice_pursuit_v13 import policy
            return [dict(ANCIENT_GOONDELF, midReplay=mid)] * 2, dict(
                selection=group, generation=version, policy=policy(deathmatch, HERE/filename))
        _, parent = fleet_match('pursuit', safety, True, deathmatch)
        trained = json.loads((HERE/filename).read_text())
        if group == 'timed':
            trained = trained['deathmatch' if deathmatch else 'escape']
        elif group == 'frozen-range':
            trained = trained['deathmatch' if deathmatch else 'escape']['range']
        kit = ANCIENT_GOONDELF if group in ('frozen-range', 'timed') else GOONDELF
        return [dict(kit, midReplay=mid)] * 2, dict(selection=group, generation=version,
                  policy=dict(parent['policy'], adaptive=trained))
    if mid:
        raise ValueError('Level 22 requires a Goondelf kit opponent')
    if group in RELEASES:
        gear, bot = fleet_match('frontier', safety, deep, deathmatch)
        policy = bot['policy']
        data = json.loads((HERE/'arena-releases-model.json').read_text())
        level = '30' if deep else '1'
        if group == 'pursuit' and deep and not deathmatch and safety == 50:
            policy['chase'] = 'selective'
        if group in ('rush', 'depth') and deep and not deathmatch:
            policy['rushRead'] = data['rushRead']
        if group == 'depth':
            policy['population'] = data['depth'+level]
        if group == 'reaper':
            policy['population'] = data['reaper']
            if not deathmatch:
                opening = data['opening'+level]
                if safety != 50:
                    # Preserve the requested safety's eating and retreat decisions.
                    del opening['tickRows']
                if not deep:
                    policy['walkUnder']['cover'] = opening.pop('cover')
                policy.update(opening)
        return gear, dict(selection=group, generation=RELEASES[group], policy=policy)
    if group == 'frontier':
        # The Fleet runtime contains no NumPy or benchmark dependencies.
        gear, tactical = fleet_match('field', safety, deep, deathmatch)
        policy = dict(feint_policy(safety, deathmatch), confirmProtection=not deathmatch,
                      hybrid=dict(opening=tactical['policy']['field'], signal='probe', pressure='guard',
                                  timing='punish'))
        return gear, dict(selection='frontier', generation=4, policy=policy)
    if group == 'feint':
        return [dict(TRIBRID, field=True)] * 2, dict(selection='feint', generation=3,
                                                    policy=feint_policy(safety, deathmatch))
    if group == 'field':
        base = json.loads((HERE/'tri-rl-model.json').read_text())[str(safety)]
        model = json.loads((HERE/'field-model.json').read_text())
        key = f'{safety}/{int(deep)}/{int(deathmatch)}'
        policy = dict(base['policy'], field=model['choices'][key])
        return [dict(TRIBRID, field=True)] * 2, dict(selection='field', generation=model['generation'], policy=policy)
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
        return [BIS, BIS], selections()['bis'][safety]
    raise ValueError('Unknown Fleet Desk opponent')


def fleet_seeds():
    # saveName depends on the kit, side and spawn, never on tactics or KO rules.
    for group in FLEET_OPPONENTS:
        if group in OBSERVED:
            # One pair of spawns per staff.
            if group not in ('adaptive','frozen-range'):
                continue
            for mid in (False, True):
                gear, _ = fleet_match(group, 50, True, mid=mid)
                yield dict(gear=[dict(k, deep=True) for k in gear])
            continue
        for deep in (False, True):
            gear, _ = fleet_match(group, 50, deep)
            yield dict(gear=[dict(k, deep=deep) for k in gear])


def play(root, port, group, safety, fleet=False, deep=False, deathmatch=False):
    bun = shutil.which('bun')
    if not bun or not (ROOT/'server/webclient/out/standard/client.js').is_file() or not (
            ENGINE/'data/pack/server/script.dat').is_file():
        raise RuntimeError('Install Bun and build the engine and standard browser client first')
    host = f'127.0.0.1:{port}'
    drill = 'auto'
    model = selections()
    ladder = fleet_ladder() if fleet else None

    def prepare(profile, names, group, safety, deep, deathmatch, drill, initial=False, mid=False):
        round_id = profile if initial else 'sp'+secrets.token_hex(8)
        out = root/round_id
        out.mkdir(mode=0o700)
        manifest = out/'spec.json'
        seed = secrets.randbits(32)
        gear, opponent = (fleet_match(group, safety, deep, deathmatch, mid)
                          if fleet or group in ('tri', 'field', 'feint', 'frontier', *RELEASES) else (kits(group, seed, 0), model[group][safety]))
        gear = [dict(k, deep=deep, deathmatch=deathmatch) for k in gear]
        opponent = dict(opponent, policy=round_policy(opponent['policy'], deathmatch))
        if group == 'field' and drill != 'auto':
            opponent['policy'] = dict(opponent['policy'], field=drill)
        spec = dict(ladder=ladder, drill=drill, mid=mid, deep=deep, deathmatch=deathmatch, fleet=fleet, out=str(out), profile=profile, round=round_id, names=names, host=host, seed=seed,
                    group=group, safety=safety, food=2, gear=gear, mobile=True, **opponent)
        if fleet and initial:
            # The existing schedule seeder deduplicates identical saves by filename.
            schedule = out/'seeds.json'
            schedule.write_text(json.dumps(list(fleet_seeds())))
            spec['schedule'] = str(schedule)
        if initial or not fleet:
            manifest.write_text(json.dumps(spec))
            subprocess.run([bun, HERE/('seed.js' if fleet else 'seed.mjs')], cwd=ROOT,
                           env=dict(os.environ, RS_PVP_SPEC=str(manifest)), check=True)
        return out, spec

    while True:
        profile = 'sp'+secrets.token_hex(8)
        names = ['sp'+secrets.token_hex(5)[:9] for _ in range(2)]
        saves = ENGINE/'data/players'/profile
        saves.mkdir(mode=0o700, parents=True)
        try:
            out, spec = prepare(profile, names, group, safety, deep, deathmatch, drill, initial=True)
        except BaseException:
            shutil.rmtree(saves)
            raise
        manifest = out/'spec.json'
        env = dict(os.environ, RS_PVP_SPEC=str(manifest), NODE_PROFILE=profile,
                   NODE_TICKRATE='400', NODE_MEMBERS='true', WEB_PORT=str(port),
                   LOGIN_SERVER='false', EASY_STARTUP='false', WEB_TRANSPORT_WORKER='false',
                   BUILD_VERIFY='false', BUILD_LIVE_RELOAD='false', GE_ENABLED='false',
                   GE_DATABASE=str(out/'market.sqlite'), NODE_RATELIMIT_DEVICE_LOGIN='20')
        children = []
        # Only the packaged engine runs without a separate bot process.
        # A byte after each atomic file handoff wakes this launcher. EOF
        # also wakes it if the engine exits unexpectedly.
        reader = writer = None

        def spawn(path, cwd, log):
            with (out/log).open('w') as stream:
                children.append(subprocess.Popen([bun, path], cwd=cwd, env=env, stdout=stream,
                                                 stderr=subprocess.STDOUT, start_new_session=True,
                                                 pass_fds=() if writer is None else (writer,)))

        try:
            if fleet:
                reader, writer = os.pipe()
                env['RS_PVP_NOTIFY_FD'] = str(writer)
            spawn('engine/manual.js' if fleet else 'tools/lockstep/manual.ts', ENGINE, 'engine.log')
            if writer is not None:
                os.close(writer)
                writer = None
            announced = False
            retired = None
            while not (out/'restart').exists():
                if children[0].poll() is not None:
                    raise RuntimeError(f'Engine stopped, see {out}/engine.log')
                if not announced and (out/'listening').exists():
                    announced = True
                    if fleet:
                        (ROOT/'listening').write_text(str(port))
                    else:
                        spawn(HERE/'arena-bot.mjs', ROOT, 'bot.log')
                    print(f"http://{host}/  {group}  safety {safety}  {spec['selection']}", flush=True)
                if len(children) == 2 and children[1].poll() is not None and not (out/'stop').exists() and not (out/'bot-lost').exists():
                    (out/'bot-lost').touch()
                if (out/'reset').exists():
                    settings = json.loads((out/'reset').read_text())
                    # Another request confirms the engine consumed the previous handoff.
                    # Keep the initial directory with the seeds and engine log.
                    if fleet and retired and retired.name != profile:
                        shutil.rmtree(retired)
                    retired = out
                    out, spec = prepare(profile, names, **settings)
                    # Publish only after the round settings and policy are complete.
                    (retired/'pending').write_text(json.dumps(spec))
                    (retired/'pending').replace(retired/'next')
                if reader is None:
                    time.sleep(0.04)
                elif not os.read(reader, 1):
                    raise RuntimeError(f'Engine stopped, see {out}/engine.log')
            group, safety, deep, deathmatch, drill = (spec[k] for k in ('group', 'safety', 'deep', 'deathmatch', 'drill'))
        finally:
            for fd in (reader, writer):
                if fd is not None:
                    os.close(fd)
            for process in reversed(children):
                stop(process)
            shutil.rmtree(saves)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8790)
    parser.add_argument('--group', choices=[*SETS, 'tri', 'field', 'feint', 'frontier', *RELEASES], default='bis')
    parser.add_argument('--safety', type=int, choices=SAFETY, default=50)
    parser.add_argument('--fleet', action='store_true')
    parser.add_argument('--deep', action='store_true')
    parser.add_argument('--deathmatch', action='store_true')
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
        play(root, args.port, ROSTER['frontier'] if args.fleet else args.group,
             50 if args.fleet else args.safety, args.fleet, args.fleet or args.deep, args.deathmatch)
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
