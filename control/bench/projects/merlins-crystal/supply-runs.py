"""I02 source isolation and control runs. Keep fresh 400 ms checkpoint campaigns separate."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import time
import traceback

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
import local_game as local
from main import revision, timestamp, verify_outcome
from suite import load, require, validate_spec, write

SPEC = load(HERE / "supply-cases.json")
validate_spec(SPEC)
CASES = {s["case"]: (r, s) for r in SPEC["itemFallbacks"] for s in r["sources"]}
for family, rank in SPEC["priority"].items():
    require(Counter(rank) == Counter(s["id"] for r, s in CASES.values() if r["family"] == family),
            "Incorrect priority list for " + family)
GAMES = {
    "mace-stock": "mace-flynn-steel", "mace-board": "mace-ardougne",
    "tinderbox-empty": "tinderbox-ardougne", "tinderbox-loss": "tinderbox-arhein",
    "bucket-claimed": "bucket-arhein", "repellent-claimed": "repellent-repellent-spawn",
    "coins-empty": "coins-citizens", "coins-partial": "coins-citizens",
    "bones-pressure": "bones-bank", "bones-no-drop": "bones-keep-bats",
    "smith-bank": "mace-smith-steel", "smith-furnace": "mace-smith-steel",
    "smith-hammer-shop": "mace-smith-steel", "smith-hammer-spawn": "mace-smith-steel",
}
KIT = [590, 1925, 28, 2309]
BOARD = ["board-outbound", "land-keep", "reach-mordred", "spare-mordred"]
JOURNAL = {"prepare": 0, **dict.fromkeys(BOARD[:3], 3), **dict.fromkeys([
    "spare-mordred", "collect-bat-bones", "request-candle", "collect-wax", "trade-wax", "light-candle"], 4)}
BARS = {1420: 2351, 1424: 2353, 1430: 2361}


def items(ids):
    return [dict(id=i, count=1) for i in ids]


def fixture(case):
    row, provider = CASES[GAMES.get(case, case)]
    family, item, source = row["family"], row["itemId"], provider["id"]
    rank = SPEC["priority"][family]
    unavailable = rank[:rank.index(source)]
    if family == "mace" and source == "bank":
        unavailable = []  # Combined bank withdraws the item. The carried provider still has to equip it.
    kit = KIT + [379] * 3
    equipment = [(1123, 4), (1073, 7)]
    if family != "mace":
        equipment.append((1430, 3))
    position = provider.get("position", [2809, 3441])
    steps, stock, bank, coins, rival = ["prepare"], [], [], 5000, None
    if source == "bank":
        bank.append(item)
    if family == "mace":
        if source == "carried":
            kit.append(item)
        kit.extend(provider.get("inputs", []))
        if source.startswith("smith-"):
            # The resolver prefers carried, then banked bars. Keep earlier materials
            # available too so the forced skip for each higher-ranked metal is observable.
            bars = list(BARS.values())
            kit.extend(bars[:bars.index(BARS[item])])
        if case == "mace-stock":
            unavailable = []
            stock.append(dict(shop="maceshop", id=1420, count=0))
        if case == "mace-board":
            steps = BOARD
        if case == "smith-bank":
            for i in [2347, BARS[item]]:
                kit.remove(i)
                bank.append(i)
        if case == "smith-furnace":
            kit.remove(BARS[item])
            bank.extend([440, 453, 453])
        if case.startswith("smith-hammer-"):
            kit.remove(2347)
            if case.endswith("-spawn"):
                stock.append(dict(shop="khazardshop", id=2347, count=0))
    elif family == "coins":
        if row["cohort"] == "light-candle":
            # An island pile funds a local shop. Two piles cannot cover a loaf even with 14 coins.
            kit.remove(590)
            kit.extend([530, 38])
            steps, coins = ["light-candle"], 0
            position = [2767, 3122]
            kit.append(1588)
        else:
            kit.remove(2309)
            coins = 14
        if case in ("coins-empty", "coins-partial"):
            coins, unavailable = 0, []
            if case == "coins-partial":
                bank.extend([995] * 12)
    elif family == "bones":
        steps = ["collect-bat-bones", "request-candle"]
        if source == "loose-drop":
            rival = dict(id=item, x=2809, z=3441)
        if case == "bones-pressure":
            kit.extend([1931] * (27 - len(kit)))
        if case == "bones-no-drop":
            unavailable = []
    elif family == "wax":
        kit.append(530)
        steps = ["collect-wax", "trade-wax"]
        if source == "bank":
            kit.remove(1925)
            kit.remove(28)
    else:
        kit.remove(item)
        if case == "tinderbox-empty":
            stock.append(dict(shop="arheinstore", id=item, count=0))
            unavailable = []
        if row["cohort"] == "collect-wax":
            steps = ["collect-wax"]
            kit.append(530)
        if case == "tinderbox-loss" or row["cohort"] == "light-candle":
            kit.extend([530, 38])
            steps = ["light-candle"]
        if case == "bucket-claimed":
            rival = dict(id=1925, x=2766, z=3441)
            unavailable = []
        if case == "repellent-claimed":
            rival = dict(id=28, x=2807, z=3450)
            # Require this repellent to feed the wax exchange in the same invocation.
            steps = ["collect-wax", "trade-wax"]
            kit.append(530)
    varps = {"14": JOURNAL[steps[0]], "15": 2 if steps[0] == "collect-wax" else 0}
    if source.startswith("ground-brimhaven-"):
        varps.update({"145": 4, "188": 11})
    if source in ("fremennik", "sigmund"):
        varps["347"] = 10
    if source == "obli":
        varps["116"] = 15
    if source == "chadwell":
        varps.update({"165": 30, "68": 16})
    seed = dict(position=dict(x=position[0], z=position[1], level=position[2] if len(position) == 3 else 0),
                varps=varps, inventory=items(kit) + ([dict(id=995, count=coins)] if coins else []),
                bank=[dict(id=i, count=n) for i, n in Counter(bank).items()],
                equipment=[dict(id=i, slot=s, count=1) for i, s in equipment],
                skills=dict(attack=90, defence=90, strength=90, hitpoints=90, thieving=99, agility=90,
                            smithing=99, mining=99, cooking=99))
    return dict(case=case, family=family, id=item, source=source, steps=steps, seed=seed, stock=stock,
                unavailable=unavailable, rival=rival, drop=source if source in ("barbarian", "black-knight") else None)


class SupplyWorld(local.LocalGame):
    def _spawn(self, command, cwd, env, log):
        if log == "engine.log":
            command = [self.bun, "--preload", HERE / "supply-fixture.ts", *command[1:]]
            fault = {key: self.plan[key] for key in ("stock", "drop")}
            env = dict(env, MERLIN_SUPPLY_ACTOR=self.account, MERLIN_SUPPLY_FAULT=json.dumps(fault))
        return super()._spawn(command, cwd, env, log)


def counts(items):
    values = Counter()
    for i in items:
        values[i["id"]] += i.get("count", 1)
    return values


def snapshot(state):
    return dict(tick=state["tick"], player={k: state["player"][k] for k in ("worldX", "worldZ", "level", "hp")},
                journal=state["questJournal"]["7368"], inventory=[dict(id=i["id"], count=i["count"])
                for i in state["inventory"]], equipment=[dict(id=i["id"], slot=i["slot"]) for i in state["equipment"]])


def records(path, prefix):
    if not path.exists():
        return []
    return [json.loads(line[len(prefix):]) for line in path.read_text().splitlines() if line.startswith(prefix)]


def rival_action(game, stack):
    action = game.plan["rival"]
    directory = game.directory / "rival"
    directory.mkdir(mode=0o700)
    rival = local.LocalGame(ROOT, ROOT, game.bun, directory, None, "rival" + secrets.token_hex(3))
    rival.gateway_port = game.gateway_port
    for key in ("SERVER", "GATEWAY_URL"):
        rival.task_env[key] = game.task_env[key]
    rival.bot_env.touch(mode=0o600)
    rival.bot_env.write_text("".join(f"{k}={v}\n" for k, v in rival.task_env.items()))
    save = game.profile_dir / (rival.account + ".sav")
    item, x, z = action["id"], action["x"], action["z"]
    drop = item == 530
    write(directory / "seed.json", dict(position=dict(x=x - int(item == 28), z=z, level=0),
                                         inventory=items([item]) if drop else []))

    def cleanup():
        for proc in reversed(rival.processes):
            local.stop(proc)
        shutil.rmtree(directory / "cache", ignore_errors=True)

    stack.callback(cleanup)
    seed = rival._spawn([game.bun, local.TOOLS / "seed.ts", ROOT, save, directory / "seed.json"], ROOT, {}, "seed.log")
    require(seed.wait() == 0, "Rival save generation failed")
    rival.attach("lite.log")
    proc = rival.start_script(HERE / "supply-rival.ts", env={"MERLIN_SUPPLY_RIVAL": json.dumps(action)})
    require(proc.wait() == 0, "Rival could not perform the required action")
    evidence, = records(directory / "task.log", "MERLIN_RIVAL ")
    require(counts(rival.state()["inventory"])[item] == int(not drop), "Wrong rival inventory")
    if drop:
        game.wait_for_state(lambda state: any(i["id"] == item and (i["x"], i["z"]) == (x, z)
                                              for i in state["groundItems"]))
    return evidence

def matches(e, plan):
    if plan["family"] == "mace":
        return e.get("goal") == "mace"
    return e.get("itemId") == plan["id"]


def observe(game, receipt):
    plan = game.plan
    case, stop = plan["case"], plan["steps"][-1]
    preloads = [HERE / "supply-probe.ts"] if plan["unavailable"] else []
    preloads.append(HERE / "exchange-boundary.ts")
    env = {"RS_MERLINS_BENCH_BOUNDARY": stop, "MERLIN_SUPPLY_PROBE": json.dumps(dict(
               scenario=case, id=plan["id"], unavailable=plan["unavailable"])),
           "RS_MERLINS_BENCH_ROUTE": plan["steps"][0]}
    if plan["family"] == "coins" and stop == "prepare":
        preloads.append(HERE / "bread-probe.ts")
        env["BREAD_UNAVAILABLE"] = '["bank"]'
    proc = game.start_script(ROOT / SPEC["script"], preload=preloads, env=env)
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
            if (case in ("bucket-karamja", "tinderbox-obli") and name == "interactNpc"
                    and e.get("outcome") == "dispatched" and e.get("target", {}).get("id") in (380, 510)):
                receipt["events"].append(dict(name="tool-travel-npc", npc=e["target"]["id"], tick=e["before"]["tick"]))
            if name.startswith(("requirement-", "smith-", "tool-", "quest-coin-", "merlin-gear-",
                                "merlins-crystal-wax-", "merlins-crystal-bat-", "quest-ground-item-")) or name in (
                    "merlins-crystal-stage-selected", "merlins-crystal-supply-bought", "merlins-crystal-controller",
                    "merlins-crystal-handoff", "merlins-crystal-death-observed", "quest-combat-loadout", "bread-shop-stock", "al-kharid-toll-crossed"):
                receipt["events"].append(e)
            if name in ("requirement-source-outcome", "merlins-crystal-handoff"):
                print(case, name, e.get("source"), e.get("step"), e.get("reason"), flush=True)
            if name == "merlins-crystal-handoff" and e["step"] == stop:
                receipt.update(plannedStop=stop, exit=proc.wait())
                require(receipt["exit"] == 75, "Controller did not stop at the requested audit boundary")
                require(len(game.scripts) == 1, "Expected one controller invocation")
                return
            if name != "requirement-source-outcome" or not matches(e, plan):
                continue
            if case != "repellent-claimed" and e["source"] == plan["source"] and e["remaining"]:
                raise ValueError("Selected source failed: " + str(e.get("reason")))
            if e["acquired"] > 0 and e["source"] != plan["source"]:
                followup = case == "mace-bank" and e["source"] == "carried"
                partial = case == "coins-partial" and e["source"] == "bank"
                require(followup or partial, "Unexpected source " + e["source"])


def check(receipt):
    plan = receipt["fixture"]
    case, source, family, item = (plan[k] for k in ("case", "source", "family", "id"))
    steps = plan["steps"]

    def named(name):
        return [e for e in receipt["events"] if e["name"] == name]

    handoffs = named("merlins-crystal-handoff")
    assert [e["step"] for e in handoffs] == steps, "Wrong handoff sequence"
    assert all(e["journalStage"] == JOURNAL[e["step"]] for e in handoffs), "Wrong journal stage"
    assert receipt["plannedStop"] == steps[-1] and not named("merlins-crystal-death-observed")
    logins = [e for e in receipt["engineEvents"] if e["event"] == "login"]
    assert [e["stage"] for e in logins] == [JOURNAL[steps[0]], JOURNAL[steps[-1]]], "Login stages"
    assert logins[0]["components"] == plan["seed"]["varps"]["15"]
    initial, final, saved = (receipt[k] for k in ("initial", "final", "reloaded"))
    assert counts(final["inventory"]) == counts(saved["inventory"]) == counts(handoffs[-1]["evidence"]["state"]["inventory"])
    assert final["equipment"] == saved["equipment"]
    assert final["journal"] == saved["journal"] == ("not-started" if steps[-1] == "prepare" else "in-progress")
    first = handoffs[0]["evidence"]["state"]
    inventory, retained = counts(first["inventory"]), counts(saved["inventory"])
    if steps[0] in ("prepare", "board-outbound"):
        assert all(inventory[i] >= 1 for i in KIT) and inventory[379] >= 3
        expected = item if family == "mace" else 1430
        assert any(i["id"] == expected for i in first["equipment"])
        assert any(i["id"] == expected and i["slot"] == 3 for i in saved["equipment"])
    if steps == BOARD:
        assert any(e["boss"] == "Sir Mordred" and e["outcome"] == "ready" for e in named("quest-combat-loadout"))
    skips = [e for e in named("requirement-source-skipped") if matches(e, plan)]
    assert all(e["reason"] and e["path"] for e in skips)
    assert [e["source"] for e in skips if e["source"] in plan["unavailable"]][:len(plan["unavailable"])] == \
        plan["unavailable"], "Missing ordered skip evidence"
    outcomes = [e for e in named("requirement-source-outcome") if matches(e, plan)]
    for e in outcomes:
        assert e["path"] and e["requested"] == e["target"] - e["before"] > 0
        assert e["acquired"] == e["after"] - e["before"]
        assert e["remaining"] == max(0, e["target"] - e["after"])
        assert not e["remaining"] or e["reason"]
    gains = [e for e in outcomes if e["acquired"] > 0]
    expected_sources = ["bank", "carried"] if case == "mace-bank" else \
        ["bank", "citizens"] if case == "coins-partial" else [source]
    assert [e["source"] for e in gains] == expected_sources, "Unexpected successful providers"
    assert gains[-1]["remaining"] == 0 and gains[-1]["resultState"]["tick"] <= handoffs[0]["tick"]
    gain = next(e for e in gains if e["source"] == source)
    island_coins = source.startswith("ground-brimhaven-")
    island_tool = case in ("tinderbox-karamja", "tinderbox-jiminua", "tinderbox-obli", "bucket-karamja")
    if island_coins or island_tool:
        shop, tool = ("jiminua", 590) if island_coins else (source, item)
        stocks = named("tool-shop-stock")
        purchase, = named("tool-shop-purchase")
        bought, = [e for e in named("requirement-source-outcome") if e.get("itemId") == tool and e["acquired"]]
        assert all(e["source"] == shop and e["itemId"] == tool and e["requested"] == 1
                   for e in [*stocks, purchase, bought])
        assert len(stocks) == (2 if island_coins else 1)
        price = stocks[-1]["price"]
        assert all(e["rowPresent"] and e["stock"] > 0 and e["price"] == price for e in stocks)
        assert purchase["before"] == 0 and purchase["quantity"] == purchase["acquired"] == bought["acquired"] == 1
        assert price == purchase["coinsSpent"] == bought["coinsSpent"] > 0
        assert stocks[-1]["state"]["tick"] <= purchase["state"]["tick"] <= bought["resultState"]["tick"]
        funds = counts(initial["inventory"])[995]
        if island_coins:
            assert funds == stocks[0]["coins"] == gain["before"] == 0 and gain["target"] == price
            pickup, = named("quest-coin-pickup")
            tile = CASES[case][1]["position"]
            assert [pickup["x"], pickup["z"]] == tile
            assert inventory[1588] == 1
            doors = [(e["door"], e["entered"]) for e in named("quest-coin-mansion-door") if e["success"]]
            assert doors == [(2627, True), (2621, True), (2621, False), (2627, False)], doors
            assert pickup["after"] - pickup["before"] == gain["acquired"] >= price
            assert stocks[0]["state"]["tick"] <= pickup["state"]["tick"] <= stocks[-1]["state"]["tick"]
            funds = gain["after"]
        # Only a dispatched Shilo cart can explain a pre-purchase debit. Both mainland ferries cost 30.
        trips = named("tool-travel-npc")
        cart = any(e["npc"] == 510 and e["tick"] <= stocks[0]["state"]["tick"] for e in trips)
        assert not cart or case == "tinderbox-obli"
        assert funds - stocks[-1]["coins"] == (min(200, max(10, funds * 5 // 100)) if cart else 0)
        if case == "bucket-karamja":
            assert any(e["npc"] == 380 and e["tick"] >= purchase["state"]["tick"] for e in trips)
            assert any(e.get("goal") == "candle" and e["source"] == "bank" and e["remaining"]
                       and "Candle bank unavailable in bucket-karamja" in e["reason"]
                       for e in named("requirement-source-outcome"))
            assert any(e.get("itemId") == 30 and e["source"] == "bank" for e in named("requirement-source-skipped"))
        assert stocks[-1]["coins"] - price - inventory[995] == (30 if case == "bucket-karamja" else 0)
    elif family == "coins":
        assert gain["target"] == 15 and gain["after"] >= 15
        if case == "coins-farmer":
            assert any(not e["entered"] and e["success"] for e in named("quest-coin-farmer-stile"))
        if case == "coins-partial":
            assert gains[0]["after"] == 12 and gain["requested"] == 3
        buyer = [e for e in named("requirement-source-outcome") if e.get("itemId") == 2309 and e["acquired"] == 1]
        if source == "watchman" and inventory[995] == gain["after"]:
            assert inventory[2309] == 1
        else:
            assert len(buyer) == 1 and buyer[0]["coinsSpent"] == gain["after"] - inventory[995] > 0
    else:
        assert gain["acquired"] == 1 and gain["itemId"] == item
    if source.startswith("flynn-") or not island_tool and named("tool-shop-purchase") and item in (590, 1925):
        spent = counts(initial["inventory"])[995] - inventory[995]
        tolls = [e for e in named("al-kharid-toll-crossed") if e["accepted"]]
        if tolls:
            assert source == "alkharid" and len(tolls) == 1 and tolls[0]["east"]
            row, = [e for e in named("tool-shop-stock") if e["source"] == source]
            assert row["coins"] == counts(initial["inventory"])[995] - 10
            assert row["price"] == gain["coinsSpent"] == row["coins"] - inventory[995] > 0
        else:
            assert gain["coinsSpent"] == spent > 0
    if steps[0] == "collect-bat-bones":
        assert inventory[530] == retained[530] == 1 and logins[1]["components"] & 2
        if source != "bank":
            assert any(e["acquired"] for e in named("merlins-crystal-bat-pickup"))
        if source.endswith("-bats"):
            assert any(e["id"] == (412 if source == "small-bats" else 78) for e in named("merlins-crystal-bat-target"))
        if case == "bones-no-drop":
            assert [e["source"] for e in outcomes if e["remaining"]] == ["bank", "loose-drop"]
        if case == "bones-pressure":
            assert len(initial["inventory"]) == 28 and named("merlins-crystal-bat-bank-space")
    if steps[0] == "collect-wax":
        assert inventory[30] == 1 and inventory[1925] == 0
        if steps[-1] == "trade-wax":
            assert retained[30] == 0 and retained[38] == 1 and not logins[1]["components"] & 2
        if source != "bank":
            assert any(e["page"] == "repelled" for e in named("merlins-crystal-wax-page"))
            if source.startswith("hive-"):
                tile = list(map(int, source.split("-")[1:]))
                assert any(e["tile"] == tile and e["intent"] == "repel" for e in named("merlins-crystal-wax-dispatch"))
    if steps == ["light-candle"]:
        assert inventory[590] == inventory[32] == 1 and inventory[38] == 0
    if plan["drop"]:
        assert any(e["event"] == "roll" for e in receipt["engineEvents"])
    if plan["rival"]:
        assert all(receipt["rival"][k] == v for k, v in plan["rival"].items())
        assert receipt["rival"]["tick"] <= gain["state"]["tick"]
        if case == "bucket-claimed":
            assert any(e["source"] == "catherby" and e["remaining"] for e in outcomes)
        if case == "repellent-claimed":
            assert any(e["remaining"] for e in outcomes) and named("tool-waiting")
    for row in plan["stock"]:
        assert any(e["event"] == "stock" and all(e[k] == v for k, v in row.items()) for e in receipt["engineEvents"])
        assert any(e["itemId"] == row["id"] and e.get("stock") == row["count"]
                   for e in named("tool-shop-stock") + named("merlin-gear-stock"))
    if source.startswith("smith-"):
        assert any(e["itemId"] == item and e["acquired"] == 1 for e in named("smith-source"))
        assert inventory[BARS[item]] == 0 and inventory[2347] == 1
        bars = list(BARS.values())
        assert all(inventory[i] == 1 for i in bars[:bars.index(BARS[item])]), "Earlier bars were consumed"
        required = {
            "smith-bank": [("smith-bar-bank", BARS[item], 1), ("smith-hammer-bank", 2347, 1)],
            "smith-furnace": [("smith-ore-bank", 440, 1), ("smith-coal-bank", 453, 2), ("smelt-falador", BARS[item], 1)],
            "smith-hammer-shop": [("hammer-khazard", 2347, 1)],
            "smith-hammer-spawn": [("hammer-spawn", 2347, 1)],
        }
        for key, ingredient, amount in required.get(case, []):
            assert any(e["source"] == key and e["itemId"] == ingredient and e["path"]
                       and e["acquired"] == e["requested"] == amount and not e["remaining"]
                       for e in named("smith-source")), "Missing ingredient evidence for " + key
        if case == "smith-furnace":
            assert inventory[440] == inventory[453] == 0
        if case == "smith-hammer-spawn":
            assert any(e["source"] == "hammer-khazard" and e["reason"] and e["remaining"] == 1
                       for e in named("smith-source")), "Primary hammer source did not fail"
    key = "source-" + source
    verify_outcome(dict(outcome="pass", handoffs=handoffs, faults={"I02": plan}, checks={
        key: dict(tick=gain["resultState"]["tick"]), "required-items": dict(id=item, count=gain["acquired"]),
    }), dict(outcome="pass", steps=steps, checks=[key, "required-items"], scenarios=["I02"],
             supplyTarget=dict(id=item, count=1, source=source)))


def run(case, directory):
    directory.mkdir(mode=0o700, parents=True)
    game = SupplyWorld(ROOT, ROOT, shutil.which("bun"), directory, None, "supply" + secrets.token_hex(3))
    plan = game.plan = fixture(case)
    files = [ROOT / path for path in [SPEC["script"], *SPEC["checksumFiles"]]]
    files.extend(HERE / name for name in ["supply-cases.json", *SPEC["adapterFiles"]])
    hashes = {str(path.relative_to(ROOT)): local.digest(path) for path in files}
    receipt = dict(fixture=plan, outcome="fail", candidate=revision(ROOT), checksums=hashes,
                   startedAt=timestamp(), tickMs=local.TICK_MS, events=[], liteBackend="bun",
                   bun=subprocess.check_output([game.bun, "--version"], text=True).strip())
    try:
        with game.started(plan["seed"]) as initial, ExitStack() as stack:
            receipt.update(initial=snapshot(initial), version=game.version, saveSha256=local.digest(directory / "initial.sav"))
            seed = plan["seed"]
            assert [initial["player"][k] for k in ("worldX", "worldZ", "level")] == list(seed["position"].values())
            assert counts(initial["inventory"]) == counts(seed["inventory"])
            assert counts(initial["equipment"]) == counts(seed["equipment"])
            assert receipt["initial"]["journal"] == ("in-progress" if seed["varps"]["14"] else "not-started")
            if plan["rival"]:
                receipt["rival"] = rival_action(game, stack)
            observe(game, receipt)
            receipt["final"] = snapshot(game.state())
            receipt["reloaded"] = snapshot(game.reload())
            receipt["checkpointSaveSha256"] = local.digest(directory / "checkpoint.sav")
        receipt["engineEvents"] = records(directory / "engine.log", "MERLIN_SUPPLY ")
        check(receipt)
        assert all(local.digest(ROOT / name) == value for name, value in hashes.items()), "Candidate changed"
        receipt["outcome"] = "pass"
    except Exception as exc:
        receipt["error"] = repr(exc)
        raise
    finally:
        receipt.update(finishedAt=timestamp(), engineEvents=records(directory / "engine.log", "MERLIN_SUPPLY "))
        write(directory / "result.json", receipt)
        shutil.rmtree(directory / "cache", ignore_errors=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("cases", nargs="+", choices=[*CASES, *GAMES, "all"])
    parser.add_argument("--tick-ms", type=int, choices=[140, 400], default=140)
    parser.add_argument("--jobs", type=int, choices=range(1, 5), default=1)
    parser.add_argument("--plan", action="store_true", help="Print fixture inputs without starting a game.")
    parser.add_argument("--verify", action="store_true", help="Recheck saved live receipts without launching a game.")
    args = parser.parse_args()
    if not __debug__ or ("all" in args.cases and len(args.cases) != 1) or len(set(args.cases)) != len(args.cases):
        parser.error("Use all alone or unique case IDs and run without -O")
    local.TICK_MS = args.tick_ms

    def execute(case):
        folder = args.directory.resolve() / case
        try:
            if args.plan:
                print(json.dumps(fixture(case)))
                return
            if args.verify:
                data = load(folder / "result.json")
                require(data["fixture"] == fixture(case), "Fixture has changed")
                check(data)
                require(data["outcome"] == "pass", "Original attempt failed")
            else:
                run(case, folder)
            print(case, "PASS", flush=True)
        except Exception:
            traceback.print_exc()
            return case

    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        failed = list(filter(None, pool.map(execute, [*CASES, *GAMES] if args.cases == ["all"] else args.cases)))
    if failed:
        sys.exit("Failed cases " + ", ".join(failed))
