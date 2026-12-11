"""Isolated food I02 probes, separate from the 400 ms stage and pair campaigns."""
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
from main import revision, timestamp, verify_outcome
from suite import fallback_sources, load, require, validate_spec, write

SPEC = load(HERE / "food-cases.json")
validate_spec(SPEC)
RANK = SPEC["priority"]
SOURCES = {s["id"]: {**s, "item": r["itemId"]} for r, s in fallback_sources(SPEC, "prepare")}
require(set(RANK) == SOURCES.keys() and len(RANK) == len(SOURCES), "Incorrect food priority list")
MEALS = {s["item"] for s in SOURCES.values()} | {1893, 1895}
KIT = [590, 1925, 28, 2309]
BOARD = ["board-outbound", "land-keep", "reach-mordred", "spare-mordred"]
STAGES = dict(zip(["prepare", "start", *BOARD], [0, 1, 3, 3, 3, 4]))
CASES = {s["case"]: s["id"] for s in SOURCES.values()}
CONTROLS = {
    "baker-empty": "bakery-stall", "baker-missing": "bakery-stall", "baker-one": "bakery-stall",
    "baker-full": "baker", "mixed-bank": "bank", "consume": "bank", "board": "bank",
    "death": "bank", "death-twice": "bank", "death-no-meals": "baker",
}
# Each ingredient fault retains all other recipe inputs. Earlier shops lose the relevant row only.
INGREDIENTS = {
    "tin-arhein": (1887, []), "tin-frenita": (1887, ["arheinstore"]),
    "tin-guild": (1887, ["arheinstore", "cookeryshop"]),
    "cake-flour-khazard": (1933, []), "cake-flour-frenita": (1933, ["khazardshop"]),
    "cake-flour-wydin": (1933, ["khazardshop", "cookeryshop"]),
    "cake-flour-mill": (1933, ["khazardshop", "cookeryshop", "wydinstore"]),
    "cake-egg": (1944, []), "cake-milk": (1927, []), "cake-bucket": (1927, []),
}
VARIANTS = {"burn": "cook-2138", "low-cooking": "wydin-2132", "raw-bank": "cook-2132",
            "restock": "baker", "cake-bank": "cake-mix", **dict.fromkeys(INGREDIENTS, "cake-mix")}
CASES.update(CONTROLS, **VARIANTS)


def items(ids):
    return [dict(id=i, count=1) for i in ids]


def fixture(case):
    source = CASES[case]
    row = SOURCES[source]
    disabled = RANK[:RANK.index(source)]
    x, z = row["position"]
    kit, meals = KIT.copy(), [1893, 1895]
    inputs, bank = list(row.get("inputs", [])), list(row.get("bank", []))
    equipment = [dict(id=i, slot=s, count=1) for i, s in [(1430, 3), (1123, 4), (1073, 7)]]
    stock = list(row.get("stock", []))
    steps = ["prepare"]
    deaths = 0
    if case in CONTROLS:
        x, z = SOURCES["bank"]["position"]
        disabled = []
        steps = BOARD if case == "board" else ["prepare", "start"]
        if case in ("baker-full", "baker-empty"):
            meals = []
        if case == "baker-one":
            meals = [1893]
        if case in ("baker-empty", "baker-missing", "baker-one"):
            count = {"baker-empty": 0, "baker-missing": None, "baker-one": 1}[case]
            stock.append(dict(shop="bakery", id=1891, count=count))
        if case == "mixed-bank":
            meals, bank = [1893], [2140, 1895]
        if case == "consume":
            meals.append(379)
            kit.remove(2309)
            bank = [2309, 2142]
        if case.startswith("death"):
            deaths = 2 if case == "death-twice" else 1
            bank = [*KIT, 1430] + ([] if case == "death-no-meals" else [2142, 2140, 1895])
    if case == "burn":
        inputs = [2132, 2138]
        disabled.remove("cook-2132")
    if case == "low-cooking":
        inputs = [383]
        disabled.remove("cook-383")
    if case == "raw-bank":
        inputs, bank = [], [2132]
        x, z = SOURCES["bank"]["position"]
    if case == "restock":
        stock.append(dict(shop="bakery", id=1891, count=0))
        disabled = [key for key in RANK if key != "baker"]
    if case == "cake-bank":
        inputs, bank = [], [1889]
    if case in INGREDIENTS:
        missing, shops = INGREDIENTS[case]
        inputs.remove(missing)
        stock.extend(dict(shop=shop, id=missing, count=0) for shop in shops)
        if case == "tin-guild":
            equipment.append(dict(id=1949, slot=0, count=1))
        if case == "cake-milk":
            inputs.append(1925)
        if case == "cake-flour-mill":
            inputs += [1931, 1947]
    inventory = items(kit + meals + inputs) + [dict(id=995, count=500)]
    bank = items(bank) + ([dict(id=995, count=500)] if deaths else [])
    seed = dict(position=dict(x=x, z=z, level=0), varps={14: 3 if case == "board" else 0, 15: 0},
                inventory=inventory, equipment=equipment, bank=bank,
                skills=dict(attack=90, strength=90, defence=90, hitpoints=90, thieving=90, agility=90,
                            cooking=1 if case == "low-cooking" else 99))
    return dict(case=case, source=source, unavailable=disabled, steps=steps, seed=seed, deaths=deaths,
                stock=stock, burn=case == "burn")


class FoodWorld(local.LocalGame):
    def _spawn(self, command, cwd, env, log):
        if log == "engine.log":
            fault = {key: self.plan[key] for key in ("stock", "burn")}
            if self.plan["deaths"]:
                fault["death"] = str(self.directory / "death-")
            if self.plan["case"] == "restock":
                fault["release"] = str(self.directory / "release")
            command = [self.bun, "--preload", HERE / "food-fixture.ts", *command[1:]]
            env = dict(env, MERLIN_FOOD_ACTOR=self.account, MERLIN_FOOD_FIXTURE=json.dumps(fault))
        return super()._spawn(command, cwd, env, log)


def counts(items):
    result = Counter()
    for i in items:
        result[i["id"]] += i.get("count", 1)
    return result


def meals(inventory):
    return sum(counts(inventory)[i] for i in MEALS)


def snapshot(state):
    p = state["player"]
    return dict(tick=state["tick"], player={k: p.get(k) for k in
                ("worldX", "worldZ", "level", "hp", "maxHp", "lifeId")}, journal=state["questJournal"]["7368"],
                inventory=[{k: i[k] for k in ("id", "count")} for i in state["inventory"]],
                equipment=[dict(id=i["id"], slot=i["slot"]) for i in state["equipment"]])


def engine_events(directory):
    prefix = "MERLIN_FOOD "
    path = directory / "engine.log"
    if not path.exists():
        return []
    return [json.loads(line[len(prefix):]) for line in path.read_text().splitlines() if line.startswith(prefix)]


def observe(game, receipt):
    plan = game.plan
    case, stop = plan["case"], plan["steps"][-1]
    preloads = [HERE / "food-probe.ts"] if plan["unavailable"] or case == "consume" else []
    proc = game.start_script(ROOT / SPEC["script"], preload=preloads,
                             env={"FOOD_UNAVAILABLE": json.dumps(plan["unavailable"]),
                                  "FOOD_CONSUME": str(int(case == "consume"))})
    deaths = 0
    prefix = "[rs-activity-audit] "
    with (game.directory / "task.log").open() as log:
        while True:
            pos = log.tell()
            line = log.readline()
            if not line.endswith("\n"):
                require(proc.poll() is None, "Controller exited before " + stop)
                require(game.lite.poll() is None, "Lite disconnected before " + stop)
                log.seek(pos)
                time.sleep(.02)
                continue
            if not line.startswith(prefix):
                continue
            e = json.loads(line[len(prefix):])
            name = e["name"]
            if name == "merlins-crystal-stage-selected" and deaths < plan["deaths"]:
                require(e["journalStage"] == 0, "Unexpected stage before death")
                deaths += 1
                (game.directory / f"death-{deaths}").touch(exist_ok=False)
            if case == "restock" and name == "food-waiting":
                (game.directory / "release").touch()
            if (name.startswith(("food-", "cake-stall", "requirement-source")) or name in
                    ("merlins-crystal-stage-selected", "merlins-crystal-death-observed", "merlins-crystal-respawned",
                     "merlins-crystal-handoff", "quest-combat-loadout", "requirement-satisfied")):
                receipt["events"].append(e)
            if name in ("requirement-source-outcome", "merlins-crystal-handoff", "merlins-crystal-respawned"):
                print(case, name, e.get("source"), e.get("step"), e.get("reason"), flush=True)
            if name == "merlins-crystal-handoff" and e["step"] == stop:
                local.stop(proc)
                receipt.update(plannedStop=stop, exit=proc.wait())
                require(len(game.scripts) == 1, "Expected a single invocation")
                return
            if case not in CONTROLS and case != "restock" and name == "requirement-source-outcome" and (
                    e["source"] == plan["source"] and e["remaining"] and e["acquired"] <= 0):
                raise ValueError("Isolated source failed: " + str(e.get("reason")))


def check(receipt):
    plan = receipt["fixture"]
    case, source, steps = plan["case"], plan["source"], plan["steps"]
    events = receipt["events"]
    def named(name):
        return [e for e in events if e["name"] == name]
    def food(name):
        return [e for e in named("requirement-source" + name) if e.get("goal") == "food"]

    handoffs = named("merlins-crystal-handoff")
    assert [e["step"] for e in handoffs] == steps, "Unexpected handoffs"
    assert all(e["journalStage"] == STAGES[e["step"]] for e in handoffs), "Unexpected journal"
    assert [e["stage"] for e in receipt["engineEvents"] if e["event"] == "login"] == [
        3 if case == "board" else 0, STAGES[steps[-1]]], "Engine did not observe the same stage on reload"
    first = handoffs[0]["evidence"]
    inventory = first["state"]["inventory"]
    assert case == "board" or first["loadout"]
    assert meals(inventory) == 3 and all(counts(inventory)[id] >= 1 for id in KIT), "Incomplete kit"
    assert all(counts(e["evidence"]["state"]["inventory"])[2309] >= 1 for e in handoffs)
    assert any(i["id"] == 1430 for i in first["state"]["equipment"]), "Missing equipped item"
    final, reload = receipt["final"], receipt["reloaded"]
    assert counts(final["inventory"]) == counts(reload["inventory"]) == counts(handoffs[-1]["evidence"]["state"]["inventory"])
    assert final["equipment"] == reload["equipment"]
    assert final["journal"] == reload["journal"] == ("not-started" if steps[-1] == "prepare" else "in-progress")

    skipped = food("-skipped")
    assert all(e["reason"] and e["path"] for e in skipped)
    order = [e["source"] for e in skipped]
    assert [s for s in order if s in plan["unavailable"]][:len(plan["unavailable"])] == plan["unavailable"], "Ordered skips"
    results = food("-outcome")
    assert results and results[-1]["source"] == source, "Wrong meal source"
    for e in results:
        assert e["path"] and e["target"] == 3 and e["requested"] == 3 - e["before"] > 0
        assert e["acquired"] == e["after"] - e["before"] <= e["requested"]
        assert e["remaining"] == 3 - e["after"] >= 0
    gains = [e for e in results if e["acquired"] > 0]
    assert gains[-1]["remaining"] == 0 and gains[-1]["resultState"]["tick"] <= handoffs[0]["tick"]
    initial = receipt["initial"]["inventory"]
    deficit = 3 if plan["deaths"] else 3 - meals(initial) + int(case == "consume")
    assert sum(e["acquired"] for e in gains) == deficit, "Acquisition exceeded or missed deficit"
    assert [e["source"] for e in gains] == (["baker", source] if case == "baker-one" else [source])
    if source == "bank":
        expected = counts(plan["seed"]["bank"])
        assert all(counts(inventory)[i] == expected[i] + (0 if plan["deaths"] or case == "consume" and i == 379
                   else counts(initial)[i]) for i in MEALS)
        item = next(i for i in MEALS if expected[i])
    else:
        item = SOURCES[source]["item"]
        assert counts(inventory)[item] - (0 if plan["deaths"] else counts(initial)[item]) == deficit
    if case == "consume":
        eaten, = named("food-consumed")
        assert meals(eaten["before"]["inventory"]) == 3 and meals(eaten["after"]["inventory"]) == 2
        assert counts(eaten["after"]["inventory"])[2309] == 1
        assert eaten["after"]["tick"] <= gains[0]["state"]["tick"]
    if case == "board":
        ready = [e for e in named("quest-combat-loadout") if e["boss"] == "Sir Mordred"]
        assert ready and all(e["outcome"] == "ready" and e["food"] >= e["minimumFood"] for e in ready)
        assert ready[0]["food"] == meals(handoffs[2]["evidence"]["state"]["inventory"])
    if plan["deaths"]:
        respawns = named("merlins-crystal-respawned")
        assert len(respawns) == len(named("merlins-crystal-death-observed")) == plan["deaths"]
        assert all(e["lifeId"] != e["previousLifeId"] for e in respawns)
        assert {1893, 1895, 2309, 1430}.issubset(counts(respawns[0]["lostItems"]))
        assert gains[0]["state"]["tick"] >= respawns[-1]["state"]["tick"]
    if case in ("baker-empty", "baker-missing", "baker-one", "restock"):
        stock = [e for e in named("food-shop-stock") if e["source"] == "baker"]
        assert stock[0]["rowPresent"] == (case != "baker-missing")
        assert stock[0].get("stock") == plan["stock"][0]["count"]
        baker = next(e for e in results if e["source"] == "baker")
        assert baker["reason"] and baker["acquired"] == int(case == "baker-one")
        assert "baker" in order
        if case == "baker-one":
            assert baker["requested"] == 2 and baker["remaining"] == gains[1]["requested"] == 1
        if case == "restock":
            assert named("food-waiting") and stock[-1]["stock"] == 1
    if source in ("baker", "aemad", "kortan") or source.startswith(("brimhaven-", "wydin-", "gerrant-")):
        purchases = [e for e in named("food-shop-purchase") if e["source"] == source]
        assert sum(e["acquired"] for e in purchases) == deficit
        assert all(e["coinsSpent"] > 0 and e["quantity"] <= e["requested"] for e in purchases)
    if source.startswith(("cook-", "wydin-", "gerrant-", "cake-")) or source in ("chicken", "cow"):
        cooked, = [e for e in named("food-cooking") if e["acquired"]]
        assert cooked["cooked"] == item and cooked["consumed"] == cooked["acquired"] == 1
    if case == "burn":
        assert any(e["burned"] == e["consumed"] == 1 and e["raw"] == 2132 for e in named("food-cooking"))
        assert any(e["event"] == "burn" for e in receipt["engineEvents"])
    if case == "low-cooking":
        assert any(e["source"] == "cook-383" and "Cooking" in e["reason"] for e in skipped)
    if case in INGREDIENTS:
        assert any(e["source"] == case and e["acquired"] == 1 for e in named("food-cake-source"))
    if case == "cake-bank":
        assert any(1889 in e["planned"] for e in named("food-cake-bank"))
    key = "source-" + source
    verify_outcome(dict(outcome="pass", handoffs=handoffs, faults={"I02": plan}, checks={
        key: {"tick": gains[-1]["resultState"]["tick"]}, "required-items": dict(id=item, count=counts(inventory)[item]),
    }), dict(outcome="pass", steps=steps, checks=[key, "required-items"], scenarios=["I02"],
             supplyTarget=dict(id=item, count=1, source=source)))


def run(case, directory):
    directory.mkdir(mode=0o700, parents=True)
    plan = fixture(case)
    game = FoodWorld(ROOT, ROOT, shutil.which("bun"), directory, None, "food" + secrets.token_hex(3))
    game.plan = plan
    files = [ROOT / path for path in [SPEC["script"], *SPEC["checksumFiles"]]]
    files.extend(HERE / name for name in ["food-cases.json", *SPEC["adapterFiles"]])
    hashes = {str(path.relative_to(ROOT)): local.digest(path) for path in files}
    receipt = dict(fixture=plan, outcome="fail", candidate=revision(ROOT), checksums=hashes,
                   startedAt=timestamp(), tickMs=local.TICK_MS, events=[], liteBackend="bun",
                   bun=subprocess.check_output([game.bun, "--version"], text=True).strip())
    try:
        with game.started(plan["seed"]) as initial:
            receipt.update(initial=snapshot(initial), version=game.version, saveSha256=local.digest(directory / "initial.sav"))
            p = initial["player"]
            seed = plan["seed"]
            assert (p["worldX"], p["worldZ"], p["level"]) == (seed["position"]["x"], seed["position"]["z"], 0)
            assert counts(initial["inventory"]) == counts(seed["inventory"])
            assert counts(initial["equipment"]) == counts(seed["equipment"])
            assert receipt["initial"]["journal"] == ("in-progress" if case == "board" else "not-started")
            observe(game, receipt)
            receipt["final"] = snapshot(game.state())
            receipt["reloaded"] = snapshot(game.reload())
            receipt["checkpointSaveSha256"] = local.digest(directory / "checkpoint.sav")
        receipt["engineEvents"] = engine_events(directory)
        check(receipt)
        assert all(local.digest(ROOT / name) == value for name, value in hashes.items()), "Candidate changed"
        receipt["outcome"] = "pass"
    except Exception as exc:
        receipt["error"] = repr(exc)
        raise
    finally:
        receipt.update(finishedAt=timestamp(), engineEvents=engine_events(directory))
        write(directory / "result.json", receipt)
        shutil.rmtree(directory / "cache", ignore_errors=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("cases", nargs="+", choices=[*CASES, "all"])
    parser.add_argument("--tick-ms", type=int, choices=[140, 400], default=140)
    parser.add_argument("--plan", action="store_true", help="Print fixture inputs without starting a game.")
    parser.add_argument("--verify", action="store_true", help="Recheck recorded observations without starting a game.")
    args = parser.parse_args()
    if not __debug__ or ("all" in args.cases and len(args.cases) != 1):
        parser.error("Use all alone or individual cases, and run without -O")
    local.TICK_MS = args.tick_ms
    failed = []
    for case in CASES if args.cases == ["all"] else args.cases:
        folder = args.directory.resolve() / case
        if args.plan:
            print(json.dumps(fixture(case)))
            continue
        try:
            if args.verify:
                data = load(folder / "result.json")
                require(data["fixture"] == json.loads(json.dumps(fixture(case))), "Fixture has changed")
                check(data)
                require(data["outcome"] == "pass", "Original attempt failed")
            else:
                run(case, folder)
            print(case, "PASS", flush=True)
        except Exception:
            import traceback
            traceback.print_exc()
            failed.append(case)
    if failed:
        sys.exit("Failed cases " + ", ".join(failed))
