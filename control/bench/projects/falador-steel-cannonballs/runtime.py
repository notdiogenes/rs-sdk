"""Cross-step handoffs, including completed-account reloads."""

from suite import require
from support import BAR, BALLS, counts, events, start, stock
import action_pairs
import worker


def completion_credit(trace, case):
    fixture = case["fixture"]
    item = BAR if fixture["product"] == "steel" else BALLS
    goal = fixture["target"]
    final = stock(fixture["expected"][-1]["bank"])[item]
    credits = [e for e in trace if e["name"] == "mining-bank-target-confirmed"]
    require(len(credits) == 1 and credits[0]["kind"] == "milestone" and credits[0]["item"] == item
            and credits[0]["target"] == goal and credits[0]["banked"] == final >= goal,
            "Missing, repeated or incorrect bank-stock milestone")
    return {"banked": final, "item": item, "target": goal, "credits": 1}


def exercise(game, case, initial, api):
    if case['fixture'].get('worker'):
        return worker.exercise(game, case, initial, api)
    if case["steps"] != ["completion"]:
        return action_pairs.exercise(game, case, initial, api)
    api["entry"](game, case, initial)
    require(start(game, case).wait() == 0, "Controller failed before completion")
    trace = events(game)
    handoffs = api["observed"](case, initial, trace)
    credit = completion_credit(trace, case)
    live = game.state()
    require(live["inGame"] and not live["player"]["isDead"] and not live["bank"]["isOpen"]
            and live["player"]["lifeId"] == initial["player"]["lifeId"]
            and not live["inventory"] and counts(live["equipment"]) == counts(initial["equipment"]),
            "Completion did not preserve the expected kit")
    route = handoffs[0]["evidence"]["route"]
    expected_actions = [step for step in case["fixture"]["route"] if step in ("cast", "steel")]
    conversions = [e["name"][8:] for e in trace
                   if e["kind"] == "milestone" and e["name"] in ("falador-cast","falador-steel")]
    require(conversions == expected_actions, "Unexpected conversion count or order")
    require(sum(e["kind"] == "action" and e["name"] == "useItemOnLoc" for e in trace)
            == len(expected_actions), "Unexpected number of furnace attempts")
    require(route[-1]["step"] == "finish" and route[-2]["step"] == "deposit",
            "Completed without a verified final deposit")
    faults = {}
    if "S01" in case["scenarios"]:
        require(route[0]["evidence"]["bank"][credit["item"]] < credit["target"]
                and sum(h["step"] == "load" for h in route) == 2, "Expected a second production trip")
        faults["S01"] = {"route": [h["step"] for h in route], **credit}
    if "I01" in case["scenarios"]:
        bag = counts(initial["inventory"])
        require(len(initial["inventory"]) == 28 and all(h["evidence"]["bank"][item] == qty
                for h in route if "bank" in h["evidence"] for item, qty in bag.items()),
                "Carried clutter not preserved through both cycles")
        faults["I01"] = {"startingSlots": 28, "protectedStock": bag}
    return {"outcome": "pass", "handoffs": handoffs,
            "checks": {"handoff-1": handoffs[0]["evidence"], "completion-credit": credit}, "faults": faults}


def verify_reload(game, case, live, reloaded, api):
    if case['fixture'].get('worker'):
        return worker.verify_reload(game, case, live, reloaded, api)
    if case["steps"] != ["completion"]:
        return action_pairs.verify_reload(game, case, live, reloaded, api)
    proof = api["verify_reload"](game, case, live, reloaded)
    proof["rerun-credit"] = completion_credit(events(game, "rerun.log"), case)
    return proof
