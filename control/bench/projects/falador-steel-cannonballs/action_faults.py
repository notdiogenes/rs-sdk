"""Fault schedules for real Falador furnace and bank transactions."""
import json
from copy import deepcopy
from hashlib import sha256
from pathlib import Path

from suite import require
from support import BAR, BALLS, COAL, IRON, MOULD, check_reload, counts, events, start, stock

HERE = Path(__file__).resolve().parent
ACTIONS = {"steel": "useItemOnLoc", "cast": "useItemOnLoc", "load": "bankWithdraw", "deposit": "bankDeposit"}


def coverage(key):
    if key in ("finish", "end-to-end", "load--finish"):
        return {}
    return {"A01": "apply", "R02": "apply", "R01": "apply" if "--" not in key else {
        "inapplicable": "A stop and second controller would invalidate a single-invocation pair. "
                        "Use both qualified parent restart cases, and delay observations in flight here."}}


def cases(key, clean=None):
    if not coverage(key):
        return []
    if clean is None:
        spec = json.loads((HERE / "suite.json").read_text())
        clean = next(case["fixture"] for case in spec["cohorts"][key]["cases"] if case["id"] == "clean")
    steps = key.split("--")
    rows = []
    # Affect the second action when possible to exercise the transfer between stages.
    step = steps[-1] if steps[-1] in ACTIONS else steps[0]
    occurrence = steps.count(step)
    for mode, scenarios in (("retry", ["A01"]), ("stale", ["R02"]), ("interrupt", ["R01", "R02"])):
        if mode == "interrupt" and len(steps) > 1:
            continue
        fixture = deepcopy(clean)
        if mode == "interrupt" and step in ("steel", "cast"):
            # Leave exactly one complete recipe after the interrupted, already committed action.
            if step == "steel":
                fixture.update(inventory={IRON: 2, COAL: 4}, expected=[dict(bag={BAR: 2}, bank={})])
            else:
                fixture.update(inventory={BAR: 2, MOULD: 1}, expected=[dict(bag={BALLS: 8, MOULD: 1}, bank={})])
        fixture.update(group="action", actionFault=dict(mode=mode, step=step, occurrence=occurrence))
        rows.append(dict(id=f"action-{mode}-{step}", fixture=fixture, outcome="pass", scenarios=scenarios,
                         checks=["action-recovery", *(f"handoff-{i+1}" for i in range(len(steps)))],
                         reloadChecks=["saved-checkpoint"]))
    return rows


def validate_retry(config, journal, trace):
    first, second, recovered = journal[:3]
    require([f["event"] for f in journal[:3]] == ["no-effect", "rejection", "forward"],
            "Missing no-effect, rejection or eventual dispatch")
    require(first["tick"] < second["tick"] < recovered["tick"], "Retry without advancing ticks")
    for key in ("life", "bag", "bank", "xp", "type"):
        require(first[key] == second[key] == recovered[key], f"Unexpected {key} change on failed dispatch")
    require(recovered["age"] < 10000, "Retried while stale")
    attempts = [(i, event) for i, event in enumerate(trace) if event["kind"] == "action"
                and event["name"] == ACTIONS[config["step"]] and event["before"]["tick"] >= first["tick"]]
    require([e["outcome"] for _, e in attempts[:3]] == ["dispatched", "failed", "dispatched"],
            "Expected accepted, rejected and real dispatch records")
    require([e["before"]["tick"] for _, e in attempts[:3]] == [r["tick"] for r in journal[:3]],
            "Injected ticks disagree with SDK dispatch audit")
    require(not any(e["name"] == "falador-handoff" for e in trace[attempts[0][0]:attempts[2][0]]),
            "Advanced before genuine dispatch")
    synthetic = {i for i, _ in attempts[:2]}
    return [e for i, e in enumerate(trace) if i not in synthetic]


def validate_stale(journal, trace):
    require(not any(row["event"] == "stale-dispatch" for row in journal), "Dispatched from stale state")
    states = [r for r in journal if r["event"] != "forward"]
    require([r["event"] for r in states] == ["freeze", "stale", "fresh"] * 2,
            "Both before-dispatch and in-flight frame delays are required")
    for index, phase in ((0, "before"), (3, "during")):
        start, stale, fresh = states[index:index+3]
        require(start["phase"] == phase and stale["tick"] == start["tick"] < fresh["tick"]
                and stale["frames"] > 0 and stale["age"] > 10000 and fresh["age"] < 5000,
                "No genuine stale frame and advancing recovery")
    require(any(e["name"] == "falador-reconcile" and e["tick"] == states[0]["tick"] for e in trace),
            "Controller did not observe the stale pre-dispatch frame")
    first = next(r for r in journal if r["event"] == "forward")
    require(first["tick"] >= states[2]["tick"] and first["age"] < 5000, "Dispatched before receiving fresh data")


def restart(game, case, config, journal, trace, api):
    step = config["step"]
    require([r["event"] for r in journal] == ["forward", "committed"], "Missing interrupted effect")
    before, committed = journal
    require(committed["tick"] > before["tick"] and before["life"] == committed["life"],
            "Expected a later same-life effect")
    require(not any(e["name"] == "falador-handoff" for e in trace), "Interrupted after progress was recorded")
    bag, bank = stock(before["bag"]), stock(before["bank"] or {})
    delta = {"steel": {IRON: -1, COAL: -2, BAR: 1}, "cast": {BAR: -1, BALLS: 4},
             "load": {IRON: 1}, "deposit": {BAR: -1}}[step]
    bag.update(delta)
    if step in ("load", "deposit"):
        bank.subtract(delta)
    require(bag == stock(committed["bag"]), "Unexpected committed inventory")
    live = game.state()
    reloaded = game.reload()
    proof = check_reload(game, case, live, reloaded)
    require(proof["bag"] == bag and proof["bank"] == bank, "Committed effect did not persist")
    proof["saveHash"] = sha256((game.directory / "checkpoint.sav").read_bytes()).hexdigest()
    # Preserve the first checkpoint before the standard runner saves the final one.
    for filename in ("checkpoint.sav", "logout.log", "reload-lite.log"):
        (game.directory / filename).rename(game.directory / ("interrupted-" + filename))
    require(start(game, case, log="restart.log").wait() == 0, "Controller failed after restart")
    resumed = events(game, "restart.log")
    actions = [e for e in resumed if e["kind"] == "action" and e["name"] in ACTIONS.values()]
    if step == "deposit":
        markers = [e for e in resumed if e["name"] == "falador-handoff"]
        require(not actions and markers and markers[-1]["step"] == "finish" and
                stock(markers[-1]["bank"]) == bank, "Deposit repeated or failed to finish after saved commit")
        handoffs = [dict(step=step, tick=committed["tick"], evidence=dict(committed=committed, finish=markers[-1]["tick"]))]
    else:
        require(len(actions) == 1 and actions[0]["name"] == ACTIONS[step] and
                actions[0]["outcome"] == "dispatched", "Expected exactly one remaining transaction")
        followup = deepcopy(case)
        followup["fixture"]["bank"] = dict(+bank)
        handoffs = api["observed"](followup, reloaded, resumed)
    return handoffs, proof


def exercise(game, case, initial, api):
    api["entry"](game, case, initial)
    fixture = case["fixture"]
    config = fixture["actionFault"]
    path = game.directory / "action.jsonl"
    env = {"RS_ACTION_FAULT": json.dumps(dict(config, journal=str(path)))}
    worker = start(game, case, preload=[HERE / "action-faults.ts"], env=env)
    interrupted = config["mode"] == "interrupt"
    require(worker.wait() == (75 if interrupted else 0), "Unexpected controller exit, see task.log")
    journal = [json.loads(line) for line in path.read_text().splitlines()]
    trace = events(game)
    details = {"schedule": config, "observations": journal}
    if interrupted:
        handoffs, details["intermediate"] = restart(game, case, config, journal, trace, api)
    else:
        if config["mode"] == "retry":
            trace = validate_retry(config, journal, trace)
        else:
            validate_stale(journal, trace)
        handoffs = api["observed"](case, initial, trace)
    live = game.state()
    require(live["inGame"] and not live["player"]["isDead"] and
            counts(live["inventory"]) == stock(fixture["expected"][-1]["bag"]) and
            counts(live["equipment"]) == counts(initial["equipment"]), "Unexpected final state")
    checks = {f"handoff-{i+1}": handoff["evidence"] for i, handoff in enumerate(handoffs)}
    checks["action-recovery"] = details
    result = dict(outcome="pass", checks=checks, handoffs=handoffs,
                  faults={name: details for name in case["scenarios"]})
    if interrupted:
        result["plannedStops"] = {"1": journal[-1]}
    return result


def verify_reload(game, case, live, reloaded, api):
    proof = check_reload(game, case, live, reloaded)
    expected = case["fixture"]["expected"][-1]
    require(proof["bag"] == stock(expected["bag"]) and proof["bank"] == stock(expected["bank"]),
            "Recovery checkpoint inventory or bank changed on reload")
    return {"saved-checkpoint": proof}
