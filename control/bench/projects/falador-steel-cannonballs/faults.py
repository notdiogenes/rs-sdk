"""Use a local native death after the engine accepts the furnace action."""
import json
from pathlib import Path

from suite import require
from support import (BAR, COAL, IRON, BALLS, MOULD, PICK, BANK, at, start, stock,
                     counts, tile, events, check_reload)

HERE = Path(__file__).resolve().parent
RECIPES = {
    "steel": ({IRON: 1, COAL: 2}, {BAR: 1}, COAL),
    "cast": ({BAR: 1, MOULD: 1}, {BALLS: 4, MOULD: 1}, BAR),
}


BANK_ACTIONS = {"load": ("bank-withdraw", "bankWithdraw", MOULD),
                "deposit": ("bank-deposit", "bankDeposit", BAR)}


def coverage(key):
    if key in BANK_ACTIONS:
        return {"C01": "apply"}
    return {"C01": "apply", "I02": "apply"} if key in RECIPES else {}


def fallbacks(key):
    if key not in RECIPES:
        return []
    needed, _, input_id = RECIPES[key]
    names = {IRON: "Iron ore", COAL: "Coal", BAR: "Steel bar", MOULD: "Ammo mould"}
    rows = [
        {"cohort": key, "itemId": item, "item": names[item], "count": count,
         "resolver": "control/tasks/falador-steel-cannonballs.ts loadBatch and resolveItemSupply",
         "limits": "Replace the deficit after native death. See load for primary acquisition paths.",
         "handoff": f"Observe the restored recipe before the recovered {key} conversion and verify saved output.",
         "sources": [{"id": "bank", "requires": f"{count} x {names[item]} at Falador East Bank",
                      "case": "death-full" if item == input_id else "death-partial",
                      "fault": "Remove the carried supply by native death during the furnace interaction"}]}
        for item, count in needed.items()
    ]
    primary = next(row for row in rows if row["itemId"] == (IRON if key == "steel" else MOULD))
    primary["sources"].append({
        "id": "mine" if key == "steel" else "replacement",
        "requires": "Mining 30 and a replacement pickaxe" if key == "steel" else "Dwarf Cannon notes delivery",
        "case": "death-empty", "fault": "Native death with an empty bank removes the entire carried and worn kit",
    })
    return rows


def cases(key):
    if key in BANK_ACTIONS:
        load = key == "load"
        fixture = dict(group="fault", mode="twice", start="bank", inventory={BAR: 1},
                       product="cannonballs" if load else "steel", target=4 if load else 1,
                       bank={MOULD: 1} if load else {},
                       expected=[dict(bag={BAR: 1, MOULD: 1} if load else {}, bank={} if load else {BAR: 1})])
        return [dict(id="death-twice", outcome="pass", fixture=fixture, scenarios=["C01"],
                     checks=["handoff-1", "native-death"], reloadChecks=["saved-checkpoint"])]
    if key not in RECIPES:
        return []
    needed, output, input_id = RECIPES[key]
    rows = []
    for mode in ("twice", "partial", "full", "empty"):
        initial = dict(needed)
        bank, final, equipment = {}, {}, []
        if mode == "partial":
            # The death script protects three costly items. Keep the coal or steel,
            # displacing only the cheaper iron or mould. Bank the retained helmets.
            initial[1163] = final[1163] = 1 if key == "steel" else 2
            bank = {item: count for item, count in needed.items() if item != input_id}
        elif mode in ("full", "empty"):
            if mode == "full":
                bank = dict(needed)
            equipment = [{"id": PICK, "slot": 3, "count": 1}]
        fixture = dict(group="fault", mode=mode, start="furnace",
                       product="steel" if key == "steel" else "cannonballs",
                       inventory=initial, bank=bank, equipment=equipment,
                       expected=[{"bag": output, "bank": final}])
        if mode == "empty":
            # A bank-stock target requires fresh reconciliation before production.
            # During notes delivery the native NPC can replace the lost notes and mould.
            fixture.update(start="bank", target=1 if key == "steel" else 4, skills={"Mining": 30})
            final[PICK] = 1
            if key == "cast":
                fixture["varps"] = {"0": 10}
                final[3] = 1
        source = "bank" if bank else ("mine" if key == "steel" else "replacement")
        rows.append(dict(id=f"death-{mode}", outcome="pass", fixture=fixture,
                         scenarios=["C01"] + (["I02"] if mode != "twice" else []),
                         checks=["handoff-1", "native-death"] + ([f"source-{source}", "required-items"] if mode != "twice" else []),
                         reloadChecks=["saved-checkpoint"]))
    return rows


def prepare_game(game, case):
    step, = case["steps"]
    mode = case["fixture"]["mode"]
    if step in BANK_ACTIONS:
        item, _, object_id = BANK_ACTIONS[step]
        settings = dict(item=item, objectId=object_id, attempts=2, skull=False, armed=str(game.directory / "bank.armed"))
    else:
        settings = dict(item=RECIPES[step][2], attempts=2 if mode == "twice" else 1, skull=mode in ("full", "empty"))
    return HERE / "death-engine.ts", {"RS_BENCH_ACTOR": game.account, "RS_BENCH_DEATH": json.dumps(settings)}


def records(game, log, prefix):
    return [json.loads(line[len(prefix):]) for line in (game.directory / log).read_text().splitlines()
            if line.startswith(prefix)]


def death_sequence(frames, attempts, action, life):
    """Match every injected dispatch, death, and respawn with no intervening gameplay."""
    sent = [f for f in frames if f.get("action") == action]
    require(len(sent) == attempts + 1, "Expected one dispatch per death and one successful retry")
    require(not any(f.get("action") and f["dead"] for f in frames), "Controller dispatched while dead")
    require({f["life"] for f in frames} == set(range(life, life + attempts + 1)), "Unexpected life sequence")
    outcomes = []
    for index, (old, new) in enumerate(zip(sent, sent[1:])):
        require(old["life"] == life + index and new["life"] == old["life"] + 1, "Stale retry")
        dead = next((f for f in frames if f["life"] == old["life"] and f["dead"] and f["hp"] == 0), None)
        born = next((f for f in frames if f["life"] == new["life"] and not f["dead"] and f["hp"] > 0), None)
        require(dead and born and old["tick"] < dead["tick"] < born["tick"] <= new["tick"],
                "Missing in-flight death or fresh living frame")
        require(not any(f.get("action") and f["life"] == old["life"] and f["tick"] > old["tick"]
                        for f in frames), "Old life dispatched again")
        outcomes.append({"dispatched": old, "dead": dead, "respawn": born})
    return outcomes, sent[-1]


def exercise(game, case, initial, api):
    api["entry"](game, case, initial)
    if case["steps"][0] in BANK_ACTIONS:
        (game.directory / "bank.armed").touch(exist_ok=False)
    task = start(game, case, preload=(HERE / "death-sdk.ts",))
    require(task.wait() == 0, "Controller exited before recovering from death")
    if case["steps"][0] in BANK_ACTIONS:
        return inspect_bank_run(game, case, initial, game.state())
    return inspect_run(game, case, initial, game.state(), api)


def inspect_bank_run(game, case, initial, live):
    step, = case["steps"]
    item, action, object_id = BANK_ACTIONS[step]
    fixture = case["fixture"]
    accepted = records(game, "engine.log", "FALADOR_DEATH ")
    packets = records(game, "engine.log", "FALADOR_BANK_PACKET ")
    require([event["attempt"] for event in accepted] == [1, 2] and
            all(event["item"] == item and event["objectId"] == object_id and event["modal"] == 5292
                and at(event["tile"], BANK, 4) for event in accepted), "Expected two bank death triggers")
    require([(event["attempt"], event["tick"], event["accepted"]) for event in packets] ==
            [(event["attempt"], event["tick"], False) for event in accepted],
            "Native bank handler did not reject both stale packets")
    frames = records(game, "task.log", "FALADOR_LIFE ")
    life = initial["player"]["lifeId"]
    deaths, retry = death_sequence(frames, 2, action, life)
    for index, death in enumerate(deaths):
        require(stock(death["respawn"]["bag"]) == stock(fixture["inventory"]),
                "Protected bar lost or stale transaction applied")
        death.update(engine=accepted[index], rejectedPacket=packets[index])
    for dispatch in [d["dispatched"] for d in deaths] + [retry]:
        require(stock(dispatch["bank"]) == stock(fixture["bank"]) and
                stock(dispatch["bag"]) == stock(fixture["inventory"]) and at(dispatch["tile"], BANK, 4),
                "Unexpected bank stock, bag or location at dispatch")
    trace = events(game)
    require(any(e["name"] == "script-finish" and e["outcome"] == "complete" for e in trace),
            "No successful bank exit")
    markers = [e for e in trace if e["name"] == "falador-handoff"]
    require([m["step"] for m in markers] == [step], "Expected exactly one bank handoff")
    marker = markers[0]
    expected = fixture["expected"][0]
    require(marker["lifeId"] == life + 2 and marker["tick"] > retry["tick"] and
            stock(marker["bank"]) == stock(expected["bank"]) and stock(marker["bag"]) == stock(expected["bag"]),
            "Bank handoff missing or repeated")
    require(live and live["inGame"] and not live["player"]["isDead"] and live["player"]["lifeId"] == life + 2
            and counts(live["inventory"]) == stock(expected["bag"]) and at(tile(live), BANK, 4)
            and live["tick"] >= marker["tick"], "Final bank state changed")
    require(not any(f.get("action") in ("useItemOnLoc", "bankWithdraw", "bankDeposit")
                    and f["action"] != action for f in frames), "Unrelated transaction during recovery")
    proof = {k: marker[k] for k in ("bank", "bag", "lifeId", "tick", "tile")}
    proof["retry"] = retry
    return dict(outcome="pass", checks={"handoff-1": proof, "native-death": deaths},
                handoffs=[dict(step=step, tick=marker["tick"], evidence=proof)], faults={"C01": deaths})


def inspect_run(game, case, initial, live, api):
    step, = case["steps"]
    fixture = case["fixture"]
    mode = fixture["mode"]
    n = 2 if mode == "twice" else 1
    recipe, output, input_id = RECIPES[step]
    empty = mode == "empty"
    accepted = records(game, "engine.log", "FALADOR_DEATH ")
    require([r["attempt"] for r in accepted] == list(range(1, n+1)), "Native furnace trigger count")
    require(all(r["item"] == input_id and r["furnace"] == 2781 and r["skull"] == (mode in ("full", "empty"))
                and at(r["tile"], [2975, 3368, 0], 2) for r in accepted), "Unexpected native death trigger")
    frames = records(game, "task.log", "FALADOR_LIFE ")
    life = initial["player"]["lifeId"]
    # A bankless cast must also smelt the replacement steel. Count that action
    # separately from the interrupted and successful casts.
    relevant = [f for f in frames if f.get("action") != "useItemOnLoc" or
                not (empty and step == "cast" and stock(f["bag"])[COAL] >= 2)]
    deaths, retry = death_sequence(relevant, n, "useItemOnLoc", life)
    require(not any(f.get("action") and f["dead"] for f in frames), "Dispatched while dead")
    for index, death in enumerate(deaths):
        dispatched, dead, respawn = death["dispatched"], death["dead"], death["respawn"]
        before = stock(dispatched["bag"])
        require(before == stock(fixture["inventory"]) and stock(dead["bag"]) == before,
                "Unconfirmed payload or item consumed on dead life")
        require(at(respawn["tile"], [3221, 3218, 0], 3), "Expected Lumbridge respawn")
        removed = before - stock(respawn["bag"])
        require(stock(respawn["bag"]) + removed == before, "Items appeared on respawn")
        require(removed == (before if empty else stock(fixture["bank"])), "Unexpected item loss")
        require(not respawn["worn"] and stock(dispatched["worn"]) == counts(fixture["equipment"]),
                "Unexpected worn equipment before or after death")
        death.update(engine=accepted[index], lost=removed)

    trace = events(game)
    require(any(e["name"] == "script-finish" and e["outcome"] == "complete" for e in trace),
            "Missing successful exit")
    markers = [e for e in trace if e["name"] == "falador-handoff"]
    if empty:
        return inspect_bankless(game, case, live, api, frames, trace, markers, deaths, retry)
    require([e["step"] for e in markers] == ["load"] * n + [step], "Unexpected recovery route")
    for index, load in enumerate(markers[:-1]):
        require(load["lifeId"] == life + index + 1 and load["tick"] >= deaths[index]["respawn"]["tick"]
                and at(load["tile"], BANK, 4) and stock(load["bag"]) == recipe
                and stock(load["bank"]) == stock(fixture["expected"][0]["bank"]),
                "Recovery did not reconcile retained and banked stock")
    marker = markers[-1]
    require(retry["life"] == marker["lifeId"] == life+n and stock(retry["bag"]) == recipe and
            stock(marker["bag"]) == output and at(marker["tile"], [2975, 3368, 0], 2),
            "Unverified retry or excess output")
    require(live and live["inGame"] and not live["player"]["isDead"] and live["player"]["lifeId"] == life+n
            and counts(live["inventory"]) == output and tile(live) == marker["tile"]
            and live["tick"] >= marker["tick"], "Final live state differs from handoff")
    actions = [e for e in trace if e["kind"] == "action" and e["name"] == "useItemOnLoc"]
    require(len(actions) == n + 1 and all(e["outcome"] == "dispatched" and e["item"]["id"] == input_id and
            e["parameters"]["locId"] == 2781 for e in actions), "Unexplained furnace dispatch")
    proof = api["furnace_proof"]([actions[-1]], step, stock(retry["bag"]), stock(marker["bag"]), marker["tick"])
    proof.update(tile=marker["tile"], lifeId=life+n, before=retry["bag"], after=marker["bag"])
    handoff = {"step": step, "tick": marker["tick"], "evidence": proof}
    checks = {"handoff-1": proof, "native-death": deaths}
    faults = {"C01": deaths}
    if "I02" in case["scenarios"]:
        item = case["supplyTarget"]["id"]
        source = markers[-2]
        require(deaths[-1]["lost"][item] > 0 and any(e["name"] == "bankWithdraw"
                and e["outcome"] == "dispatched" for e in trace), "Bank replacement was not observed")
        checks["source-bank"] = {k: source[k] for k in ("tick", "lifeId", "bag", "bank", "tile")}
        checks["required-items"] = dict(id=item, count=stock(retry["bag"])[item], tick=retry["tick"])
        faults["I02"] = deaths[-1]["lost"]
    return dict(outcome="pass", checks=checks, handoffs=[handoff], faults=faults)


def verify_reload(game, case, live, reloaded, api):
    proof = check_reload(game, case, live, reloaded)
    expected = case["fixture"]["expected"][0]
    require(proof["bag"] == stock(expected["bag"]) and proof["bank"] == stock(expected["bank"])
            and not proof["worn"], "Saved state differs from the expected recovered load")
    return {"saved-checkpoint": proof}


def inspect_bankless(game, case, live, api, frames, trace, markers, deaths, retry):
    step, = case["steps"]
    casting = step == "cast"
    recipe, output, _ = RECIPES[step]
    birth = deaths[0]["respawn"]
    life = birth["life"]
    route = ["load", "load", "steel"] + (["cast"] if casting else [])
    require([event["step"] for event in markers] == route, "Unexpected empty-bank handoffs")
    first, recovered, smelt = markers[:3]
    require(first["lifeId"] + 1 == life and not first["bank"] and stock(first["bag"]) == recipe,
            "Expected a carried kit and empty bank on first life")
    require(not birth["bag"] and not birth["worn"] and any("bank" in f and not f["bank"]
            and f["life"] == life and f["tick"] <= recovered["tick"] for f in frames),
            "Empty bank and complete loss not observed after respawn")
    require(all(e["lifeId"] == life for e in markers[1:]), "Recovery handoffs crossed another life")
    needed = {IRON: 1, COAL: 2}
    if casting:
        needed[MOULD] = 1
    require(stock(recovered["bag"]) == needed and at(recovered["tile"], BANK, 4)
            and stock(recovered["bank"]) == stock(case["fixture"]["expected"][0]["bank"]),
            "Recovered bank load does not match the newly acquired kit")
    sources = {}
    for item, source, count in [(PICK, "pickaxe-spawn", 1), (IRON, "mine", 1), (COAL, "mine", 2)] + (
            [(MOULD, "replacement", 1)] if casting else []):
        observed = [e for e in trace if e["name"] == "falador-source" and e["lifeId"] == life
                    and e["itemId"] == item and e["source"] == source and e["count"] >= count
                    and birth["tick"] <= e["tick"] <= recovered["tick"]]
        require(observed, f"Missing replacement evidence for {item} via {source}")
        sources[item] = observed[-1]
    require(sources[PICK]["tick"] <= min(sources[IRON]["tick"], sources[COAL]["tick"]),
            "No working pickaxe before mining")
    actions = [e for e in trace if e["kind"] == "action" and e["name"] == "useItemOnLoc"]
    require(len(actions) == 1 + len(route[2:]), "Unexpected furnace interaction count")
    before = stock(recovered["bag"])
    for action, event in zip(actions[1:], markers[2:]):
        require(at(event["tile"], [2975, 3368, 0], 2), "Unexpected furnace tile")
        after = stock(event["bag"])
        api["furnace_proof"]([action], event["step"], before, after, event["tick"])
        before = after
    final = markers[-1]
    require(live and live["inGame"] and not live["player"]["isDead"] and live["player"]["lifeId"] == life
            and counts(live["inventory"]) == output == before and tile(live) == final["tile"]
            and live["tick"] >= final["tick"] and stock(retry["bag"]) == recipe,
            "Missing bankless recovery product")
    item = case["supplyTarget"]["id"]
    proof = dict(sources=sources, lifeId=life, loadTick=recovered["tick"], smeltTick=smelt["tick"],
                 tile=final["tile"], bag=before)
    checks = {"native-death": deaths, "handoff-1": proof,
              "source-" + case["supplyTarget"]["source"]: sources[item],
              "required-items": dict(id=item, count=stock(recovered["bag"])[item], tick=recovered["tick"])}
    return dict(outcome="pass", checks=checks, handoffs=[dict(step=step, tick=final["tick"], evidence=proof)],
                faults={"C01": deaths, "I02": deaths[0]["lost"]})
