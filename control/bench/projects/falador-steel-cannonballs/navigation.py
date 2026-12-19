"""Exercise the normal walker after wrong-floor starts or one lost movement."""
from copy import deepcopy
import json
from pathlib import Path

import support
from suite import require

HERE = Path(__file__).resolve().parent
FILES = ["navigation.py", "navigation-engine.ts", "navigation-stairs.ts"]
ROUTES = {"load", "deposit", "load--steel", "load--cast", "steel--deposit",
          "cast--deposit", "deposit--load", "deposit--finish"}
ABOVE_SMITH = [2971, 3373, 1]
ABOVE_DWARVES = [3021, 3344, 1]
NORTH_OF_BANK = [3012, 3362, 0]


def coverage(key):
    if key in ROUTES:
        return {"N01": "apply", "N02": "apply"}
    if key in ("steel", "cast", "steel--steel", "cast--cast", "steel--cast"):
        return {test: {"inapplicable": "Start with the carried recipe at the furnace and stop at the conversion. "
                       "The normal route has no walking leg here. Travel is tested at the bank transitions."}
                for test in ("N01", "N02")}
    return {}


def cases(key, clean):
    if key not in ROUTES:
        return []
    steps = key.split("--")
    cases = []
    for scenario, fault in (("N01", "upstairs"), ("N02", "blocked-walk")):
        fixture = deepcopy(clean)
        fixture.update(group="navigation", navigation=fault)
        if scenario == "N01":
            if steps[0] in ("steel", "cast"):
                fixture["navigation"] = "climb-after-conversion"
            else:
                fixture["position"] = ABOVE_DWARVES if steps[0] == "load" else ABOVE_SMITH
        elif key == "load":
            # Approach is just outside the ordinary open-bank tolerance.
            fixture["position"] = NORTH_OF_BANK
        cases.append(dict(id="navigation-" + fixture["navigation"], fixture=fixture,
                          outcome="pass", scenarios=[scenario],
                          checks=["travel-proof", *(f"handoff-{i+1}" for i in range(len(steps)))],
                          reloadChecks=["saved-checkpoint"]))
    return cases


def seed_config(case):
    config = support.seed_config(case)
    if "position" in case["fixture"]:
        config["position"] = dict(zip(("x", "z", "level"), case["fixture"]["position"]))
    return config


def prepare_game(game, case):
    if case["scenarios"] == ["N02"]:
        return HERE / "navigation-engine.ts", {"RS_BENCH_ACTOR": game.account}


def records(game, log, marker):
    return [json.loads(line[len(marker):]) for line in (game.directory / log).read_text().splitlines()
            if line.startswith(marker)]


def verify_upstairs(game, case, initial, trace, handoffs):
    if case["fixture"]["navigation"] == "upstairs":
        point, tick = support.tile(initial), initial["tick"]
    else:
        rows = records(game, "task.log", "FALADOR_UPSTAIRS ")
        require(len(rows) == 1, "No observed staircase displacement")
        rise = rows[0]
        point, tick = rise["tile"], rise["tick"]
        require(handoffs[0]["tick"] < tick and rise["life"] == initial["player"]["lifeId"] and
                support.counts(rise["inventory"]) == handoffs[0]["evidence"]["bag"],
                "Climb must occur after the conversion with the actual output")
    require(point[2] == 1, "Expected the upper floor")
    stairs = [e for e in trace if e["kind"] == "action" and e["name"] == "interactLoc" and
              e["parameters"]["locId"] == 1723 and e["before"]["player"]["plane"] == 1 and
              e["outcome"] == "dispatched" and e["before"]["tick"] >= tick]
    require(stairs, "No dispatched descent via Falador stairs")
    descent = stairs[0]
    expected = [3019, 3343] if point == ABOVE_DWARVES else [2971, 3371]
    require([descent["parameters"][axis] for axis in ("x", "z")] == expected, "Unexpected stair route")
    return {"origin": point, "startTick": tick, "stairs": expected,
            "descentTick": descent["before"]["tick"]}


def verify_stall(game, trace):
    moves = records(game, "engine.log", "FALADOR_MOVE ")
    require(len(moves) >= 2 and moves[0]["result"] == "interrupted" and
            all(row["result"] == "open" for row in moves[1:]), "First movement fault was not released")
    first, retry = moves[:2]
    require(retry["tick"] > first["tick"] and first["tile"] == retry["tile"],
            "Expected stationary player until the next accepted movement")
    observations = [e for e in trace if e["name"] == "travel-movement-observation" and
                    e["reason"] == "no-new-tile"]
    require(observations, "Controller did not observe the stalled movement")
    positions = observations[0]["positions"]
    require(positions[-1]["tick"] > positions[0]["tick"] and
            all([row["x"], row["z"]] == first["tile"][:2] for row in positions),
            "No stationary interval at the interrupted tile")
    walks = [e for e in trace if e["name"] == "walkTo" and e["outcome"] == "dispatched"]
    require(len(walks) >= 2 and walks[0]["before"]["tick"] <= positions[0]["tick"] and
            any(e["before"]["tick"] >= positions[-1]["tick"] for e in walks[1:]),
            "Missing accepted walk, fresh observations or subsequent dispatch")
    return {"engineStimulus": first, "engineRelease": retry, "observations": positions}


def exercise(game, case, initial, api):
    # Use the shared activity entry checks with this fixture's legal position.
    config = seed_config(case)
    require(support.tile(initial) == [config["position"][k] for k in ("x", "z", "level")],
            "Unexpected navigation entry tile")
    require(initial["inGame"] and not initial["player"]["isDead"], "Missing living player")
    for name, level in config["skills"].items():
        require(next(skill for skill in initial["skills"] if skill["name"] == name)["level"] == level,
                "Unexpected navigation skill level")
    seed = support.saved(game.directory / "initial.sav")
    require(seed == tuple(support.counts(config[k]) for k in ("inventory", "equipment", "bank"))
            and seed[:2] == (support.counts(initial["inventory"]), support.counts(initial["equipment"])),
            "Navigation seed differs from starting save or login")
    mode = case["fixture"]["navigation"]
    preload = (HERE / "navigation-stairs.ts",) if mode == "climb-after-conversion" else ()
    require(support.start(game, case, preload=preload).wait() == 0, "Navigation run failed, see task.log")
    trace = support.events(game)
    handoffs = api["observed"](case, initial, trace)
    scenario = case["scenarios"][0]
    if scenario == "N01":
        evidence = verify_upstairs(game, case, initial, trace, handoffs)
    else:
        evidence = verify_stall(game, trace)
    outbound = scenario == "N02" and case["steps"] in (["load", "steel"], ["load", "cast"])
    target = [2975, 3368, 0] if outbound else support.BANK
    legs = [e for e in trace if e["name"] == "travel-route-outcome" and e["outcome"] == "complete"
            and [e["destination"][k] for k in ("x", "z", "level")] == target]
    require(legs, "Normal travel never reached the required destination")
    leg = legs[0]
    end = [leg["end"][k] for k in ("x", "z", "level")]
    arrival = next(h for h in handoffs if h["step"] == (case["steps"][-1] if outbound else
                   "deposit" if "deposit" in case["steps"] else "load"))
    trigger = evidence["descentTick"] if scenario == "N01" else evidence["observations"][-1]["tick"]
    require(trigger < leg["tick"] <= arrival["tick"] and support.at(end, target, 2 if outbound else 3),
            "No valid landing after the fault and before the expected handoff")
    evidence["arrival"] = leg
    live = game.state()
    require(live["inGame"] and not live["player"]["isDead"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and
            support.counts(live["inventory"]) == support.stock(case["fixture"]["expected"][-1]["bag"]) and
            support.counts(live["equipment"]) == seed[1], "Unexpected final navigation state")
    checks = {f"handoff-{i+1}": h["evidence"] for i, h in enumerate(handoffs)}
    checks["travel-proof"] = evidence
    return dict(outcome="pass", checks=checks, handoffs=handoffs, faults={scenario: evidence})


def verify_reload(game, case, live, reloaded, api):
    return api["verify_reload"](game, case, live, reloaded)
