"""Use a local native death after the engine accepts the furnace action."""
import json
from pathlib import Path

from suite import require
from support import (BAR, COAL, IRON, BALLS, MOULD, FURNACE, BANK, at, start, stock,
                     counts, tile, events, check_reload)

HERE = Path(__file__).resolve().parent
RECIPES = {
    "steel": ({IRON: 1, COAL: 2}, {BAR: 1}, COAL),
    "cast": ({BAR: 1, MOULD: 1}, {BALLS: 4, MOULD: 1}, BAR),
}


def coverage(key):
    return {"C01": "apply", "I02": "apply"} if key in RECIPES else {}


def fallbacks(key):
    if key not in RECIPES:
        return []
    needed, _, input_id = RECIPES[key]
    names = {IRON: "Iron ore", COAL: "Coal", BAR: "Steel bar", MOULD: "Ammo mould"}
    return [
        {"cohort": key, "itemId": item, "item": names[item], "count": count,
         "resolver": "control/tasks/falador-steel-cannonballs.ts loadBatch and resolveItemSupply",
         "limits": "Replace the deficit after native death. See load for primary acquisition paths.",
         "handoff": f"Observe the restored recipe before the recovered {key} conversion and verify saved output.",
         "sources": [{"id": "bank", "requires": f"{count} x {names[item]} at Falador East Bank",
                      "case": "death-full" if item == input_id else "death-partial",
                      "fault": "Remove the carried supply by native death during the furnace interaction"}]}
        for item, count in needed.items()
    ]


def cases(key):
    if key not in RECIPES:
        return []
    needed, output, input_id = RECIPES[key]
    rows = []
    for mode in ("twice", "partial", "full"):
        initial = dict(needed)
        bank, final, equipment = {}, {}, []
        if mode == "partial":
            # The death script protects three costly items. Keep the coal or steel,
            # displacing only the cheaper iron or mould. Bank the retained helmets.
            initial[1163] = final[1163] = 1 if key == "steel" else 2
            bank = {item: count for item, count in needed.items() if item != input_id}
        elif mode == "full":
            bank = dict(needed)
            equipment = [{"id": 1265, "slot": 3, "count": 1}]
        fixture = dict(group="fault", mode=mode, start="furnace",
                       product="steel" if key == "steel" else "cannonballs",
                       inventory=initial, bank=bank, equipment=equipment,
                       expected=[{"bag": output, "bank": final}])
        rows.append(dict(id=f"death-{mode}", outcome="pass", fixture=fixture,
                         scenarios=["C01"] + (["I02"] if bank else []),
                         checks=["handoff-1", "native-death"] + (["source-bank", "required-items"] if bank else []),
                         reloadChecks=["saved-checkpoint"]))
    return rows


def prepare_game(game, case):
    step, = case["steps"]
    mode = case["fixture"]["mode"]
    settings = dict(item=RECIPES[step][2], attempts=2 if mode == "twice" else 1, skull=mode == "full")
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
    task = start(game, case, preload=(HERE / "death-sdk.ts",))
    require(task.wait() == 0, "Controller exited before recovering from death")
    return inspect_run(game, case, initial, game.state(), api)


def inspect_run(game, case, initial, live, api):
    step, = case["steps"]
    fixture = case["fixture"]
    mode = fixture["mode"]
    n = 2 if mode == "twice" else 1
    recipe, output, input_id = RECIPES[step]
    accepted = records(game, "engine.log", "FALADOR_DEATH ")
    require([r["attempt"] for r in accepted] == list(range(1, n+1)), "Native furnace trigger count")
    require(all(r["item"] == input_id and r["furnace"] == 2781 and r["skull"] == (mode == "full")
                and at(r["tile"], [2975, 3368, 0], 2) for r in accepted), "Unexpected native death trigger")
    frames = records(game, "task.log", "FALADOR_LIFE ")
    life = initial["player"]["lifeId"]
    deaths, retry = death_sequence(frames, n, "useItemOnLoc", life)
    for index, death in enumerate(deaths):
        dispatched, dead, respawn = death["dispatched"], death["dead"], death["respawn"]
        before = stock(dispatched["bag"])
        require(before == stock(fixture["inventory"]) and stock(dead["bag"]) == before,
                "Unconfirmed payload or item consumed on dead life")
        require(at(respawn["tile"], [3221, 3218, 0], 3), "Expected Lumbridge respawn")
        removed = before - stock(respawn["bag"])
        require(stock(respawn["bag"]) + removed == before, "Items appeared on respawn")
        require(removed == stock(fixture["bank"]), "Unexpected item loss")
        require(not respawn["worn"] and stock(dispatched["worn"]) == counts(fixture["equipment"]),
                "Unexpected worn equipment before or after death")
        death.update(engine=accepted[index], lost=removed)

    trace = events(game)
    require(any(e["name"] == "script-finish" and e["outcome"] == "complete" for e in trace),
            "Missing successful exit")
    markers = [e for e in trace if e["name"] == "falador-handoff"]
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
