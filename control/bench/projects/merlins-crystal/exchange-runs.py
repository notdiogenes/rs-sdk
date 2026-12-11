"""Local I02 checks for direct candle recovery and replacement through the reward."""
import argparse
from collections import Counter
import json
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
import local_game as local
from main import revision, timestamp
from suite import load, require, write

CASES = {
    # route, component bits, carried, banked
    "lit-bank": ("light-candle", 0, [530, 2309], [32, 38, 30]),
    "unlit-bank": ("light-candle", 0, [590, 530, 2309], [38, 30]),
    "tool-bank": ("light-candle", 0, [38, 530, 2309], [590]),
    "wax-bank": ("light-candle", 0, [590, 530, 2309], [30]),
    "wax-lost": ("trade-wax", 2, [590, 530, 2309, 1925, 28], []),
    "trade-banked": ("trade-wax", 2, [590, 530, 2309, 30], [38]),
    "trade-lit": ("trade-wax", 2, [590, 530, 2309, 30], [32]),
    "trade-no-request": ("trade-wax", 0, [590, 530, 2309, 30], []),
    "ritual-rebuild": ("bind-thrantax", 17, [35, 590], [30, 530]),
    "sword-bank": ("free-merlin", 16, [32, 530], [35, 2309]),
    "sword-worn": ("free-merlin", 16, [32, 530], []),
    "sword-loaf": ("free-merlin", 16, [32, 530], [2309]),
    "sword-lost": ("free-merlin", 16, [32, 530], []),
}
def seed(case):
    route, bits, inventory, bank = CASES[case]
    x, z = (2780, 3515) if route == "bind-thrantax" else (2800, 3439)
    if route == "free-merlin":
        x, z = (2725, 3493)
    items = lambda ids: [dict(id=i, count=1) for i in ids]
    return dict(position=dict(x=x, z=z, level=0), varps={"14": 5 if route == "free-merlin" else 4, "15": bits},
                skills=dict(attack=65, strength=65, defence=65, hitpoints=65, thieving=90, agility=70),
                inventory=items(inventory) + [dict(id=995, count=100)], bank=items(bank),
                equipment=[dict(id=35, slot=3, count=1)] if case == "sword-worn" else [])

class ExchangeWorld(local.LocalGame):
    def _spawn(self, command, cwd, env, log):
        if self.case == "sword-lost" and log == "engine.log":
            row = dict(shop="bakery", id=2309, count=0)
            env = dict(env, MERLIN_FOOD_ACTOR=self.account, MERLIN_FOOD_FIXTURE=json.dumps(dict(stock=[row])))
            command = [self.bun, "--preload", HERE / "food-fixture.ts", *command[1:]]
        return super()._spawn(command, cwd, env, log)

def counts(items):
    result = Counter()
    for i in items:
        result[i["id"]] += i.get("count", 1)
    return dict(sorted(result.items()))

def snapshot(state):
    p = state["player"]
    return dict(tick=state["tick"], life=p["lifeId"], tile=[p["worldX"], p["worldZ"], p["level"]],
                journal=state["questJournal"]["7368"], points=state["questPoints"],
                inventory=counts(state["inventory"]), equipment=counts(state["equipment"]))

def observe(game, result, rerun=False):
    route = CASES[game.case][0]
    log = "rerun.log" if rerun else "task.log"
    stop = route in ("trade-wax", "light-candle")
    proc = game.start_script(ROOT / "control/tasks/quests/merlins-crystal.ts", log=log,
                             preload=[HERE / "exchange-boundary.ts"] if stop else [],
                             env={"RS_MERLINS_BENCH_ROUTE": "" if rerun else route,
                                  "RS_MERLINS_BENCH_BOUNDARY": "light-candle" if stop else ""})
    prefix = "[rs-activity-audit] "
    with (game.directory / log).open() as stream:
        while True:
            pos = stream.tell()
            line = stream.readline()
            if not line.endswith("\n"):
                if proc.poll() is not None:
                    require(proc.returncode == 0, "Controller failed in " + log)
                    break
                require(game.lite.poll() is None, "Lite exited before the controller")
                stream.seek(pos)
                time.sleep(.02)
                continue
            if not line.startswith(prefix):
                continue
            event = json.loads(line[len(prefix):])
            name = event["name"]
            if name in ("merlins-crystal-handoff", "merlins-crystal-replacement-exchanged",
                        "merlins-crystal-candle-light-dispatch", "merlins-crystal-sword-ready",
                        "merlins-crystal-reward-observed", "requirement-source-outcome", "bread-shop-stock",
                        "merlins-crystal-stage-selected", "merlins-crystal-tinderbox-recovered",
                        "merlins-crystal-controller", "merlins-crystal-wax-reminder"):
                result["events"].append(event)
            if name == "merlins-crystal-handoff":
                print(game.case, event["step"], event["tick"], flush=True)
                if event["step"] == "light-candle":
                    require(proc.wait() == 75, "Did not stop on the audit boundary")
                    result["plannedStop"] = "light-candle"
                    break
    result["exits"].append(proc.wait())

def check(result):
    case = result["case"]
    route = CASES[case][0]
    events = result["events"]
    named = lambda name: [e for e in events if e["name"] == name]
    steps = [e["step"] for e in named("merlins-crystal-handoff")]
    initial, final, saved = (result[key] for key in ("initial", "final", "reloaded"))
    require(initial["life"] == final["life"], "Unexpected death")
    for key in ["points", "inventory", "equipment", "journal"]:
        require(saved[key] == final[key], "Reload mismatch in " + key)
    inv = {int(k): v for k, v in saved["inventory"].items()}
    if route in ("free-merlin", "bind-thrantax"):
        first = ["bind-thrantax"] if route == "bind-thrantax" else []
        require(steps == first + ["free-merlin", "claim-reward", "rerun-complete"], str(steps))
        require(saved["journal"] == "complete" and saved["points"] == initial["points"] + 6, "Incorrect reward")
        require(len(named("merlins-crystal-reward-observed")) == 1 and result["exits"] == [0, 0], "Reward count or exit")
        require(result["rerun"]["points"] == saved["points"] and result["rerun"]["journal"] == "complete", "Rerun")
        require(inv.get(35) == 1, "Expected Excalibur")
        if route == "free-merlin":
            source = {"sword-bank": "bank", "sword-worn": "equipment"}.get(case, "beggar")
            require([row["source"] for row in named("merlins-crystal-sword-ready")] == [source], source)
            require(len(named("merlins-crystal-replacement-exchanged")) == int(source == "beggar"), "Exchange count")
        if case == "sword-lost":
            require(any(e["source"] == "baker" and e.get("stock") == 0 for e in named("bread-shop-stock")), "Baker stock")
    else:
        require(steps == (["trade-wax"] if route == "trade-wax" and case != "trade-lit" else []) + ["light-candle"], str(steps))
        require(saved["journal"] == "in-progress" and saved["points"] == initial["points"], "Unexpected advancement")
        require(inv.get(32) == inv.get(530) == inv.get(2309) == 1 and 38 not in inv, "Candle or retained items")
        require(inv.get(30, 0) == int(case in ("trade-banked", "trade-lit")), "Wax delta")
        require(inv.get(590, 0) == int(case != "lit-bank"), "Tinderbox delta")
        if case in ("trade-lit", "lit-bank"):
            require(not named("merlins-crystal-candle-light-dispatch"), "Relit a saved candle")
        else:
            require(named("merlins-crystal-candle-light-dispatch"), "Missing lighting event")

def run(case, folder):
    folder.mkdir(mode=0o700, parents=True)
    game = ExchangeWorld(ROOT, ROOT, shutil.which("bun"), folder, None, "food" + secrets.token_hex(3))
    game.case = case
    spec = load(HERE / "food-cases.json")
    files = {ROOT / p for p in [spec["script"], *spec["checksumFiles"]]}
    files.update(p for p in (ROOT / "control/tasks").glob("merlin-*.ts") if ".test." not in p.name)
    files.update([Path(__file__).resolve(), HERE / "exchange-boundary.ts", HERE / "food-fixture.ts", ROOT / "control/tasks/tool-shop.ts",
                  ROOT / "control/tasks/gather-ore.ts", ROOT / "control/tasks/quests/quest-coins.ts"])
    hashes = {str(path.relative_to(ROOT)): local.digest(path) for path in sorted(files)}
    result = dict(case=case, outcome="fail", candidate=revision(ROOT), checksums=hashes, exits=[], events=[],
                  startedAt=timestamp(), tickMs=local.TICK_MS, seed=seed(case), backend="bun",
                  bun=subprocess.check_output([game.bun, "--version"], text=True).strip())
    try:
        with game.started(result["seed"]) as state:
            result.update(initial=snapshot(state), version=game.version, saveSha256=local.digest(folder / "initial.sav"))
            require(result["initial"]["inventory"] == counts(seed(case)["inventory"]), "Incorrect initial inventory")
            require(result["initial"]["equipment"] == counts(seed(case)["equipment"]), "Incorrect equipment")
            observe(game, result)
            result["final"] = snapshot(game.state())
            result["reloaded"] = snapshot(game.reload())
            result["checkpointSaveSha256"] = local.digest(folder / "checkpoint.sav")
            if CASES[case][0] in ("free-merlin", "bind-thrantax"):
                observe(game, result, True)
                result["rerun"] = snapshot(game.state())
            check(result)
        require(all(local.digest(ROOT / name) == value for name, value in hashes.items()), "Candidate changed")
        result["outcome"] = "pass"
    except Exception as error:
        result["error"] = repr(error)
        raise
    finally:
        result["finishedAt"] = timestamp()
        write(folder / "result.json", result)
        shutil.rmtree(folder / "cache", ignore_errors=True)

if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("directory", type=Path)
    cli.add_argument("cases", nargs="+", choices=[*CASES, "all"])
    cli.add_argument("--verify", action="store_true")
    args = cli.parse_args()
    local.TICK_MS = 140
    failures = []
    for case in CASES if args.cases == ["all"] else args.cases:
        folder = args.directory.resolve() / case
        try:
            if args.verify:
                receipt = load(folder / "result.json")
                require(receipt["case"] == case and receipt["seed"] == seed(case), "Fixture changed")
                require(receipt["outcome"] == "pass", "Original attempt failed")
                check(receipt)
            else:
                run(case, folder)
            print(case, "PASS", flush=True)
        except Exception:
            import traceback
            traceback.print_exc()
            failures.append(case)
    if failures:
        sys.exit("Failed cases " + ", ".join(failures))
