"""Compile the quest's fixture inputs and verify clean controller handoffs."""

from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import random
from struct import unpack_from


PROJECT = Path(__file__).resolve().parent
MANIFEST = json.loads((PROJECT / "suite.json").read_text())
JOURNAL = "7368"
ARTHUR, COMPONENTS, GRAIL = 14, 15, 5
CRATE_DESTINATION = 16
AUDIT_PREFIX = "[rs-activity-audit] "
BOUNDARY_EXIT = 75
FINAL_STEPS = {"claim-reward", "rerun-complete", "completion"}
MISSING_ITEMS = {"repellent": 28, "bucket": 1925, "lit-candle": 32, "bat-bones": 530}
PREPARATION_ITEMS = (2309, 1925, 28, 590)
PREPARATION_FOOD = (329, 333, 361, 373, 379, 385, 1891, 1893, 1895, 2140, 2142)
PREPARATION_MACES = {1420, 1424, 1430}
CRATE_INTERIOR = (2778, 9839, 0)
CATHERBY_LANDING = (2802, 3441, 0)
KEEP_LANDING = (2778, 3401, 0)
KEEP_DESTINATION, CATHERBY_DESTINATION = 45518153, 45911409
LANDING_STIMULI = {
    "N01": ["wall-rejected"],
    "N02": ["wall-acknowledged-without-effect"],
    "T01": ["wall-hidden"],
    "D01": ["stale-choice"],
    "A01": ["choice-acknowledged-without-effect", "choice-rejected"],
    "R02": ["state-released", "state-released"],
}

JOURNAL_AFTER = {
    "start": 1, "gawain": 2, "lancelot": 3, "spare-mordred": 4,
    "bind-thrantax": 5, "free-merlin": 6, "claim-reward": 7, "completion": 7, "rerun-complete": 7,
}
COMPONENT_AFTER = {
    "request-candle": (2, 2), "trade-wax": (2, 0), "request-excalibur": (4, 4),
    "climb-jeweller": (4, 4), "give-bread": (16, 16), "read-altar": (1, 1),
    "bind-thrantax": (3, 0), "free-merlin": (31, 0),
}


def seed_config(case):
    fixture = case["fixture"]
    start = fixture["start"]
    config = deepcopy(MANIFEST["fixtureEntries"][start])
    overrides = deepcopy(fixture.get("save", {}))
    config["varps"].update(overrides.pop("varps", {}))
    config.update(overrides)
    values = case["values"]
    if values.get("approach") == "alternate":
        config["position"] = MANIFEST["fixtureAlternates"][start]
    if "missing" in values:
        config["inventory"] = [item for item in config["inventory"] if item["id"] != MISSING_ITEMS[values["missing"]]]
    if "pack" in values:
        fill_to = {"two-free": 26, "one-free": 27, "full": 28}[values["pack"]]
        filler_ids = random.Random(case["seed"]).choices([1965, 1947], k=fill_to - len(config["inventory"]))
        config["inventory"].extend({"id": item, "count": 1} for item in filler_ids)
    if len(config["inventory"]) + bool(config.get("coins")) > 28:
        raise ValueError("Fixture inventory exceeds 28 slots")
    return config


def item_counts(items):
    counts = Counter()
    for item in items:
        counts[item["id"]] += item["count"]
    return counts


def journal_status(stage):
    return "not-started" if stage == 0 else "complete" if stage == 7 else "in-progress"


def tile(state):
    player = state["player"]
    return player["worldX"], player["worldZ"], player["level"]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_entry(initial, config):
    position = config["position"]
    require(tile(initial) == (position["x"], position["z"], position["level"]), "Fixture loaded at the wrong tile")
    stage = config["varps"][str(ARTHUR)]
    require(initial["questJournal"].get(JOURNAL) == journal_status(stage), "Live quest journal differs from the fixture")
    expected = item_counts(config["inventory"])
    if config.get("coins"):
        expected[995] += config["coins"]
    require(item_counts(initial["inventory"]) == expected, "Live inventory differs from the fixture")
    require(item_counts(initial["equipment"]) == item_counts(config.get("equipment", [])),
            "Live equipment differs from the fixture")
    expected_hp = config["skills"].get("hitpoints", 10)
    require(initial["player"]["hp"] == expected_hp, "Live health differs from the fixture")


def audit_events(path):
    with path.open() as log:
        for line in log:
            if line.startswith(AUDIT_PREFIX):
                yield json.loads(line[len(AUDIT_PREFIX):])


def verify_preparation(state):
    inventory = item_counts(state["inventory"])
    supplies = {item: inventory[item] for item in PREPARATION_ITEMS}
    meals = {item: inventory[item] for item in PREPARATION_FOOD if inventory[item]}
    weapon = next((item["id"] for item in state["equipment"] if item["id"] in PREPARATION_MACES), None)
    require(all(supplies.values()), "A required preparation supply is missing")
    require(sum(meals.values()) >= 3, "Preparation requires at least three combat food items")
    require(weapon is not None, "Preparation requires a worn mace")
    return {"supplies": supplies, "food": meals, "equippedMace": weapon}


def verify_empty_bank(events):
    funded = []
    picked_up = {}
    purchases = {}
    for event in events:
        if event.get("name") == "merlins-crystal-handoff" and event.get("step") == "prepare":
            break
        if event.get("kind") != "milestone":
            continue
        if event["name"] == "quest-coins-earned":
            funded.append({"target": event["target"], "coins": event["carried"]})
        elif event["name"] == "quest-ground-item-picked":
            picked_up[event["id"]] = {"x": event["x"], "z": event["z"]}
        elif event["name"] == "merlins-crystal-supply-bought":
            purchases[event["id"]] = {key: event[key] for key in ("shop", "stock", "quantity", "coinsSpent")}
    require(funded and all(entry["coins"] >= entry["target"] > 0 for entry in funded),
            "Missing evidence for in-game funding")
    require({1925, 28} <= picked_up.keys(), "Missing the bucket or repellent pickup")
    for item, shop, quantity in ((1420, "^Flynn$", 1), (2309, "^Baker$", 1), (1891, "^Baker$", 3), (590, "^Arhein$", 1)):
        purchase = purchases.get(item)
        require(purchase and purchase["shop"] == shop and purchase["stock"] >= quantity and
                purchase["quantity"] == quantity and purchase["coinsSpent"] > 0,
                f"Missing the funded shop purchase of item {item}")
    return {"seededBankSlots": 0, "seededBackpackSlots": 0, "seededEquipmentSlots": 0, "seededCoins": 0,
            "funded": funded, "pickedUp": picked_up, "purchases": purchases}


def audit_tile(frame):
    player = frame["player"]
    return player["x"], player["z"], player["plane"]


def verify_keep_landing(events, initial, live, fault):
    handoffs = [e for e in events if e.get("name") == "merlins-crystal-handoff" and e.get("step") == "land-keep"]
    require(len(handoffs) == 1, "Expected exactly one Keep landing handoff")
    require(audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) == KEEP_LANDING,
            "The controller and game state must both show the exact Keep landing")
    require(not live["dialog"]["isOpen"] and live["modalInterface"] == -1, "The crate dialogue is still open")
    require(live["questPoints"] == initial["questPoints"], "The crate scene changed quest points")
    for field in ("inventory", "equipment"):
        require(item_counts(live[field]) == item_counts(initial[field]), f"The crate scene changed {field}")

    operations = [e["parameters"] for e in events
                  if e.get("name") == "interactLoc" and e.get("outcome") == "dispatched"]
    walls = [op for op in operations if op.get("locId") == 65 and op.get("optionIndex") == 1]
    boards = [op for op in operations if op.get("locId") == 63 and op.get("optionIndex") == 2]
    require(len(walls) == int(tile(initial) != KEEP_LANDING), "Unexpected number of crate-wall dispatches")
    require(len(boards) == int(fault == "R01"), "Unexpected number of outbound boarding dispatches")

    if fault == "R01":
        returned = [audit_tile(e["state"]) for e in events if e["name"] == "merlins-crystal-returned-to-catherby"]
        reboarded = [audit_tile(e["state"]) for e in events if e["name"] == "merlins-crystal-reboarded-outbound"]
        require(returned == [CATHERBY_LANDING] and reboarded == [CRATE_INTERIOR],
                "The interrupted trip did not return to Catherby and reboard once")
        return {"seededDestination": CATHERBY_DESTINATION, "returned": returned[0], "reboarded": reboarded[0],
                "landing": KEEP_LANDING}
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The checkpoint process continued after observing the Keep landing")
        return {"cutAtTick": handoffs[0]["tick"], "firstLanding": KEEP_LANDING}
    if fault:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-landing-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == LANDING_STIMULI[fault], f"Missing or unexpected {fault} evidence")
        if fault == "D01":
            require(stimuli[0]["reason"] == "stale_dialog" and not stimuli[0]["success"],
                    "The sent stale dialogue guard was not rejected")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["before-wall", "after-final-continue"],
                    "World state was not held at both crate cuts")
            require(all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli),
                    "The reload did not recover from held world-state frames")
            require([audit_tile(e["state"]) for e in stimuli] == [CRATE_INTERIOR, KEEP_LANDING],
                    "Unexpected tiles when world-state frames were released")
        choices = [e for e in events if e.get("name") == "clickDialogOption" and e.get("outcome") == "dispatched"
                   and e.get("option") == "Yes."]
        require(len(choices) == 1, "The crate exit dispatched more than one valid Yes choice")
        return {"stimuli": stimuli, "validExitChoices": len(choices), "landing": KEEP_LANDING}


def exercise(game, case, initial):
    config = seed_config(case)
    verify_entry(initial, config)
    fault = case["fixture"].get("fault")
    empty_bank = fault and fault["id"] == "I02" and fault["at"] == "prepare" and case["steps"][0] == "prepare"
    landing = case["steps"] == ["land-keep"]
    landing_fault = fault["id"] if landing and fault and fault["at"] == "land-keep" else None
    if fault and not empty_bank and not landing_fault:
        raise RuntimeError(f"Fixture {case['id']} requires the planned {fault['id']} runtime stimulus")
    if empty_bank:
        require(not any(config.get(key) for key in ("bank", "inventory", "equipment", "coins")),
                "The empty-bank case requires an empty bank, backpack, equipment and coin purse")
    if landing:
        destination = saved_vars(game.directory / "initial.sav").get(CRATE_DESTINATION)
        require(destination == (CATHERBY_DESTINATION if landing_fault == "R01" else KEEP_DESTINATION),
                "Unexpected crate destination in the initial save")

    last = case["steps"][-1]
    terminal = last in FINAL_STEPS
    env = {} if terminal else {"RS_MERLINS_BENCH_BOUNDARY": last}
    route = case["fixture"].get("route")
    if route:
        env["RS_MERLINS_BENCH_ROUTE"] = route
    preload = [PROJECT / "boundary.ts"]
    if landing_fault in LANDING_STIMULI:
        preload.append(PROJECT / "landing-faults.ts")
        env["RS_MERLINS_LANDING_FAULT"] = landing_fault
    controller = game.start_script(MANIFEST["script"], preload=preload, env=env)
    code = controller.wait(timeout=1800)
    require(code == (0 if terminal else BOUNDARY_EXIT), f"Unexpected controller exit {code}")

    expected_stage = config["varps"][str(ARTHUR)]
    recorded = []
    audit = list(audit_events(game.directory / "task.log"))
    events = (event for event in audit
              if event.get("kind") == "check" and event.get("name") == "merlins-crystal-handoff")
    for step in case["steps"]:
        mark = "claim-reward" if step == "completion" else step
        event = next((event for event in events if event.get("step") == mark), None)
        require(event is not None, f"Missing observed audit handoff for {mark}")
        expected_stage = JOURNAL_AFTER.get(step, expected_stage)
        require(event.get("journalStage") == expected_stage, f"Unexpected journal at {mark}")
        evidence = event.get("evidence")
        require(type(event.get("tick")) is int and isinstance(evidence, dict) and evidence,
                f"Missing game observation for {mark}")
        if step == "prepare":
            evidence = {**evidence, "verifiedLoadout": verify_preparation(evidence["state"])}
        recorded.append({"step": step, "tick": event["tick"], "evidence": evidence})

    live = game.state()
    require(live["questJournal"].get(JOURNAL) == journal_status(expected_stage), "Unexpected final live journal")
    if last == "prepare":
        verify_preparation(live)
    if terminal:
        gain = 0 if last == "rerun-complete" else 6
        require(live["questPoints"] - initial["questPoints"] == gain, "Unexpected quest-point delta")
        require(live["modalInterface"] == -1 and not live["dialog"]["isOpen"], "Reward or dialogue remains open")
        if last == "rerun-complete":
            require(item_counts(live["inventory"]) == item_counts(initial["inventory"]), "Completed rerun changed inventory")

    result = {"outcome": "pass", "checks": {f"handoff-{i}": h for i, h in enumerate(recorded, 1)},
              "handoffs": recorded}
    if empty_bank:
        result["faults"] = {"I02": verify_empty_bank(audit)}
    if landing:
        proof = verify_keep_landing(audit, initial, live, landing_fault)
        if landing_fault:
            result["faults"] = {landing_fault: proof}
    if not terminal:
        result["plannedStops"] = {"1": {"step": last, "exit": code, "tick": recorded[-1]["tick"]}}
    return result


def saved_vars(path):
    """Read player variables from a v6 fixture or v10 engine checkpoint."""
    data = path.read_bytes()
    magic, version = unpack_from(">HH", data)
    require(magic == 0x2004 and version in (6, 10), "Unexpected engine save format")
    # Position, appearance, energy and playtime, then 21 XP/level pairs.
    count_offset = 4 + 5 + 13 + 2 + 4 + 21 * 5
    (count,) = unpack_from(">H", data, count_offset)
    offset = count_offset + 2
    if version == 6:
        return dict(enumerate(unpack_from(f">{count}I", data, offset)))
    variables = {}
    for _ in range(count):
        (varp,) = unpack_from(">H", data, offset)
        offset += 2
        value = 0
        for _ in range(5):
            byte = data[offset]
            offset += 1
            value = (value << 7) | (byte & 0x7F)
            if byte < 128:
                break
        else:
            raise ValueError(f"Invalid saved value for varp {varp}")
        variables[varp] = value
    return variables


def verify_reload(game, case, live, reloaded):
    config = seed_config(case)
    variables = saved_vars(game.directory / "checkpoint.sav")
    stage = config["varps"][str(ARTHUR)]
    for step in case["steps"]:
        stage = JOURNAL_AFTER.get(step, stage)
    require(variables.get(ARTHUR, 0) == stage, "Saved journal stage differs from the required handoff")
    bits = variables.get(COMPONENTS, 0)
    last = case["steps"][-1]
    if last in COMPONENT_AFTER:
        mask, value = COMPONENT_AFTER[last]
        require(bits & mask == value, "Saved quest component bits differ from the required handoff")
    require(variables.get(GRAIL, 0) == 0, "Holy Grail advanced during Merlin's Crystal")
    require(reloaded["questJournal"].get(JOURNAL) == journal_status(stage), "Relogged journal differs from the save")
    require(live["questPoints"] == reloaded["questPoints"], "Quest points changed across reload")
    require(item_counts(live["inventory"]) == item_counts(reloaded["inventory"]), "Inventory changed across reload")
    require(item_counts(live["equipment"]) == item_counts(reloaded["equipment"]), "Equipment changed across reload")
    checkpoint = {"journalStage": stage, "componentBits": bits, "questPoints": reloaded["questPoints"],
                  "liveTile": tile(live), "reloadedTile": tile(reloaded)}
    if last == "land-keep":
        require(tile(live) == tile(reloaded) == KEEP_LANDING, "The Keep landing was not preserved across reload")
        require(variables.get(CRATE_DESTINATION) == KEEP_DESTINATION, "The saved crate destination is not the Keep")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "The crate scene changed other component flags")
        checkpoint["crateDestination"] = KEEP_DESTINATION
    return {"saved-checkpoint": checkpoint}
