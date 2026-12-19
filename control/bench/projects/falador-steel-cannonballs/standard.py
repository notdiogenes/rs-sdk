"""Normal-controller observations for the Falador Smithing bench."""
import supplies
from suite import require
from support import (BANK, FURNACE, BAR, BALLS, COAL, IRON, MOULD, HERE, TASK,
                     at, check_reload, counts, events, inspect_bank, saved,
                     seed_config, start, stock, tile)


def entry(game, case, initial):
    config = seed_config(case)
    require(initial["inGame"] and not initial["player"]["isDead"], "No living player at entry")
    require(tile(initial) == [config["position"][k] for k in ("x","z","level")], "Wrong seed tile")
    for name, level in config["skills"].items():
        skill = next(s for s in initial["skills"] if s["name"] == name)
        require(skill["level"] == level, f"Wrong {name} at entry")
    seeded = saved(game.directory / "initial.sav")
    require(seeded == tuple(counts(config[k]) for k in ("inventory", "equipment", "bank")),
            "Seeded stock differs from requested fixture")
    require((counts(initial["inventory"]), counts(initial["equipment"])) == seeded[:2],
            "Starting bag or equipment differs after login")


def furnace_proof(trace, step, before, after, tick):
    dispatch = [e for e in trace if e["kind"] == "action" and e["name"] == "useItemOnLoc"]
    require(len(dispatch) == 1 and dispatch[0]["outcome"] == "dispatched", "Expected one furnace dispatch")
    sent = dispatch[0]
    params = sent["parameters"]
    require([params["locId"], params["x"], params["z"]] == [2781, 2975, 3368], "Wrong furnace")
    require(sent["item"]["id"] == (BAR if step == "cast" else COAL), "Wrong furnace input")
    delta = {BAR: -1, BALLS: 4} if step == "cast" else {IRON: -1, COAL: -2, BAR: 1}
    if step == "cast":
        require(before[MOULD] == after[MOULD] == 1, "Mould was not retained")
    expected = before.copy()
    expected.update(delta)
    require(expected == after, f"Unexpected {step} conversion")
    require(sent["before"]["tick"] < tick, "Conversion without advancing tick")
    return {"item": sent["item"]["id"], "furnace": params["locId"], "dispatchTick": sent["before"]["tick"]}


def observed(case, initial, trace):
    fixture = case["fixture"]
    route = fixture.get("route", case["steps"])
    require(len(route) == len(fixture["expected"]), "Wrong number of expected handoffs")
    milestones = [i for i,e in enumerate(trace) if e["kind"] == "milestone" and e["name"] == "falador-handoff"]
    require([trace[i]["step"] for i in milestones] == route, "Missing, repeated or out-of-order handoff")
    require(any(e["name"] == "script-finish" and e["outcome"] == "complete" for e in trace),
            "Missing successful script exit")
    previous_tick = initial["tick"]
    before = counts(initial["inventory"])
    bank = stock(fixture.get("bank", {}))
    output = BALLS if fixture["product"] == "cannonballs" else BAR
    cursor, handoffs = 0, []
    for index, expected in zip(milestones, fixture["expected"]):
        frame = trace[index]
        step, tick = frame["step"], frame["tick"]
        require(tick >= previous_tick and frame["lifeId"] == initial["player"]["lifeId"],
                "Stale handoff or unexpected death")
        bag = stock(frame["bag"])
        require(bag == stock(expected["bag"]), f"Wrong {step} inventory: {bag}")
        require(bag == counts(frame["state"]["inventory"]), f"Snapshot disagrees with {step} counts")
        evidence = {"tile": frame["tile"], "lifeId": frame["lifeId"], "bag": bag}
        segment = trace[cursor:index]
        if step in ("steel", "cast"):
            require(at(frame["tile"], [2975,3368,0], 2), "Conversion outside Falador furnace")
            require(bank == stock(expected["bank"]), "Furnace route changed bank expectations")
            evidence.update(furnace_proof(segment, step, before, bag, tick))
        else:
            require(at(frame["tile"], BANK, 4), "Handoff outside Falador East Bank")
            current = stock(frame["bank"])
            require(current == stock(expected["bank"]), f"Wrong {step} bank: {current}")
            if "supplyTarget" not in case:
                require(bank + before == current + bag, "Unexplained gain or loss during bank transfer")
            if step == "deposit":
                moved = before[output] - bag[output]
                require(moved > 0 and current[output] - bank[output] == moved, "Invalid output deposit")
                evidence["deposited"] = moved
            if step == "finish":
                require(current[output] >= fixture["target"], "Below target at finish")
                require(not any(e["name"] in ("bankWithdraw","bankDeposit","useItemOnLoc") for e in segment),
                        "Unexpected action at finish")
            bank = evidence["bank"] = current
        handoffs.append({"step": step, "tick": tick, "evidence": evidence})
        cursor, previous_tick, before = index+1, tick, bag
    require(not any(e["kind"] == "action" for e in trace[cursor:]), "Dispatched after stop boundary")
    if case["steps"] == ["completion"]:
        handoffs = [{"step": "completion", "tick": previous_tick, "evidence": {"route": handoffs}}]
    return handoffs


def exercise(game, case, initial):
    require(not case["scenarios"] or ("supplyTarget" in case and case["scenarios"] == ["I02"]),
            "Scenario requires a declared fault handler")
    entry(game, case, initial)
    if case["steps"] == ["finish"]:
        initial = inspect_bank(game, "open.log", stock(case["fixture"]["bank"]))
    require(start(game, case).wait() == 0, "Controller failed, see task.log")
    trace = events(game)
    handoffs = observed(case, initial, trace)
    live = game.state()
    require(live and live["inGame"] and live["tick"] >= handoffs[-1]["tick"], "Missing final live state")
    require(live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"],
            "Unexpected life transition")
    require(counts(live["inventory"]) == stock(case["fixture"]["expected"][-1]["bag"]),
            "Inventory changed before logout")
    require(counts(live["equipment"]) == counts(initial["equipment"]), "Unexpected equipment change")
    checks = {f"handoff-{i}": h["evidence"] for i,h in enumerate(handoffs, 1)}
    result = {"outcome": "pass", "checks": checks, "handoffs": handoffs}
    if "supplyTarget" in case:
        supplies.check_source(case, initial, trace, result)
    return result


def verify_reload(game, case, live, reloaded):
    proof = check_reload(game, case, live, reloaded)
    expected = case["fixture"]["expected"][-1]
    require(proof["bag"] == stock(expected["bag"]) and proof["bank"] == stock(expected["bank"]),
            "Saved bag or bank does not match expected checkpoint")
    if case["steps"] == ["completion"]:
        require(start(game, case, log="rerun.log").wait() == 0, "Completed-account rerun failed")
        trace = events(game, "rerun.log")
        require(not any(e["name"] in ("bankDeposit", "bankWithdraw", "useItemOnLoc") for e in trace),
                "Completed-account rerun attempted production or transfers")
        markers = [e for e in trace if e["name"] == "falador-handoff"]
        require([e["step"] for e in markers] == ["load","finish"] and
                all(stock(e["bank"]) == proof["bank"] and stock(e["bag"]) == proof["bag"] for e in markers),
                "Rerun did not reconfirm banked target without production")
        proof["rerunFinishTick"] = markers[-1]["tick"]
    return {"saved-checkpoint": proof}
