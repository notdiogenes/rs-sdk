"""H01 / H02 switch from a real, cancelled Fletching plan on the same Lite client."""

from copy import deepcopy
from time import sleep

from suite import require
from support import BAR, COAL, HERE, IRON, MOULD, counts, events, start, stock

files = ["transition.py", "transition-prior.ts"]
dependencies = ["control/tasks/quests/artisan-training.ts", "sdk/execution-context.ts",
                "control/dashboard-plan-runner.ts", "control/dashboard-plan.ts"]
KNIFE, LOGS = 946, 1511


def coverage(key):
    if key in ("load", "load--steel", "load--cast", "load--finish", "deposit--load"):
        return {"H01": "apply", "H02": "apply"}
    return {}


def cases(key, clean):
    if not coverage(key):
        return []
    # Same mixed full pack in every control/switch case. Retain one ore or
    # mould, withdraw the remaining ingredients and bank the former task's kit.
    carry = {MOULD: 1} if key == "load--cast" else {IRON: 1}
    if key == "deposit--load":
        carry[BAR] = 1
    clutter = {KNIFE: 1, LOGS: 27 - len(carry)}
    fixture = deepcopy(clean)
    fixture.update(group="transition", start="bank", inventory={**carry, **clutter},
                   skills={"Fletching": 1})
    if key == "load--finish":
        # A satisfied stock target returns even unused ore before confirming.
        fixture["bank"] = {BAR: 1}
        for frame in fixture["expected"]:
            frame["bank"] = {BAR: 1, **carry, **clutter}
    else:
        fixture["bank"] = {BAR: 1} if key == "load--cast" else {COAL: 2}
        for frame in fixture["expected"]:
            frame["bank"] = {**stock(frame["bank"]), **clutter}
        if key == "deposit--load":
            fixture["expected"][0] = {"bag": {IRON: 1}, "bank": {COAL: 2, BAR: 1, **clutter}}

    return [dict(id=f"transition-{mode.lower()}", fixture=dict(fixture, prior=mode),
                 outcome="pass", scenarios=[] if mode == "fresh" else [mode],
                 checks=["production-pack", *[f"handoff-{i+1}" for i in range(len(key.split("--")))]],
                 reloadChecks=["saved-checkpoint"])
            for mode in ("fresh", "H01", "H02")]


def prior_task(game, mode, initial):
    prefix = game.directory / "previous"
    prior = game.start_script(HERE / "transition-prior.ts", log="prior.log", env={
        "RS_BENCH_TRANSITION": str(prefix), "RS_BENCH_PRIOR": mode,
    })
    while True:
        if '"name":"prior-stopped"' in (game.directory / "prior.log").read_text():
            break
        require(prior.poll() is None and game.lite.poll() is None,
                "Fletching stopped before the inherited-choice stimulus")
        sleep(.05)
    if mode == "H01":
        require(prior.wait() == 0, "Previous task did not drain before recipient launch")
    held = game.state()
    require(held and held["dialog"]["isOpen"] and len(held["inventory"]) == 28
            and counts(held["inventory"]) == counts(initial["inventory"])
            and held["player"]["lifeId"] == initial["player"]["lifeId"],
            "Prior task did not leave the mixed pack and dialog intact")
    return prior, prefix


def deliver(game, prior, prefix, recipient):
    # Wait on the new controller's bank opening, not a wall-clock guess.
    while True:
        state = game.state()
        if state and state["bank"]["isOpen"]:
            break
        require(prior.poll() is None and recipient.poll() is None and game.lite.poll() is None,
                "A controller exited before its replacement opened the bank")
        sleep(.05)
    signal = prefix.with_suffix(".pending")
    signal.write_text(str(state["tick"]))
    signal.replace(prefix.with_suffix(".release"))
    require(prior.wait() == 0, "Previous task did not settle after its held result was released")


def transition_proof(game, mode, trace, handoffs):
    previous = events(game, "prior.log")
    markers = [e for e in previous if e["name"].startswith("prior-")]
    require([e["name"] for e in markers] ==
            ["prior-held", "prior-stopped"] + (["prior-delivered"] if mode == "H02" else []),
            "Incomplete prior dispatch and cancellation evidence")
    prior_actions = [e["name"] for e in previous if e["kind"] == "action" and e["outcome"] == "dispatched"]
    require(prior_actions == ["useItemOnItem"], "Previous controller performed an extra mutation")
    held, stopped = markers[:2]
    require(held["pack"] == 28 and held["scenario"] == mode and stopped["plan"] == "paused"
            and any("arrow shafts" in option.lower() for option in held["options"]),
            "Fletching menu and plan stop were not observed")
    first = next(e for e in trace if e["kind"] == "action" and e["outcome"] == "dispatched")
    require(first["name"] == "closeModal" and first["before"]["dialog"]
            and held["tick"] <= stopped["tick"] <= first["before"]["tick"],
            "The new task did not close the inherited choice after cancellation")
    if mode == "H02":
        late = markers[2]
        require(late["aborted"] and not late["connected"] and late["success"] and
                first["before"]["tick"] <= late["releaseTick"] <= handoffs[0]["tick"],
                "The late result was not delivered during replacement ownership")
    return {"prior": markers, "priorDispatched": prior_actions, "exit": 0,
            "replacementFirstAction": first["name"], "replacementTick": first["before"]["tick"]}


def exercise(game, case, initial, api):
    api["entry"](game, case, initial)
    require(len(initial["inventory"]) == 28 and not initial["dialog"]["isOpen"], "Wrong production entry")
    mode = case["fixture"]["prior"]
    if mode != "fresh":
        prior, prefix = prior_task(game, mode, initial)
    recipient = start(game, case)
    if mode == "H02":
        deliver(game, prior, prefix, recipient)
    require(recipient.wait() == 0, "Recipient controller failed")
    trace = events(game)
    require(not any(e["name"] in ("useItemOnItem", "clickDialogOption") and
                    (e["name"] == "useItemOnItem" or "arrow shafts" in e.get("option", "").lower())
                    for e in trace), "Recipient attempted the prior recipe")
    handoffs = api["observed"](case, initial, trace)
    live = game.state()
    require(live and live["inGame"] and not live["player"]["isDead"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and
            live["tick"] >= handoffs[-1]["tick"] and
            counts(live["inventory"]) == stock(case["fixture"]["expected"][-1]["bag"]) and
            counts(live["equipment"]) == counts(initial["equipment"]), "Unexpected state after switch")
    checks = {f"handoff-{i+1}": handoff["evidence"] for i, handoff in enumerate(handoffs)}
    checks["production-pack"] = {"slots": len(initial["inventory"]), "bag": counts(initial["inventory"])}
    faults = {} if mode == "fresh" else {mode: transition_proof(game, mode, trace, handoffs)}
    return {"outcome": "pass", "checks": checks, "faults": faults, "handoffs": handoffs}


def verify_reload(game, case, live, reloaded, api):
    return api["verify_reload"](game, case, live, reloaded)
