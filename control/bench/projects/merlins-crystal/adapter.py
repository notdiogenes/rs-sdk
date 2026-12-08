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
AUDIT_PREFIX = "[rs-activity-audit] "
BOUNDARY_EXIT = 75
FINAL_STEPS = {"claim-reward", "rerun-complete", "completion"}
MISSING_ITEMS = {"repellent": 28, "bucket": 1925, "lit-candle": 32, "bat-bones": 530}
PREPARATION_ITEMS = (2309, 1925, 28, 590)
PREPARATION_FOOD = (329, 333, 361, 373, 379, 385, 1891, 1893, 1895, 2140, 2142)
PREPARATION_MACES = {1420, 1424, 1430}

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


def exercise(game, case, initial):
    config = seed_config(case)
    verify_entry(initial, config)
    fault = case["fixture"].get("fault")
    empty_bank = fault and fault["id"] == "I02" and fault["at"] == "prepare" and case["steps"][0] == "prepare"
    if fault and not empty_bank:
        raise RuntimeError(f"Fixture {case['id']} requires the planned {fault['id']} runtime stimulus")
    if empty_bank:
        require(not any(config.get(key) for key in ("bank", "inventory", "equipment", "coins")),
                "The empty-bank case requires an empty bank, backpack, equipment and coin purse")

    last = case["steps"][-1]
    terminal = last in FINAL_STEPS
    env = {} if terminal else {"RS_MERLINS_BENCH_BOUNDARY": last}
    route = case["fixture"].get("route")
    if route:
        env["RS_MERLINS_BENCH_ROUTE"] = route
    controller = game.start_script(MANIFEST["script"], preload=[PROJECT / "boundary.ts"], env=env)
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
    if not terminal:
        result["plannedStops"] = {"1": {"step": last, "exit": code, "tick": recorded[-1]["tick"]}}
    return result


def saved_vars(path):
    """Read permanent player variables from the engine's v10 checkpoint save."""
    data = path.read_bytes()
    require(unpack_from(">HH", data) == (0x2004, 10), "Unexpected engine save format")
    # Position, appearance, energy and playtime, then 21 XP/level pairs.
    count_offset = 4 + 5 + 13 + 2 + 4 + 21 * 5
    (count,) = unpack_from(">H", data, count_offset)
    offset = count_offset + 2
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
    return {"saved-checkpoint": {"journalStage": stage, "componentBits": bits, "questPoints": reloaded["questPoints"],
                                 "liveTile": tile(live), "reloadedTile": tile(reloaded)}}
