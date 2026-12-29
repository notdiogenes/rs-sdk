"""Run only disposable local PvP simulations. Outputs are private and never reused."""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import secrets
import shutil
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent / "script-project"))
from local_game import LocalGame, read_json, stop, wait_for

def run(out, mode, seed, rounds, food, safety, schedule=None, policy=None, mobile=None, gear=None, networks=None, *, runner=None):
    out.mkdir(mode=0o700)
    names = ["sp" + secrets.token_hex(5)[:9] for _ in range(2)]
    game = LocalGame(ROOT, ROOT, shutil.which("bun"), out, None, names[0])
    game.simulate(seed, [], None)
    game.profile_dir.mkdir(parents=True)
    try:
        spec = dict(food=food, safety=safety, mode=mode, seed=seed, names=names, rounds=rounds, out=str(out),
                    host=f"127.0.0.1:{game.web_port}", profile=game.profile)
        if mobile is not None:
            if food != 2 or policy is not None:
                raise ValueError("Mobile fixture requires two sharks")
            spec["mobile"] = mobile
        if runner is not None:
            if not mobile or schedule or runner not in ('immediate', 'short', 'reactive'):
                raise ValueError('Expected an unscheduled mobile runner replay')
            spec['replayRunner'] = runner
        if gear is not None:
            if not mobile or len(gear) != 2:
                raise ValueError('Equipment requires two mobile fighters')
            spec['gear'] = gear
        if policy is not None:
            if food != 2 or schedule is not None:
                raise ValueError('Learned replay requires two sharks per fighter')
            spec['policy'] = policy
        if schedule is not None:
            if mode != "direct" or len(schedule) != rounds:
                raise ValueError("Expected one scheduled matchup per direct round")
            if networks is not None:
                spec['networks'] = str(out/'networks.json')
                (out/'networks.json').write_text(json.dumps(networks))
            spec["schedule"] = str(out / "schedule.json")
            (out / "schedule.json").write_text(json.dumps(schedule))
        (out / "spec.json").write_text(json.dumps(spec))
        env = dict(GE_ENABLED="false" if mode == "direct" else "true", NODE_PROFILE=game.profile, NODE_PORT=str(game.engine_port), WEB_PORT=str(game.web_port),
                   WEB_MANAGEMENT_PORT=str(game.management_port), HISCORES_WEB_PORT=str(game.hiscores_port),
                   NODE_TICKRATE="400", NODE_MEMBERS="true", NODE_RATELIMIT_DEVICE_LOGIN="20",
                   LOGIN_SERVER="false", EASY_STARTUP="false", WEB_TRANSPORT_WORKER="false",
                   BUILD_VERIFY="false", BUILD_LIVE_RELOAD="false", GE_DATABASE=str(out / "market.sqlite"),
                   RS_BENCH_SIM=json.dumps(dict(game.simulation, pvp=spec)), RS_PVP_SPEC=str(out / "spec.json"))
        engine_dir = ROOT / "server/engine"
        def launch(cmd, cwd, log):
            return game._spawn([game.bun, *cmd], cwd, env, log)
        setup = launch([HERE / "seed.mjs"], ROOT, "seed.log")
        if setup.wait():
            raise RuntimeError("See seed.log")
        engine = launch(["tools/lockstep/engine.ts"], engine_dir, "engine.log")
        if mode == "direct":
            if engine.wait():
                raise RuntimeError(f"See {out}/engine.log")
            return json.loads((out / "result.json").read_text())
        wait_for(lambda: read_json("http://" + spec["host"] + "/api/version"), [engine], 90, "Engine startup failed")
        client = launch([HERE / "fight.mjs"], ROOT, "lite.log")
        while client.poll() is None:
            if engine.poll() is not None:
                raise RuntimeError("Engine exited")
            time.sleep(0.02)
        if client.returncode:
            raise RuntimeError(f"See {out}/lite.log")
        return json.loads((out / "result.json").read_text())
    finally:
        for child in reversed(game.processes):
            stop(child)
        shutil.rmtree(game.profile_dir)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("--mode", choices=["full", "arena", "direct"], default="full")
    parser.add_argument("--seed", type=int, default=101)
    parser.add_argument("--rounds", type=int, default=1)
    parser.add_argument("--jobs", type=int, choices=range(1,5), default=1)
    parser.add_argument("--food", type=int, default=0, help="Sharks per fighter (0..28)")
    parser.add_argument("--safety", type=int, nargs=2, default=[25, 75], metavar=("A", "B"))
    parser.add_argument("--model", type=Path, help="Frozen eating policy for fighter A")
    args = parser.parse_args()
    policy = None
    if args.model:
        model = json.loads(args.model.read_text())
        if args.food != 2 or str(args.safety[0]) not in model:
            parser.error("Use two sharks and a trained safety setting for A")
        policy = model[str(args.safety[0])]['policy']
        if len(policy) != 3 or any(type(x) is not int or not 1 <= x <= 99 for x in policy):
            parser.error("Invalid thresholds")
    if not 0 <= args.food <= 28 or any(not 0 <= v <= 100 for v in args.safety):
        parser.error("Use 0..28 food and 0..100 for both safety settings")
    if not 1 <= args.jobs <= args.rounds or not 0 <= args.seed < 2**53-args.rounds:
        parser.error("Use a nonnegative safe seed and at least one round per worker")
    if args.mode != "direct" and args.rounds != 1:
        parser.error("Full and arena modes use one encounter per invocation")
    out = args.out.resolve()
    start = time.monotonic()
    if args.jobs == 1:
        result = run(out, args.mode, args.seed, args.rounds, args.food, args.safety, policy=policy)
    else:
        out.mkdir(mode=0o700)
        boundaries = [i*args.rounds//args.jobs for i in range(args.jobs+1)]
        with ThreadPoolExecutor(args.jobs) as pool:
            work = [pool.submit(run, out / str(i), args.mode, args.seed+a, b-a, args.food, args.safety, policy=policy)
                    for i,(a,b) in enumerate(zip(boundaries, boundaries[1:]))]
            batches = [task.result() for task in work]
        result = dict(mode=args.mode, rounds=args.rounds, ticks=sum(r["ticks"] for r in batches))
    elapsed = time.monotonic()-start
    summary = {k:v for k,v in result.items() if k != "results"}
    summary.update(jobs=args.jobs, totalSeconds=elapsed, includingStartupTps=result["ticks"]/elapsed)
    (out / "summary.json").write_text(json.dumps(summary))
    print(json.dumps(summary))
