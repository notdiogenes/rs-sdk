"""Targeted bank-to-furnace actions can recheck bank stock after a setback."""
from copy import deepcopy
import json

from action_faults import ACTIONS, HERE, validate_retry, validate_stale, verify_reload
from suite import require
from support import counts, events, start, stock


def observe(case, initial, trace, journal, api):
    config = case["fixture"]["actionFault"]
    require(case["steps"] in (["load", "steel"], ["load", "cast"]) and case["fixture"]["target"] > 0,
            "Expected a targeted bank-to-furnace pair")
    loads = [i for i, e in enumerate(trace) if e["name"] == "falador-handoff" and e["step"] == "load"]
    require(loads, "Missing initial bank load")
    # A bank recheck can follow a failed furnace dispatch. Validate the full sequence
    # with the common observer, including inventory and bank on *every* recheck.
    details = {"schedule": config, "observations": journal}
    if config["mode"] == "retry":
        # Only the primary pair milestones count as progress. Validate all extra
        # load observations below, and keep them in the receipt.
        attempts = [e for i, e in enumerate(trace) if i not in loads[1:]]
        committed = validate_retry(config, journal, attempts)
        verified = {id(e) for e in committed}
        trace = [e for i, e in enumerate(trace) if i in loads[1:] or id(e) in verified]
    else:
        require(config["mode"] == "stale", "Expected retry or stale schedule")
        validate_stale(journal, trace)
    loads = [i for i, e in enumerate(trace) if e["name"] == "falador-handoff" and e["step"] == "load"]
    require(len(loads) <= (3 if config["mode"] == "retry" else 2), "Unexpected extra load rechecks")
    for left, right in zip(loads, loads[1:]):
        segment = trace[left+1:right]
        require(any(e["name"] == "falador-reconcile" for e in segment), "Reload without reconciliation")
        require(not any(e["kind"] == "action" and e["name"] in ACTIONS.values() for e in segment),
                "Repeated transaction on an unchanged kit")
        require(trace[left]["tick"] < trace[right]["tick"] and
                trace[left]["state"]["equipment"] == trace[right]["state"]["equipment"],
                "Load recheck lost equipment or lacked a fresh tick")
    expanded = deepcopy(case)
    expected = expanded["fixture"]["expected"]
    expanded["fixture"].update(route=["load"] * len(loads) + case["steps"][1:],
                               expected=[expected[0]] * len(loads) + expected[1:])
    handoffs = api["observed"](expanded, initial, trace)
    details["loadRechecks"] = handoffs[1:-1]
    return [handoffs[0], handoffs[-1]], details


def exercise(game, case, initial, api):
    api["entry"](game, case, initial)
    fixture = case["fixture"]
    path = game.directory / "action.jsonl"
    env = {"RS_ACTION_FAULT": json.dumps(dict(fixture["actionFault"], journal=str(path)))}
    require(start(game, case, preload=[HERE / "action-faults.ts"], env=env).wait() == 0,
            "Controller failed during bank-to-furnace recovery")
    journal = [json.loads(line) for line in path.read_text().splitlines()]
    handoffs, details = observe(case, initial, events(game), journal, api)
    live = game.state()
    require(live["inGame"] and not live["player"]["isDead"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and
            counts(live["inventory"]) == stock(fixture["expected"][-1]["bag"]) and
            counts(live["equipment"]) == counts(initial["equipment"]), "Unexpected final state")
    checks = {f"handoff-{i+1}": handoff["evidence"] for i, handoff in enumerate(handoffs)}
    checks["action-recovery"] = details
    return dict(outcome="pass", checks=checks, handoffs=handoffs,
                faults={name: details for name in case["scenarios"]})
