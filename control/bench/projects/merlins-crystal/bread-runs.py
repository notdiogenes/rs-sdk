"""Local I02 probes. Each case has a fresh profile, save, world, Lite client and controller."""
import argparse
from contextlib import ExitStack
import json
from pathlib import Path
import secrets
import shutil
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
import local_game as local

from main import verify_outcome
from suite import validate_spec

SPEC = json.loads((HERE / "bread-cases.json").read_text())
validate_spec(SPEC)
RANKED = SPEC["itemFallbacks"][0]["sources"]
SOURCES = {row["id"]: tuple(row["position"]) for row in RANKED}
CASES = {**{key: key for key in SOURCES}, "imp-dough": "imp", "baker-empty": "bakery-stall",
         "baker-missing": "bakery-stall", "prepare": "bank", "combined-bank": "baker", "oven-bank": "oven", "oven-mill": "oven",
         "oven-shop": "oven", "kamen-drink": "kamen", "give-bread": "baker", "free-merlin": "baker",
         "give-bread-empty": "bakery-stall", "free-merlin-missing": "bakery-stall", "death-empty": "bakery-stall",
         "oven-burn": "oven", "ground-claimed": "oven", "restock": "wydin"}


def claim_spawn(game, stack):
    folder = game.directory / "claim"
    folder.mkdir()
    rival = local.LocalGame(ROOT, ROOT, game.bun, folder, None, "rival" + secrets.token_hex(3))
    rival.gateway_port = game.gateway_port
    for key in ("SERVER", "GATEWAY_URL"):
        rival.task_env[key] = game.task_env[key]
    rival.bot_env.touch(mode=0o600)
    rival.bot_env.write_text("".join(f"{key}={value}\n" for key, value in rival.task_env.items()))
    save = game.profile_dir / (rival.account + ".sav")
    local.write(folder / "seed.json", {"position": {"x": 2564, "z": 9671, "level": 0}})
    def cleanup():
        for process in reversed(rival.processes):
            local.stop(process)
        shutil.rmtree(folder / "cache", ignore_errors=True)
    stack.callback(cleanup)
    seed = rival._spawn([game.bun, local.TOOLS / "seed.ts", ROOT, save, folder / "seed.json"],
                         ROOT, {}, "seed.log")
    if seed.wait():
        raise RuntimeError("Failed to seed second account")
    rival.attach("lite.log")
    if rival.start_script(HERE / "bread-claim.ts").wait():
        raise RuntimeError("Second account did not claim the loaf")
    assert sum(i["count"] for i in rival.state()["inventory"] if i["id"] == 2309) == 1



def run(case, directory):
    source = CASES[case]
    prior = list(SOURCES)[:list(SOURCES).index(source)]
    fixture = {}
    x, z = SOURCES[source]
    if case == "ground-claimed":
        x, z = SOURCES["ground"]
        prior.remove("ground")
    if case == "restock":
        prior = [i for i in SOURCES if i != "wydin"]
    step = case.removesuffix("-empty").removesuffix("-missing")
    death = case == "death-empty"
    if death:
        step = "free-merlin"
    exchange = step in ("give-bread", "free-merlin")
    full_route = exchange or case in ("prepare", "baker-empty", "baker-missing", "combined-bank")
    stop_at = step if exchange else "start" if full_route else "prepare"
    if full_route:
        x, z = SOURCES["bank"]
        prior = []
    if case.endswith(("-empty", "-missing")):
        fixture["BAKER"] = case.rsplit("-", 1)[1]
    if source == "wydin":
        fixture["WYDIN"] = "empty" if case == "restock" else "one"
    if source in ("imp", "black-knight", "tribesman"):
        fixture["DROP"] = case
    varps = {14: 0, 15: 0, 116: 15, 347: 10, 328: 15 if source == "quartermaster-upgraded" else 0}
    kit = [590, 1925, 28] + [379] * 6
    if source == "tribesman":
        kit.append(2448)
    if case == "combined-bank":
        kit.remove(590)
    if case == "ground-claimed":
        kit.append(2307)
    if case == "oven-burn":
        fixture["BURN"] = "once"
        kit.append(2307)
    if case in ("oven", "oven-burn"):
        kit += [1933, 1929]
    if case == "oven-mill":
        x, z = 3210, 3215
        kit += [1931, 1947]
    if case == "oven-shop":
        x, z = 2566, 3100
    if exchange:
        stage = 4 if step == "give-bread" else 5
        x, z = (3016, 3247) if stage == 4 else (2767, 3492)
        varps = {14: stage, 15: 4 if stage == 4 else 16}
        kit = [32, 530] + [379] * 4
    inventory = [{"id": item, "count": 1} for item in kit]
    if case not in ("kamen-drink", "oven-mill"):
        inventory.append({"id": 995, "count": 500})
    bank = [2309] if source == "bank" else [2307] if case == "oven-bank" else []
    if case == "combined-bank":
        bank = [590]
    seed = dict(position=dict(x=x, z=z, level=2 if step == "free-merlin" else 0), varps=varps, inventory=inventory,
                skills=dict(attack=90, strength=90, defence=90, hitpoints=90, thieving=90, agility=90, cooking=99),
                equipment=[dict(id=i, slot=s, count=1) for i, s in [(1430, 3), (1123, 4), (1073, 7)]],
                bank=[dict(id=i, count=1) for i in bank])

    if death:
        seed["inventory"].extend([dict(id=35, count=1), dict(id=2309, count=1)])
        seed["bank"] = [dict(id=995, count=100)]

    class World(local.LocalGame):
        def _spawn(self, command, cwd, env, log):
            if log == "engine.log" and fixture:
                command = [self.bun, "--preload", HERE / "bread-fixture.ts", *command[1:]]
                env = dict(env, MERLIN_BREAD_PLAYER=self.account, **{"MERLIN_BREAD_" + k: v for k, v in fixture.items()})
                if case == "restock":
                    env["MERLIN_BREAD_RESTOCK"] = str(directory / "restock.request")
                if death:
                    env["MERLIN_BREAD_DEATH"] = str(directory / "death.request")
            return super()._spawn(command, cwd, env, log)

    directory.mkdir(parents=True)
    local.write(directory / "checksums.json", {p: local.digest(ROOT / p) for p in [SPEC["script"], *SPEC["checksumFiles"]]})
    game = World(ROOT, ROOT, shutil.which("bun"), directory, None, "bread" + secrets.token_hex(3))
    with game.started(seed) as first, ExitStack() as stack:
        if case == "ground-claimed":
            claim_spawn(game, stack)
        assert (first["player"]["worldX"], first["player"]["worldZ"]) == (x, z)
        task = ROOT / SPEC["script"]
        preload = [HERE / "bread-probe.ts"] if prior else []
        proc = game.start_script(task, preload=preload, env={"BREAD_UNAVAILABLE": json.dumps(prior)})
        prefix = "[rs-activity-audit] "
        events = []
        with (directory / "task.log").open() as log:
            while True:
                pos = log.tell()
                line = log.readline()
                if not line.endswith("\n"):
                    if proc.poll() is not None:
                        break
                    log.seek(pos)
                    time.sleep(.02)
                    continue
                if not line.startswith(prefix):
                    continue
                event = json.loads(line[len(prefix):])
                name = event["name"]
                if case == "restock" and name == "bread-waiting":
                    (directory / "restock.request").write_text("release")
                    events.append(event)
                if death and name == "merlins-crystal-stage-selected" and not (directory / "death.request").exists():
                    assert event["journalStage"] == 5
                    (directory / "death.request").touch(exist_ok=False)
                if name in ("merlins-crystal-death-observed", "merlins-crystal-respawned", "requirement-source-outcome", "merlins-crystal-handoff", "bread-source", "bread-baked",
                            "requirement-source-skipped", "bread-shop-stock"):
                    events.append(event)
                    if name != "requirement-source-skipped":
                        print(case, name, event.get("source"), event.get("step"), event.get("reason"), flush=True)
                if name == "merlins-crystal-handoff" and event["step"] == stop_at:
                    local.stop(proc)
                    break
                if not full_route and case != "restock" and name == "requirement-source-outcome" and event.get("source") == source and event["remaining"]:
                    local.stop(proc)
                    raise AssertionError((source, event.get("reason")))
        proc.wait()
        assert len(game.scripts) == 1
        source = check_events(case, events, prior, fixture, stop_at)
        local.write(directory / "result.json", dict(case=case, source=source, unavailable=prior, fixture=fixture, events=events,
                    seed=local.digest(directory / "initial.sav"), tick=events[-1]["tick"],
                    inventory=events[-1]["evidence"]["state"]["inventory"], plannedStop=stop_at))
        print(case, "PASS", flush=True)


def check_events(case, events, prior, fixture, stop_at):
    source = CASES[case]
    exchange = stop_at in ("give-bread", "free-merlin")
    death = case == "death-empty"
    last = events[-1]
    assert last.get("step") == stop_at
    skipped = [e["source"] for e in events if e["name"] == "requirement-source-skipped"]
    if case == "oven-burn":
        assert [(e["burned"], e["success"]) for e in events if e["name"] == "bread-baked"] == [(True, False), (False, True)]
    if case == "restock":
        assert any(e["name"] == "bread-waiting" for e in events)
        assert set(prior).issubset(skipped)
        assert [e["stock"] for e in events if e["name"] == "bread-shop-stock"][0] == 0
    elif case == "ground-claimed":
        assert skipped == prior + ["ground"]
        assert any(e.get("source") == "ground" and e.get("acquired") == 0 for e in events)
    elif prior:
        assert skipped == prior
    # Baker fault controls leave the solver free to rotate past an exhausted stall.
    acquired, = [e for e in events if e["name"] == "requirement-source-outcome" and e["acquired"] == 1]
    assert not acquired.get("reason") and acquired["before"] == 0 and acquired["after"] == 1
    assert acquired["remaining"] == 0
    if "BAKER" in fixture:
        source = acquired["source"]
        rank = list(SOURCES).index(source)
        assert rank >= 2 and skipped[:rank] == list(SOURCES)[:rank]
    else:
        assert acquired["source"] == source
    assert last["journalStage"] == {"prepare": 0, "start": 1, "give-bread": 4, "free-merlin": 6}[stop_at]
    if not exchange:
        assert any(e.get("step") == "prepare" and e["evidence"]["loadout"] for e in events)
    items = last["evidence"]["state"]["inventory"]
    assert sum(i["count"] for i in items if i["id"] == 2309) == (0 if exchange else 1)
    if exchange:
        assert sum(i["count"] for i in items if i["id"] == 35) == 1
        assert not any(e.get("step") == "bind-thrantax" for e in events)
    if death:
        respawn, = [e for e in events if e["name"] == "merlins-crystal-respawned"]
        assert respawn["previousLifeId"] != respawn["lifeId"]
        assert {35, 2309}.issubset(i["id"] for i in respawn["lostItems"])
        assert len([e for e in events if e["name"] == "merlins-crystal-death-observed"]) == 1
    if "BAKER" in fixture:
        row = next(e for e in events if e["name"] == "bread-shop-stock" and e["source"] == "baker")
        assert (row["rowPresent"] and row.get("stock") == 0) if fixture["BAKER"] == "empty" else not row["rowPresent"]
    steps = ["prepare", "start"] if stop_at == "start" else [stop_at]
    check = "source-" + source
    verify_outcome({
        "outcome": "pass",
        "checks": {check: {"tick": acquired["resultState"]["tick"]},
                   "required-items": {"id": 2309, "count": acquired["after"]}},
        "faults": {"I02": {"unavailable": skipped, "fixture": fixture}},
        "handoffs": [e for e in events if e["name"] == "merlins-crystal-handoff"],
    }, {
        "outcome": "pass", "steps": steps, "checks": [check, "required-items"], "scenarios": ["I02"],
        "supplyTarget": {"id": 2309, "count": 1, "source": source},
    })
    return source



if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("cases", nargs="+", choices=[*CASES, "all"])
    args = parser.parse_args()
    if "all" in args.cases and len(args.cases) > 1:
        parser.error("Use all alone or select individual cases")
    if not __debug__:
        parser.error("Run without -O so the receipt assertions execute")
    local.TICK_MS = 140
    failed = []
    for case in CASES if args.cases == ["all"] else args.cases:
        folder = args.directory.resolve() / case
        if folder.exists():
            raise FileExistsError(folder)
        try:
            run(case, folder)
        except Exception as exc:
            failed.append(case)
            print(case, "FAIL", repr(exc), flush=True)
        finally:
            shutil.rmtree(folder / "cache", ignore_errors=True)
    if failed:
        sys.exit("Failed cases " + ", ".join(failed))
