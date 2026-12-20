"""Capacity and repeat-cycle checks on exact carried, worn and banked counts."""

from copy import deepcopy
from suite import require
from support import (BAR, BALLS, COAL, IRON, MOULD, COINS, check_reload, counts,
                     events, seed_config, start, stock, tile)


def exercise(game, case, initial, api):
    api["entry"](game, case, initial)
    fixture = case["fixture"]
    free = 28 - len(initial["inventory"])
    require(free == fixture["free"], "Unexpected starting free slots")
    require(start(game, case).wait() == 0, "Stock check failed, see task.log")
    trace = events(game)
    handoffs = api["observed"](case, initial, trace)
    live = game.state()
    final = fixture["expected"][-1]
    require(live["inGame"] and not live["player"]["isDead"] and
            counts(live["inventory"]) == stock(final["bag"]) and
            counts(live["equipment"]) == counts(initial["equipment"]) and
            tile(live) == handoffs[-1]["evidence"]["tile"], "Wrong final kit or position")
    frames = [e for e in trace if e["name"] == "falador-handoff"]
    initial_xp = next(s["experience"] for s in initial["skills"] if s["name"] == "Smithing")
    xp = next(s["experience"] for s in live["skills"] if s["name"] == "Smithing")
    if any(e["step"] in ("steel","cast") for e in frames):
        require(xp > initial_xp, "No observed Smithing gain")
    else:
        require(xp == initial_xp, "Unexpected production during transfer")
    evidence = {"freeSlots": free, "start": counts(initial["inventory"]),
                "initialBank": stock(fixture["bank"]), "final": counts(live["inventory"]),
                "endSlots": 28-len(live["inventory"]), "xpBefore": initial_xp, "xpAfter": xp,
                "ticks": [e["tick"] for e in frames]}
    checks = {f"handoff-{i}": h["evidence"] for i,h in enumerate(handoffs,1)}
    checks["slot-and-stock"] = evidence
    return {"outcome":"pass", "handoffs": handoffs, "checks": checks,
            "faults": {name: evidence for name in case["scenarios"]}}


def verify_reload(game, case, live, reloaded, api):
    proof = check_reload(game, case, live, reloaded)
    final = case["fixture"]["expected"][-1]
    require(proof["bag"] == stock(final["bag"]) and proof["bank"] == stock(final["bank"]),
            "Saved counts fail the boundary check")
    before, after = (next(s["experience"] for s in state["skills"] if s["name"] == "Smithing")
                     for state in (live, reloaded))
    require(before == after, "Smithing gain not preserved")
    return {"saved-checkpoint": dict(proof, smithingXp=after)}
