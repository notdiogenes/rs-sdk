#!/usr/bin/env python3
"""Start, plan, and run one repository-backed script-project cohort."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import importlib.util
import json
from pathlib import Path
import secrets
import shutil
import signal
import subprocess
import sys
import time
from threading import Event

import scopes
from bench_resources import ResourceMonitor, campaign_resources
from local_game import LocalGame, TICK_MS, digest
from scopes import checked_paths, hashes
from suite import (ROOT, bootstrap, cohort_layout, diagnostic_status, issue_body, load, load_suite, plan, require,
                   validate_handoff, validate_spec, write)


def timestamp():
    return datetime.now(timezone.utc).isoformat()


def checks(value, expected, label):
    require(isinstance(value, dict) and all(value.get(name) for name in expected),
            f"Missing {label} evidence for {expected}")


def verify_outcome(result, case):
    require(isinstance(result, dict) and result.get("outcome") == case["outcome"],
            f"Expected {case['outcome']} outcome")
    checks(result.get("checks"), case["checks"], "live check")
    checks(result.get("faults", {}), case["scenarios"], "fault trigger")
    if case["outcome"] == "block":
        require(result.get("reason") == case["reason"], "Unexpected prerequisite block")
    else:
        handoffs = result.get("handoffs")
        require(isinstance(handoffs, list) and all(isinstance(handoff, dict) and
                type(handoff.get("tick")) is int and handoff.get("evidence") for handoff in handoffs),
                "Each observed handoff needs a game tick and effect evidence")
        require([handoff.get("step") for handoff in handoffs] == case["steps"],
                "Observed handoffs differ from the required order")
        ticks = [handoff["tick"] for handoff in handoffs]
        require(ticks == sorted(ticks), "Handoff ticks are out of order")
        if "supplyTarget" in case:
            target = case["supplyTarget"]
            source = result["checks"][f"source-{target['source']}"]
            observed = result["checks"]["required-items"]
            require(isinstance(source, dict) and type(source.get("tick")) is int and 0 <= source["tick"] <= ticks[-1],
                    "I02 needs an observed source tick by the handoff")
            require(isinstance(observed, dict) and type(observed.get("id")) is int and observed["id"] == target["id"]
                    and type(observed.get("count")) is int and observed["count"] >= target["count"],
                    f"I02 requires evidence of {target['count']} × item {target['id']}")


def snapshot(state):
    keys = ("tick", "inGame", "player", "inventory", "equipment", "skills", "questJournal",
            "openQuestJournal", "questPoints", "dialog", "modalInterface", "opFeedback")
    return {key: state[key] for key in keys if key in state}


def run_fixture(args, spec, case, case_num, adapter, metadata, bun, scoped=None):
    directory = args.output / f"{case_num:03}-{case['id']}"
    directory.mkdir(mode=0o700)
    account = f"sp{metadata['accountTag']}{case_num:03x}"
    game = LocalGame(args.candidate, args.engine, bun, directory, args.world, account)
    receipt = {**metadata, "case": case, "account": account, "startedAt": timestamp(), "outcome": "fail"}
    started = time.monotonic()
    monitor = ResourceMonitor(directory, game.resource_processes)
    if args.lockstep:
        game.simulate(case["seed"], args.faults, args.drop_at)
    monitor.start()
    try:
        if scoped:
            receipt['caseDigest'] = scoped.case_digest(args.cohort, case)
            game.scope = dict(entry=(args.candidate / spec["script"]).resolve(), env=scoped.env,
                              stop=case["steps"][-1], traces=[],
                              preloads={path for name, path in scoped.adapters.items()
                                        if 'bench/' + name in scoped.inputs[args.cohort]})
        config = adapter.seed_config(case)
        require(isinstance(config, dict), "Adapter did not return a save configuration")
        # Only a declared, hashed project helper may alter the disposable engine.
        if hasattr(adapter, "prepare_game"):
            setup = adapter.prepare_game(game, case)
            if setup is not None:
                helper, env = setup
                root = Path(adapter.__file__).resolve().parent
                allowed = checked_paths(root, spec.get("adapterFiles", [])).values()
                game.prepare_engine(helper, env, allowed)
        with game.started(config) as initial:
            receipt.update(gameVersion=game.version, saveSha256=digest(directory / "initial.sav"),
                           initial=snapshot(initial))
            monitor.phase = "exercise"
            before = time.monotonic()
            result = adapter.exercise(game, case, initial)
            receipt["exerciseMs"] = round((time.monotonic() - before) * 1000)
            receipt["observation"] = result
            entry = (args.candidate / spec["script"]).resolve()
            invocations = [process for path, process, _ in game.scripts if path == entry]
            require(invocations and all(process.poll() is not None for process in invocations),
                    "The normal entry point must run and stop before verifying the handoff")
            if len(case["steps"]) == 2 and case["outcome"] == "pass":
                require(len(invocations) == 1, "Both paired handoffs must occur in one invocation")
            if "supplyTarget" in case:
                require(len(invocations) == 1, "I02 supply recovery must reach its handoff in one invocation")
            if scoped:
                traces = [trace.read_text().splitlines() for trace in game.scope['traces']]
                require(len(traces) == len(invocations) and all(t and t[0] == 'ready' for t in traces),
                        'Missing controller SDK trace')
                receipt['sdkCalls'] = sorted({method for trace in traces for method in trace[1:]})
                scoped.observation(args.cohort, case, receipt['sdkCalls'])
            verify_outcome(result, case)
            if case["outcome"] == "pass":
                exits = [str(index) for index, process in enumerate(invocations, 1) if process.returncode != 0]
                checks(result.get("plannedStops", {}), exits, "planned controller stop")
            live = game.state()
            require(live and live.get("inGame"), "Client left before the live checkpoint was recorded")
            receipt["final"] = snapshot(live)
            monitor.phase = "reload"
            reloaded = game.reload()
            receipt["reloaded"] = snapshot(reloaded)
            reload_evidence = adapter.verify_reload(game, case, live, reloaded)
            receipt["reloadChecks"] = reload_evidence
            checks(reload_evidence, case["reloadChecks"], "reload check")
            receipt["checkpointSaveSha256"] = digest(directory / "checkpoint.sav")
        if args.lockstep:
            require(simulation_evidence(game)["confirmed"], "Missing lockstep login, client or controller replies")
        receipt["outcome"] = case["outcome"]
    except Exception as error:
        receipt["error"] = str(error) or type(error).__name__
    finally:
        receipt["resources"] = monitor.finish()
        receipt["scriptExits"] = [{"script": str(path), "log": log, "exit": process.poll()}
                                  for path, process, log in game.scripts]
        receipt["finishedAt"] = timestamp()
        receipt["elapsedMs"] = round((time.monotonic() - started) * 1000)
        if args.lockstep:
            receipt["simulation"] = simulation_evidence(game)
        write(directory / "receipt.json", receipt)
        print(f"{account} {case['id']} {receipt['outcome']} {receipt.get('error', '')}", flush=True)
    return receipt


def revision(directory):
    return subprocess.check_output(["git", "-C", directory, "rev-parse", "HEAD"], text=True).strip()


def load_adapter(path):
    module_spec = importlib.util.spec_from_file_location("task_adapter", path)
    adapter = importlib.util.module_from_spec(module_spec)
    sys.path.insert(0, str(path.parent))
    try:
        module_spec.loader.exec_module(adapter)
    finally:
        sys.path.pop(0)
    return adapter


FAULTS = ("jitter", "doors", "compete", "drop", "restart")


def simulation_evidence(game):
    rows = game.simulation_events()
    late = game.directory / "controller.ack.late"
    seen = game.directory / "controller.ack.seen"
    kinds = {row["kind"] for row in rows}
    return dict(confirmed={"engine", "anchor", "barrier"} <= kinds and seen.is_file(),
                lateTicks=list(map(int, late.read_text().splitlines())) if late.exists() else [],
                events=rows)


def coverage_matrix(coverage, fixtures, receipts, summary):
    """Separate planned tests, proven effects and raw engine disturbances."""
    results = {row["case"]["seed"]: row for row in receipts}
    cases = []
    for case in fixtures:
        row = results.get(case["seed"], {})
        triggers = row.get("observation", {}).get("faults", {}) if isinstance(row.get("observation"), dict) else {}
        events = row.get("simulation", {}).get("events", [])
        counts = {name: sum(event["kind"] in (("doors", "flip") if name == "doors" else (name,))
                            and event.get("changed", 1) > 0 for event in events) for name in summary["faults"]}
        cases.append(dict(id=case["id"], seed=case["seed"], scenarios=case["scenarios"],
                          observed=[name for name in case["scenarios"] if isinstance(triggers, dict) and triggers.get(name)],
                          outcome=row.get("outcome", "incomplete"), disturbances=counts,
                          notObserved=[name for name, count in counts.items() if not count]))
    scenarios = {}
    for name, policy in coverage.items():
        planned = [c for c in cases if name in c["scenarios"]]
        seen = [c for c in planned if name in c["observed"]]
        scenarios[name] = dict(policy=policy, planned=len(planned), triggered=len(seen),
                               verified=sum(c["outcome"] in ("pass", "block") for c in seen))
    # Only verified cases can contribute to campaign-wide disturbance coverage.
    observed = {name for case in cases if case["outcome"] in ("pass", "block")
                for name, count in case["disturbances"].items() if count}
    return dict(gate=summary["gate"], freshGatePasses=summary["freshGatePasses"],
                scenarios=scenarios, cases=cases,
                **diagnostic_status(summary["gate"] != "fail", summary["faults"], observed))


def simulation_options(args, kind):
    if args.lockstep is None:
        args.lockstep = kind == "quest"
    if args.qualify_lockstep:
        require(kind == "quest" and args.lockstep, "--qualify-lockstep is only for quest lockstep cohorts")
        require(args.seed is None and args.case is None and args.fixture_seed is None and not args.legacy_plan
                and args.chaos is None and args.drop_at is None,
                "--qualify-lockstep needs a fresh unfiltered plan without global diagnostic disturbances")
    require(args.lockstep or args.case is None or args.seed is not None,
            "A real-time --case needs an explicit --seed for diagnostic replay")
    require(args.lockstep or (args.chaos is None and args.drop_at is None),
            "Chaos requires lockstep")
    faults = list(FAULTS) if args.chaos == "all" else ([] if args.chaos is None else args.chaos.split(","))
    require(set(faults) <= set(FAULTS) and len(set(faults)) == len(faults),
            f"Choose comma-separated disturbances from {', '.join(FAULTS)}")
    if args.drop_at is not None:
        require(args.drop_at > 0 and len({"drop", "restart"} & set(faults)) == 1,
                "--drop-at requires a positive tick and exactly one of drop or restart")
    return faults


def verify_pair_parents(args, kind, scoped, env):
    if "--" not in args.cohort:
        return
    # Only a quest simulation can develop a pair before its parents qualify.
    if kind == "quest" and args.lockstep and not args.qualify_lockstep and not args.qualified:
        return
    require(args.qualified, "Pass both individual results with --qualified LEFT RIGHT")
    for step, path in zip(args.cohort.split("--"), args.qualified):
        scoped.require_pass(step, scopes.evidence(path), env)


def campaign(args, spec):
    args.faults = simulation_options(args, spec["kind"])
    require(not args.legacy_plan or args.seed is not None, "An archived plan requires its recorded --seed")
    seed = args.seed if args.seed is not None else secrets.randbits(48)
    fixtures = plan(spec, args.cohort, seed, legacy=args.legacy_plan, only=args.case)
    if args.fixture_seed is not None:
        require(args.seed is not None, "A targeted replay needs the recorded campaign --seed")
        fixtures = [case for case in fixtures if case["seed"] == args.fixture_seed]
        require(fixtures, "Fixture seed is absent from this campaign")
    require(len(fixtures) < 4096, "Split this campaign into smaller fixture sets")
    require(1 <= args.jobs <= 4, "Use one to four independent local worlds")
    require(args.world is None or (1 <= args.world <= 99 and args.jobs == 1),
            "A fixed world ID from 1 through 99 requires a serial run")
    bun = shutil.which(args.bun)
    require(bun, "Install the repo's pinned Bun version or pass --bun")
    bun = str(Path(bun).resolve())
    require((args.engine / "server/engine/data/pack").is_dir(), "A prepared engine checkout is required")
    args.output = args.output.resolve()
    args.candidate = args.candidate.resolve()
    args.engine = args.engine.resolve()
    paths = checked_paths(args.candidate, [spec["script"], *spec.get("checksumFiles", [])])
    suite = args.suite.resolve()
    project_files = checked_paths(suite.parent, [suite.name, "adapter.py", *spec.get("adapterFiles", [])])
    policy_path = suite.with_suffix(".sources.json")
    if policy_path.is_file():
        project_files[policy_path.name] = policy_path
    adapter = load_adapter(project_files["adapter.py"])
    scoped = None
    if args.qualify_lockstep and "--" in args.cohort:
        require(scopes.active(spec, args.cohort),
                "Declare dependency scopes for both stages of a qualifying lockstep pair")
    if scopes.active(spec, args.cohort):
        scoped = scopes.Scopes(suite, args.candidate, bun, [args.cohort], spec=spec)
        env = scopes.environment(bun, args.engine)
        verify_pair_parents(args, spec["kind"], scoped, env)
        paths.update(scoped.sources)
        paths.update(scoped.data)
    runner_inputs = scoped.runners if scoped else checked_paths(scopes.TOOLS, scopes.RUNNER)
    project_files.update({f"runner/{name}": file for name, file in runner_inputs.items()})
    if args.lockstep:
        project_files["lockstep/planner"] = args.candidate / "sdk/navgrid/planner-client.ts"
        project_files["lockstep/game-clock"] = args.candidate / "sdk/execution-context.ts"
        project_files["lockstep/world"] = args.engine / "server/engine/src/engine/World.ts"
        if "doors" in args.faults:
            project_files["lockstep/door-states"] = args.engine / "sdk/navgrid/door-states.json"
        for folder, base in (("client", scopes.TOOLS / "lockstep"), ("engine", args.engine / "server/engine/tools/lockstep")):
            require(base.is_dir(), f"Missing lockstep {folder} in {base}")
            project_files.update({f"lockstep/{folder}/{p.name}": p for p in base.iterdir() if p.is_file()})
    project_inputs = hashes(project_files)
    require(load_suite(suite) == spec, "Suite inputs changed during planning")
    checksums = hashes(paths)
    metadata = {
        "onlyCase": args.case, "cohort": args.cohort, "campaignSeed": seed, "accountTag": secrets.token_hex(3),
        "candidate": revision(args.candidate), "engine": revision(args.engine),
        "bun": subprocess.check_output([bun, "--version"], text=True).strip(),
        "python": sys.version.split()[0],
        "liteBackend": "bun", "tickMs": None if args.lockstep else TICK_MS, "world": args.world, "jobs": args.jobs,
        "mode": "lockstep" if args.lockstep else "realtime", "faults": args.faults, "dropAt": args.drop_at,
        "simulationTickMs": TICK_MS if args.lockstep else None,
        "candidateChecksums": checksums, "suiteChecksums": project_inputs,
    }
    args.output.mkdir(mode=0o700)
    if args.qualify_lockstep:
        metadata["qualificationPolicy"] = "quest-lockstep-v1"
    if scoped:
        metadata['scope'] = scoped.identity(args.cohort, env)
        write(args.output / 'dependencies.json', scoped.inputs[args.cohort])
    write(args.output / "plan.json", {**metadata, "fixtures": fixtures})
    print(f"{args.cohort} mode={metadata['mode']} seed={seed} fixtures={len(fixtures)} output={args.output}", flush=True)
    receipts = []
    unchanged = False
    interrupted = False
    cancelled = Event()

    def run_if_current(index, case):
        if cancelled.is_set() or hashes(paths) != checksums or hashes(project_files) != project_inputs:
            cancelled.set()
            return None
        return run_fixture(args, spec, case, index, adapter, metadata, bun, scoped)

    try:
        with ThreadPoolExecutor(max_workers=args.jobs) as workers:
            pending = [workers.submit(run_if_current, index, case) for index, case in enumerate(fixtures, 1)]
            try:
                for future in pending:
                    receipt = future.result()
                    if receipt is not None:
                        receipts.append(receipt)
            except KeyboardInterrupt:
                cancelled.set()
                raise
        unchanged = (hashes(paths) == checksums and hashes(project_files) == project_inputs
                     and revision(args.candidate) == metadata["candidate"]
                     and revision(args.engine) == metadata["engine"]
                     and (not scoped or scopes.environment(bun, args.engine) == env))
    except KeyboardInterrupt:
        interrupted = True
    finally:
        passes = sum(receipt["outcome"] == "pass" for receipt in receipts)
        blocks = sum(receipt["outcome"] == "block" for receipt in receipts)
        failures = len(receipts) - passes - blocks
        success = not interrupted and unchanged and len(receipts) == len(fixtures) and failures == 0
        replay = args.seed is not None
        summary = dict(metadata, verified=passes, expectedBlocks=blocks, failures=failures,
                       resources=campaign_resources(receipts),
                       incomplete=len(fixtures)-len(receipts), unchanged=unchanged, interrupted=interrupted,
                       gate=("lockstep-pass" if args.qualify_lockstep else "simulation" if args.lockstep
                             else "replay" if replay else "pass") if success else "fail",
                       freshGatePasses=passes if success and not replay and
                       (args.qualify_lockstep or not args.lockstep) else 0)
        matrix = coverage_matrix(spec["cohorts"][args.cohort]["coverage"], fixtures, receipts, summary)
        write(args.output / "coverage.json", matrix)
        summary.update({key: matrix[key] for key in ("status", "correctness", "coverageTargets", "coverageGaps")})
        write(args.output / "summary.json", summary)
        print(json.dumps({key: summary[key] for key in
                          ("status", "correctness", "coverageGaps", "gate", "verified", "expectedBlocks",
                           "failures", "incomplete", "freshGatePasses")}))
    return 0 if success else 1


def parser():
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="command", required=True)
    init = commands.add_parser("init", help="generate a project from a script specification")
    init.add_argument("spec", type=Path)
    init.add_argument("--projects-dir", type=Path, default=ROOT / "control/bench/projects")
    check = commands.add_parser("check-handoff", help="validate the opening section of a tracking issue")
    check.add_argument("body", type=Path, help="Markdown issue body without template front matter")
    check.add_argument("--suite", type=Path, help="also verify that all checkpoint and pair rows match the suite")
    for command in ("issue", "list", "plan", "run"):
        current = commands.add_parser(command)
        current.add_argument("suite", type=Path)
        if command in ("plan", "run"):
            current.add_argument("cohort")
            current.add_argument("--seed", type=int, required=command == "plan")
            current.add_argument("--legacy-plan", action="store_true",
                                 help="reconstruct archived ten-pass seeds for a diagnostic replay")
        if command == "run":
            current.add_argument("output", type=Path)
            current.add_argument("--qualified", nargs=2, type=Path, metavar=("LEFT", "RIGHT"))
            current.add_argument("--candidate", type=Path, default=ROOT)
            current.add_argument("--engine", type=Path, required=True)
            current.add_argument("--bun", default="bun")
            current.add_argument("--world", type=int)
            current.add_argument("--jobs", type=int, default=1)
            current.add_argument("--fixture-seed", type=int)
            current.add_argument("--case", help="one wired case for lockstep or a seeded real-time replay")
            clock = current.add_mutually_exclusive_group()
            clock.add_argument("--lockstep", action="store_true", help="quest default; diagnostic unless --qualify-lockstep")
            clock.add_argument("--realtime", dest="lockstep", action="store_false",
                               help="400 ms world; activity default and quest timing-sensitive verification.")
            current.set_defaults(lockstep=None)
            current.add_argument("--qualify-lockstep", action="store_true",
                                 help="fresh complete quest logic campaign; no seeded/filtered replay or global chaos")
            current.add_argument("--chaos", nargs="?", const="all", help="all or comma-separated " + ",".join(FAULTS))
            current.add_argument("--drop-at", type=int, help="single drop/restart tick after initial login")
    screen = commands.add_parser("screen-sources", help="screen item approaches with the offline navigation graph")
    screen.add_argument("queries", type=Path)
    screen.add_argument("--candidate", type=Path, default=ROOT)
    screen.add_argument("--bun", default="bun")
    return cli


def main():
    args = parser().parse_args()
    if args.command == "init":
        print(bootstrap(load(args.spec), args.projects_dir))
    elif args.command == "screen-sources":
        subprocess.run([args.bun, str(Path(__file__).with_name("screen-sources.ts")),
                        str(args.candidate.resolve()), str(args.queries.resolve())], check=True)
    elif args.command == "check-handoff":
        spec = load_suite(args.suite) if args.suite else None
        if spec is not None:
            validate_spec(spec)
        validate_handoff(args.body.read_text(), spec)
        print("Handoff structure verified. Check the branch, evidence and replay commands separately.")
    else:
        spec = load_suite(args.suite)
        validate_spec(spec)
        if args.command == "issue":
            print(issue_body(spec, args.suite), end="")
        elif args.command == "list":
            for key, (steps, _) in cohort_layout(spec).items():
                print(f"{key}\t{' → '.join(steps)}")
        elif args.command == "plan":
            print(json.dumps(plan(spec, args.cohort, args.seed, legacy=args.legacy_plan), indent=2))
        else:
            return campaign(args, spec)
    return 0


if __name__ == "__main__":
    def interrupt(_signal, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupt)
    try:
        sys.exit(main())
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
