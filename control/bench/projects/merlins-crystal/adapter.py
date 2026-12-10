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
GRAIL_JOURNAL = "7364"
ARTHUR, COMPONENTS, GRAIL = 14, 15, 5
CRATE_DESTINATION = 16
RERUN_SAVED_VARS = (ARTHUR, COMPONENTS, CRATE_DESTINATION, GRAIL, 160)
AUDIT_PREFIX = "[rs-activity-audit] "
BOUNDARY_EXIT = 75
FINAL_STEPS = {"claim-reward", "rerun-complete", "completion"}
MISSING_ITEMS = {"repellent": 28, "bucket": 1925, "lit-candle": 32, "bat-bones": 530}
PREPARATION_ITEMS = (2309, 1925, 28, 590)
PREPARATION_FOOD = (329, 333, 361, 373, 379, 385, 1891, 1893, 1895, 2140, 2142)
PREPARATION_MACES = {1420, 1424, 1430}
PREPARATION_PRODUCTION_ITEMS = [946, 1511, 2309, 590, 28, 1925, 379] + [1947] * 10 + [1965] * 11
PREPARATION_FLETCHING_STOCK = {946, 1511, 1947, 1965}
PREPARATION_BANK_STIMULI = {
    "T01": ["booth-unavailable", "booth-restored", "bucket-forwarded"],
    "A01": ["bucket-acknowledged-without-effect", "bucket-rejected", "bucket-forwarded"],
    "R01": ["bucket-received-before-acknowledgment"],
    "R02": ["state-released", "bucket-forwarded", "state-released"],
}
CRATE_INTERIOR = (2778, 9839, 0)
CATHERBY_LANDING = (2802, 3441, 0)
BAT_TYPE, BAT_BONES = 78, 530
WAX_HIVE = (68, 2759, 3444)
WAX_APPROACHES = ((2757, 3444, 0), (2757, 3445, 0))
REPELLED_HIVE = 9
WAX_STIMULI = {
    "N01": ["walk-rejected"],
    "N02": ["walk-acknowledged-without-effect"],
    "T01": ["hive-hidden", "hive-restored"],
    "D01": ["stale-gathering-page"],
    "A01": ["take-acknowledged-without-effect", "take-rejected"],
    "R01": ["wax-committed-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
    "C01": ["untreated-hive-stung"],
}
BAT_APPROACHES = ((2752, 3410, 0), (2753, 3411, 0))
BAT_STIMULI = {
    "N01": ["walk-rejected"],
    "N02": ["walk-acknowledged-without-effect"],
    "T01": ["bats-hidden", "bats-restored"],
    "A01": ["pickup-acknowledged-without-effect", "pickup-rejected"],
    "R01": ["bones-received-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
OUTBOUND_CRATE = (2801, 3442, 0)
OUTBOUND_APPROACHES = (CATHERBY_LANDING, (2801, 3441, 0))
KEEP_LANDING = (2778, 3401, 0)
KEEP_DESTINATION, CATHERBY_DESTINATION = 45518153, 45911409
MORDRED_ROOM = (2769, 3403, 2)
KEEP_STAIR_TILES = ((2769, 3404), (2769, 3398))
KEEP_STAIR_LANDINGS = ((2769, 3407, 1), (2769, 3401, 2))
KEEP_DESCENT = {
    2: ((2769, 3399), (2769, 3401, 2), (2769, 3397, 1)),
    1: ((2769, 3405), (2769, 3407, 1), (2769, 3403, 0)),
}
KEEP_DOOR = {71: ((2764, 3402, 0), (2763, 3402, 0)), 72: ((2764, 3401, 0), (2763, 3401, 0))}
KEEP_EXIT_TILES = {outside for _, outside in KEEP_DOOR.values()}
RETURN_CRATE = (2779, 3401, 0)
RETURN_APPROACHES = (KEEP_LANDING, (2779, 3400, 0))
COMBAT_LOGOUT_TICKS = 16
LANDING_STIMULI = {
    "N01": ["wall-rejected"],
    "N02": ["wall-acknowledged-without-effect"],
    "T01": ["wall-hidden"],
    "D01": ["stale-choice"],
    "A01": ["choice-acknowledged-without-effect", "choice-rejected"],
    "R02": ["state-released", "state-released"],
}
MORDRED_STIMULI = {
    "N01": ["climb-rejected"],
    "N02": ["climb-acknowledged-without-effect"],
    "T01": ["stairs-hidden"],
    "A01": ["climb-acknowledged-without-effect", "climb-rejected"],
    "R01": ["landing-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
FIGHT_STIMULI = {
    "N01": ["attack-rejected"],
    "N02": ["attack-acknowledged-without-effect"],
    "T01": ["target-hidden", "target-visible"],
    "D01": ["state-released"],
    "decline": ["spared-without-instructions"],
    "A01": ["attack-acknowledged-without-effect", "attack-rejected"],
    "R01": ["journal-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
EXIT_STIMULI = {
    "N01": ["door-rejected"],
    "N02": ["door-acknowledged-without-effect"],
    "T01": ["door-hidden"],
    "A01": ["door-acknowledged-without-effect", "door-rejected"],
    "R01": ["landing-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
BOARDING_STIMULI = {
    "N01": ["hide-in-rejected"],
    "N02": ["hide-in-acknowledged-without-effect"],
    "T01": ["crate-unavailable", "crate-restored"],
    "D01": ["stale-boarding-choice"],
    "A01": ["yes-acknowledged-without-effect", "yes-rejected"],
    "R01": ["interior-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
CATHERBY_STIMULI = {
    "R01": ["landing-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
CANDLE_MAKER, WAX_REQUEST_MASK = 562, 2
WAX_BUCKET, UNLIT_BLACK_CANDLE = 30, 38
LIT_BLACK_CANDLE, TINDERBOX = 32, 590
ARHEIN = 563
LIGHT_STIMULI = {
    "A01": ["use-acknowledged-without-effect", "use-rejected"],
    "R01": ["candle-lit-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
TRADE_STIMULI = {
    "T01": ["maker-unavailable", "maker-restored"],
    "D01": ["stale-trade-answer"],
    "A01": ["exchange-acknowledged-without-effect", "exchange-rejected"],
    "R01": ["exchange-committed-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
CANDLE_CHOICE = "Have you got any black candles?"
CANDLE_REMINDER = "Have you got any wax yet?"
CANDLE_STIMULI = {
    "T01": ["candle-maker-unavailable"],
    "D01": ["stale-candle-choice"],
    "A01": ["request-acknowledged-without-effect", "request-rejected"],
    "R01": ["request-dialogue-closed-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
LADY_OF_THE_LAKE, LAKE_TILE = 250, (2924, 3405, 0)
EXCALIBUR_STARTED, EXCALIBUR_PROGRESS_MASK = 4, 28
BEGGAR_DECLINED, EXCALIBUR_REWARDED = 8, 16
BEGGAR, BREAD, EXCALIBUR = 252, 2309, 35
BREAD_DOOR = (59, 3016, 3246)
BREAD_DOOR_INSIDE = (3015, 3246, 0)
BREAD_DOOR_OUTSIDE = (3016, 3246, 0)
BREAD_APPROACHES = ((3017, 3246, 0), (3017, 3247, 0))
BREAD_STIMULI = {
    "N01": ["descent-rejected"],
    "N02": ["walk-acknowledged-without-effect"],
    "T01": ["jeweller-door-hidden", "jeweller-door-restored"],
    "D01": ["stale-bread-offer"],
    "A01": ["offer-acknowledged-without-effect", "offer-rejected"],
    "R01": ["reward-committed-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
ALTAR = (61, 3239, 3608)
ALTAR_APPROACHES = ((3239, 3607, 0), (3240, 3607, 0))
ALTAR_WORDS = "snarthon candtrick termanto"
ALTAR_JOURNAL = "magic words from the Chaos Altar memorised"
ALTAR_MASK = 1
ALTAR_STIMULI = {
    "N01": ["walk-rejected"],
    "N02": ["walk-acknowledged-without-effect"],
    "T01": ["altar-hidden", "altar-restored"],
    "D01": ["stale-inscription-continue"],
    "A01": ["check-acknowledged-without-effect", "check-rejected"],
    "R01": ["inscription-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
EXCALIBUR_OWNED = "excalibur-already-owned"
EXCALIBUR_CHOICE = "I seek the sword Excalibur."
EXCALIBUR_STIMULI = {
    "N01": ["walk-rejected"],
    "N02": ["walk-acknowledged-without-effect"],
    "T01": ["lady-unavailable"],
    "D01": ["stale-excalibur-choice"],
    "A01": ["request-acknowledged-without-effect", "request-rejected"],
    "R01": ["test-closed-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
JEWELLER_LADDER = (3013, 3244)
JEWELLER_UPSTAIRS = (3013, 3245, 1)
JEWELLER_GROUND = (3013, 3245, 0)
JEWELLER_PRIMARY_APPROACH = (3014, 3244, 0)
JEWELLER_SECONDARY_APPROACH = JEWELLER_GROUND
JEWELLER_STIMULI = {
    "N01": ["climb-rejected"],
    "N02": ["climb-acknowledged-without-effect"],
    "T01": ["ladder-hidden"],
    "D01": ["stale-upstairs-continue"],
    "A01": ["continue-acknowledged-without-effect", "continue-rejected"],
    "R01": ["upstairs-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
RITUAL_SYMBOL = (2780, 3515, 0)
RITUAL_ALTERNATE = (2779, 3515, 0)
RITUAL_LANDING = (2778, 3515, 0)
CAMELOT_TELEPORT_COMPONENT = 1174
RITUAL_WORDS = "Snarthon Candtrick Termanto"
RITUAL_WRONG = "Snarthtrick Candanto Termon"
RITUAL_OTHER = "Snarthanto Candon Termtrick"
RITUAL_ORDERS = {
    "first": [RITUAL_WORDS, RITUAL_WRONG, RITUAL_OTHER],
    "second": [RITUAL_WRONG, RITUAL_WORDS, RITUAL_OTHER],
    "third": [RITUAL_OTHER, RITUAL_WRONG, RITUAL_WORDS],
}
RITUAL_STIMULI = {
    "N01": ["bones-drop-rejected"],
    "N02": ["bones-acknowledged-without-effect"],
    "T01": ["spirit-hidden"],
    "D01": ["state-released", "stale-words-choice"],
    "A01": ["words-acknowledged-without-effect", "words-rejected"],
    "R01": ["binding-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
    "C01": ["incorrect-words-forwarded"],
}
CRYSTAL_LOWER_APPROACH = (2767, 3492, 1)
CRYSTAL_LOWER_ALTERNATE = (2768, 3491, 1)
CRYSTAL_PRIMARY = (2767, 3492, 2)
CRYSTAL_ALTERNATE = (2768, 3492, 2)
CRYSTAL_STRIKE_TILES = {CRYSTAL_PRIMARY, CRYSTAL_ALTERNATE}
CRYSTAL_STIMULI = {
    "N01": ["climb-rejected"],
    "N02": ["climb-acknowledged-without-effect"],
    "T01": ["crystal-hidden"],
    "D01": ["state-released", "stale-merlin-continue"],
    "A01": ["sword-acknowledged-without-effect", "sword-rejected"],
    "R01": ["release-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
REWARD_STIMULI = {
    "N01": ["descent-rejected"],
    "N02": ["descent-acknowledged-without-effect"],
    "T01": ["arthur-hidden", "arthur-restored"],
    "D01": ["state-released", "stale-arthur-continue"],
    "A01": ["talk-acknowledged-without-effect", "talk-rejected"],
    "R01": ["reward-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
START_CHOICE = "I want to become a Knight of the Round Table!"
START_APPROACHES = {(2764, 3515, 0), (2764, 3514, 0)}
START_STIMULI = {
    "N01": ["walk-rejected"],
    "N02": ["walk-acknowledged-without-effect"],
    "T01": ["arthur-hidden", "arthur-restored"],
    "D01": ["state-released", "stale-accept-choice"],
    "A01": ["accept-acknowledged-without-effect", "accept-rejected"],
    "R01": ["journal-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
GAWAIN_INQUIRY = "Do you know how Merlin got trapped?"
GAWAIN_THANKS = "Thank you for the information."
GAWAIN_APPROACHES = {(2763, 3506, 0), (2763, 3505, 0)}
GAWAIN_STIMULI = {
    "N01": ["walk-rejected"],
    "N02": ["walk-acknowledged-without-effect"],
    "T01": ["gawain-hidden", "gawain-restored"],
    "D01": ["state-released", "stale-inquiry-choice"],
    "A01": ["inquiry-acknowledged-without-effect", "inquiry-rejected"],
    "R01": ["follow-up-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
LANCELOT_INQUIRY = "Any ideas on how to get into Morgan Le Faye's stronghold?"
LANCELOT_APPROACHES = {(2759, 3515, 1), (2759, 3514, 1)}
LANCELOT_STAIRS = (2750, 3510, 0)
LANCELOT_LANDING = (2750, 3513, 1)
LANCELOT_STIMULI = {
    "N01": ["climb-rejected"],
    "N02": ["climb-acknowledged-without-effect"],
    "T01": ["lancelot-hidden", "lancelot-restored"],
    "D01": ["state-released", "stale-inquiry-choice"],
    "A01": ["inquiry-acknowledged-without-effect", "inquiry-rejected"],
    "R01": ["sea-entrance-before-acknowledgment"],
    "R02": ["state-released", "state-released"],
}
MORDRED_BLOCK = "merlins-crystal-combat-loadout"
MORGAN_ASK = "Tell me how to untrap Merlin and I might."
MORGAN_DONE = "OK I will go do all that."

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
    if fixture.get("priorProduction") or values.get("loadout") == "production-pack":
        config["inventory"] = [{"id": item, "count": 1} for item in PREPARATION_PRODUCTION_ITEMS]
    if "bankBucketCount" in fixture:
        bucket = next(item for item in config["bank"] if item["id"] == 1925)
        bucket["count"] = fixture["bankBucketCount"]
    if values.get("approach") == "alternate":
        config["position"] = MANIFEST["fixtureAlternates"][start]
    if values.get("bones") == "carried":
        config["inventory"].append({"id": BAT_BONES, "count": 1})
    if values.get("hive") == "repelled":
        config["varps"][str(REPELLED_HIVE)] = 1
    if values.get("hive") == "wax-carried":
        config["inventory"] = [{**item, "id": 30} if item["id"] == 1925 else item for item in config["inventory"]]
    if values.get("exchange") == "already-exchanged":
        config["varps"][str(COMPONENTS)] &= ~WAX_REQUEST_MASK
        config["inventory"].append({"id": UNLIT_BLACK_CANDLE, "count": 1})
    if values.get("candle") == "already-lit":
        config["inventory"].append({"id": LIT_BLACK_CANDLE, "count": 1})
    if values.get("tinderbox") == "banked":
        config["bank"] = [{"id": TINDERBOX, "count": 1}]
    if "missing" in values:
        config["inventory"] = [item for item in config["inventory"] if item["id"] != MISSING_ITEMS[values["missing"]]]
    if "pack" in values:
        fill_to = {"two-free": 26, "one-free": 27, "full": 28}[values["pack"]]
        filler_ids = random.Random(case["seed"]).choices([1965, 1947], k=fill_to - len(config["inventory"]))
        config["inventory"].extend({"id": item, "count": 1} for item in filler_ids)
    if "fallbackMace" in fixture:
        config["equipment"] = [item for item in config["equipment"] if item["slot"] != 3]
        config["inventory"].append({"id": fixture["fallbackMace"], "count": 1})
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


def verify_entry(initial, config, *, allow_knight_login=False):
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
    expected_hp = config.get("currentHitpoints", config["skills"].get("hitpoints", 10))
    player = initial["player"]
    hits = []
    if allow_knight_login and player["hp"] < expected_hp and player["combat"]["inCombat"]:
        knights = {npc["index"] for npc in initial["nearbyNpcs"] if npc["id"] == 237}
        hits = [e for e in initial["combatEvents"] if e["type"] == "damage_taken" and e["sourceType"] == "npc"
                and e["sourceIndex"] in knights and e["targetType"] == "player"]
    require(not player["isDead"] and player["hp"] == expected_hp - sum(hit["damage"] for hit in hits),
            "Live health differs from the fixture")
    return hits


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


def start_preparation_prior_task(game, fault, initial):
    prefix = game.directory / "prior"
    log = game.directory / "prior-task.log"
    process = game.start_script(PROJECT / "prepare-prior-task.ts", log=log.name, env={
        "RS_MERLINS_PREP_PRIOR_TASK": fault, "RS_MERLINS_PREP_SIGNALS": str(prefix),
    })

    def saw(name):
        return any(e["name"] == name for e in audit_events(log))

    held = game.wait_for_state(lambda s: s["dialog"]["isOpen"] and saw("merlins-crystal-preparation-prior-held"), timeout=30)
    require(item_counts(held["inventory"]) == item_counts(initial["inventory"]) and len(held["inventory"]) == 28,
            "The previous task changed the full backpack before the switch")
    prefix.with_suffix(".cancel").touch()
    stopped = game.wait_for_state(lambda s: saw("merlins-crystal-preparation-prior-stopped"), timeout=15)
    require(stopped["dialog"]["isOpen"], "The production menu closed before the controller switch")
    if fault == "H01":
        require(process.wait(timeout=15) == 0, "The previous production process did not stop before the quest launch")
    return process, prefix.with_suffix(".release"), log


def verify_preparation_run(events, initial, live, config, fault, prior):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["prepare"] and events[-1] == handoffs[0],
            "Preparation did not stop at its first loadout handoff")
    handoff = handoffs[0]
    require(handoff["journalStage"] == 0 and live["questJournal"].get(JOURNAL) == "not-started",
            "Preparation advanced the Merlin's Crystal journal")
    require(live["questJournal"].get(GRAIL_JOURNAL) == initial["questJournal"].get(GRAIL_JOURNAL) and
            live["questPoints"] == initial["questPoints"] and live["player"]["lifeId"] == initial["player"]["lifeId"] and
            not live["player"]["isDead"], "Preparation changed quest points, the Grail journal, or player life")
    require(live["modalInterface"] == -1 and not live["dialog"]["isOpen"], "Preparation left an interface open")
    require(audit_tile(handoff["evidence"]["state"]) == tile(live), "Preparation moved after the handoff")
    loadout = verify_preparation(live)
    require(verify_preparation(handoff["evidence"]["state"]) == loadout, "The handoff does not match the prepared loadout")
    actions = [e for e in events if e.get("kind") == "action" and e.get("outcome") == "dispatched"]
    require(not any(e.get("target", {}).get("name") == "King Arthur" for e in actions),
            "Preparation started the quest acceptance stage")
    bank_views = [e for e in events if e["name"] == "merlins-crystal-preparation-bank"]
    require(len(bank_views) == 1, "The controller did not finish exactly one bank reconciliation")
    bank = bank_views[0]
    banked = Counter({e["id"]: e["banked"] for e in bank["inventory"]})
    initial_bank = item_counts(config.get("bank", []))
    initial_inventory = item_counts(initial["inventory"])
    final_inventory = item_counts(live["inventory"])
    deposited = {item: count - final_inventory[item] for item, count in initial_inventory.items()
                 if item in PREPARATION_FLETCHING_STOCK and count > final_inventory[item]}
    require(all(banked[item] - initial_bank[item] == count for item, count in deposited.items()),
            "Backpack clutter was not deposited in the bank")
    require(all(final_inventory[item] >= initial_inventory[item] for item in PREPARATION_ITEMS),
            "Preparation lost a carried quest item")
    retries = [e for e in events if e["name"] == "merlins-crystal-preparation-bank-retry"]
    require(len(retries) == {"T01": 1, "A01": 2}.get(fault, 0), "Unexpected number of bank retries")
    stimuli = [e for e in events if e["name"] == "merlins-crystal-preparation-stimulus"]
    require([e["effect"] for e in stimuli] == PREPARATION_BANK_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "Missing or unexpected preparation bank stimulus")
    if fault == "T01":
        require(stimuli[0]["target"] == stimuli[1]["target"] and stimuli[0]["before"]["tick"] < retries[0]["tick"]
                <= stimuli[1]["before"]["tick"], "The reopened bank did not use the same observed booth")
    if fault == "A01":
        require([e["carried"] for e in stimuli[:2]] == [0, 0] and stimuli[2]["attempt"] == 3 and
                stimuli[2]["success"] and final_inventory[1925] == 1, "The ineffective bucket transfers were not reconciled")
    if fault == "R01":
        require(stimuli[0]["reason"] == "timeout" and stimuli[0]["carried"] == final_inventory[1925] == banked[1925] == 1,
                "The committed withdrawal was duplicated or not confirmed")
    if fault == "R02":
        released = [e for e in stimuli if e["effect"] == "state-released"]
        require([e["phase"] for e in released] == ["before-bank", "after-bucket-transfer"] and
                [e["bucket"] for e in released] == [0, 1] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in released),
                "The controller did not recover after the planned world-state holds")
    if fault == "I01":
        require(deposited and bank["freeSlots"] >= 0 and final_inventory[379] == 3 and loadout["equippedMace"] == 1420,
                "The capacity fixture did not bank clutter and preserve the carried weapon and food")
    if fault == "C01":
        require(initial_inventory[379] == 1 and final_inventory[379] == 3 and banked[379] == initial_bank[379] - 2 and
                final_inventory[2309] == initial_inventory[2309] == 1, "The depleted reserve was not restored from bank stock")

    proof = {"loadout": loadout, "cutAtTick": handoff["tick"], "startingFreeSlots": 28 - len(initial["inventory"]),
             "finalFreeSlots": 28 - len(live["inventory"]), "bank": bank, "deposited": deposited,
             "retries": retries, "stimuli": stimuli, "tile": tile(live)}
    if fault == "I02":
        proof["worldAcquisition"] = verify_empty_bank(events)
    if fault in ("H01", "H02"):
        process, _, log = prior
        previous = list(audit_events(log))
        prior_checks = [e for e in previous if e["name"].startswith("merlins-crystal-preparation-prior-")]
        expected = ["held", "stopped"] + (["delivered"] if fault == "H02" else [])
        require([e["name"].rsplit("-", 1)[-1] for e in prior_checks] == expected and process.returncode == 0,
                "The previous production task and its held result did not settle as expected")
        require([e["name"] for e in previous if e.get("kind") == "action" and e.get("outcome") == "dispatched"] ==
                ["useItemOnItem"], "The previous task dispatched an action after opening the recipe menu")
        closed = next((e for e in actions if e["name"] == "closeModal" and e["before"]["dialog"]), None)
        require(closed and prior_checks[1]["state"]["tick"] <= closed["before"]["tick"] and prior_checks[0]["pack"] == 28,
                "The quest did not clear the inherited full-backpack production menu after cancellation")
        require(not any(e["name"] == "clickDialogOption" and "arrow shafts" in e.get("option", "").lower() for e in actions),
                "The quest selected an inherited fletching recipe")
        require(initial_inventory[1511] == final_inventory[1511] + deposited.get(1511, 0) and
                next(s["experience"] for s in live["skills"] if s["name"] == "Fletching") ==
                next(s["experience"] for s in initial["skills"] if s["name"] == "Fletching"),
                "The previous production task consumed a log or gained Fletching experience")
        if fault == "H02":
            delivered = prior_checks[2]
            require(delivered["priorAborted"] and not delivered["priorConnected"] and delivered["dispatchSuccessful"] and
                    closed["before"]["tick"] < delivered["releaseTick"] < handoff["tick"],
                    "The held response was not delivered to the cancelled task during preparation")
        proof["priorTask"] = {"events": prior_checks, "closedMenu": closed, "exit": process.returncode}
    return proof


def audit_tile(frame):
    player = frame["player"]
    return player["x"], player["z"], player["plane"]


def verify_wax_collection(events, initial, live, case, fault, repelled, *, paired=False):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["collect-wax"] and events[-1] == handoffs[0],
            "The controller did not stop at the wax checkpoint")
    cut = handoffs[0]
    require(cut["journalStage"] == 4 and cut["evidence"]["itemId"] == 30 and
            cut["evidence"]["hiveId"] == WAX_HIVE[0] and audit_tile(cut["evidence"]["state"]) == tile(live),
            "The wax handoff did not match the live position and item")
    require(live["questPoints"] == initial["questPoints"] and
            live["questJournal"].get(GRAIL_JOURNAL) == initial["questJournal"].get(GRAIL_JOURNAL) and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"],
            "Collection changed quest points, Holy Grail, or the player's life")
    require(item_counts(live["equipment"]) == item_counts(initial["equipment"]), "Collection changed worn equipment")
    before = item_counts(initial["inventory"])
    expected = before.copy()
    actions = [e for e in events if e.get("kind") == "action" and e.get("outcome") == "dispatched"]
    uses = [e for e in actions if e["name"] == "useItemOnLoc"]
    locations = [e for e in actions if e["name"] == "interactLoc"]
    takes = [e for e in locations if e["parameters"]["locId"] == WAX_HIVE[0]]
    route_doors = [e for e in locations if e["parameters"]["locId"] != WAX_HIVE[0]]
    require(not route_doors or (paired or fault == "I02") and uses and
            all(e.get("option") == "Open" and e["target"]["name"] in ("Door", "Gate") and
                events.index(e) < events.index(uses[0]) for e in route_doors),
            "The controller interacted with an unrelated location outside tool recovery")
    clicks = [e for e in actions if e["name"] == "clickDialogOption"]
    ordered = [e for e in events if e["name"] == "merlins-crystal-wax-dispatch"]
    pages = [e for e in events if e["name"] == "merlins-crystal-wax-page"]
    approach = [e for e in events if e["name"] == "merlins-crystal-wax-approach"]
    approach_retries = [e for e in events if e["name"] == "merlins-crystal-wax-approach-retry"]
    retries = [e for e in events if e["name"] == "merlins-crystal-wax-retry"]
    recovered = [e for e in events if e["name"] == "quest-ground-item-picked"]
    require(not any(e["name"] in ("interactNpc", "talkToNpc", "bankDeposit", "bankWithdraw", "shopBuy") for e in actions),
            "Wax collection used a shop, bank, or NPC interaction")

    if fault == "I02":
        item, source = (28, (2807, 3450)) if case["values"]["missing"] == "repellent" else (1925, (2766, 3441))
        require(before[item] == 0 and [(e["id"], (e["x"], e["z"])) for e in recovered] == [(item, source)],
                "The missing tool was not recovered from its real ground spawn")
        expected[item] += 1
    else:
        require(not recovered, "Wax collection picked up an additional item")

    if before[30]:
        require(not uses and not takes and not clicks and not ordered and not pages and
                not any(e["name"] == "walkTo" for e in actions) and tile(initial) == tile(live),
                "An already-carried wax bucket should finish without using the hive")
    else:
        require(len(uses) == 1 and len(takes) == 1 + int(fault == "C01") and len(clicks) == 2,
                "Expected one real repellent application, one treated Take-from, and two Continue operations")
        use = uses[0]
        take = takes[-1]
        require(all((e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"]) == WAX_HIVE
                    for e in uses + takes) and all(e["parameters"]["optionIndex"] == 1 for e in takes) and
                use["item"]["id"] == 28, "The controller did not apply the repellent and Take-from to the mapped hive")
        require(all(e.get("option") == "Click here to continue" for e in clicks) and
                events.index(use) < events.index(clicks[0]) < events.index(take) < events.index(clicks[1]),
                "The controller advanced dialogue out of the beehive sequence")
        require([e["page"] for e in pages] == (["repelled", "gather", "gather"] if fault == "D01" else ["repelled", "gather"])
                and pages[0]["success"], "Unexpected confirmed beehive dialogue")
        require(("already left" in pages[0]["text"]) == repelled,
                "The repellent page did not confirm the seeded hive state")
        require(len(ordered) == 2 + (2 if fault == "A01" else int(fault == "C01")) and
                ordered[0]["intent"] == "repel" and ordered[-1]["intent"] == "take-from" and ordered[-1]["success"],
                "Unexpected requested hive operations")
        expected[1925] -= 1
        expected[30] += 1
    require(item_counts(live["inventory"]) == expected and item_counts(cut["evidence"]["state"]["inventory"]) == expected,
            "The wax exchange did not preserve the exact remaining inventory")
    if fault == "I01":
        free = {"two-free": 2, "one-free": 1, "full": 0}[case["values"]["pack"]]
        require(28 - len(initial["inventory"]) == 28 - len(live["inventory"]) == free,
                "The bucket swap did not preserve available backpack space")

    stimuli = [e for e in events if e["name"] == "merlins-crystal-wax-stimulus"]
    require([e["effect"] for e in stimuli] == WAX_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "Missing or unexpected wax stimulus")
    if fault in ("N01", "N02"):
        require(len(approach_retries) == len(approach) == 1 and tuple(stimuli[0]["destination"]) == WAX_APPROACHES[0] and
                audit_tile(approach_retries[0]["before"]) == audit_tile(approach_retries[0]["after"]) == tile(initial) and
                audit_tile(approach[0]["landed"]) == WAX_APPROACHES[1] and
                audit_tile(uses[0]["before"]) == WAX_APPROACHES[1],
                "The controller did not verify the alternate approach before applying repellent")
    if fault == "T01":
        first, second = stimuli
        require(first["hive"] == second["hive"] and len(retries) == 1 and
                first["state"]["tick"] <= retries[0]["state"]["tick"] <= second["state"]["tick"] <= uses[0]["before"]["tick"],
                "The controller did not reacquire the missing hive")
    if fault == "D01":
        require(stimuli[0]["reason"] == pages[1]["reason"] == "stale_dialog" and
                not pages[1]["success"] and pages[2]["success"] and len(retries) == 1,
                "The gathering click was not rejected as stale and recovered")
    if fault == "A01":
        require([e["wax"] for e in stimuli] == [0, 0] and [e["empty"] for e in stimuli] == [1, 1] and
                [e["success"] for e in ordered if e["intent"] == "take-from"] == [True, False, True] and len(retries) == 2,
                "The two ineffective gather requests were not reconciled")
    if fault == "R01":
        require(stimuli[0]["empty"] == 0 and stimuli[0]["wax"] == 1 and not pages[-1]["success"] and
                pages[-1]["reason"] == "timeout" and stimuli[0]["committed"]["tick"] <= cut["tick"] and not retries,
                "The committed wax swap was duplicated or unverified after the timeout")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["before-repellent", "after-swap"] and
                [(e["empty"], e["wax"]) for e in stimuli] == [(1, 0), (0, 1)] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                stimuli[0]["toTick"] <= uses[0]["before"]["tick"] and stimuli[1]["toTick"] <= cut["tick"],
                "The controller did not wait for refreshed state after both timing cuts")
    if fault == "C01":
        sting = stimuli[0]
        require(events.index(takes[0]) < events.index(uses[0]) and not ordered[0]["success"] and
                sting["before"]["player"]["hp"] - sting["hurt"]["player"]["hp"] == 2 and
                sting["emptyBefore"] == sting["emptyAfter"] == 1 and sting["wax"] == 0 and len(retries) == 1,
                "The untreated sting did not preserve the bucket and recover through repellent")
    return {"alreadyCarried": bool(before[30]), "seededRepelled": repelled, "waxCount": expected[30],
            "beforeEmpty": before[1925], "afterEmpty": expected[1925], "cutAtTick": cut["tick"],
            "leaveDialogueOpen": cut["evidence"]["state"]["dialog"], "approach": approach, "approachRetries": approach_retries,
            "uses": uses, "takes": takes, "clicks": clicks, "ordered": ordered, "pages": pages, "retries": retries, "stimuli": stimuli,
            "recovered": recovered, "routeDoors": route_doors,
            "startingFreeSlots": 28 - len(initial["inventory"]), "finalFreeSlots": 28 - len(live["inventory"])}


def verify_wax_trade(events, initial, live, case, fault, initial_bits, *, paired=False):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["trade-wax"] and events[-1] == handoffs[0],
            "The controller did not stop at the wax exchange checkpoint")
    cut = handoffs[0]
    state = cut["evidence"]["state"]
    require(cut["journalStage"] == 4 and cut["evidence"]["npcId"] == CANDLE_MAKER and
            cut["evidence"]["itemId"] == UNLIT_BLACK_CANDLE and audit_tile(state) == tile(live) and
            not state["dialog"] and state["modal"] == -1 and
            not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"] and live["modalInterface"] == -1,
            "The wax exchange did not stop at the verified closed dialogue")
    require(live["questPoints"] == initial["questPoints"] and live["questJournal"] == initial["questJournal"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"] and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]),
            "The wax exchange changed the journal, quest points, life, or equipment")

    before = item_counts(initial["inventory"])
    resumed = case["values"].get("exchange") == "already-exchanged"
    require(before[UNLIT_BLACK_CANDLE] == int(resumed) and before[WAX_BUCKET] == int(fault != "I02"),
            "The fixture did not start with the expected candle and wax")
    expected = before.copy()
    if not resumed:
        expected[WAX_BUCKET] = 0
        expected[UNLIT_BLACK_CANDLE] = 1
    require(item_counts(live["inventory"]) == item_counts(state["inventory"]) == expected,
            "The exchange did not preserve the exact remaining inventory")

    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    talks = [e for e in actions if e["name"] == "talkToNpc"]
    clicks = [e for e in actions if e["name"] == "clickDialogOption"]
    talk_attempts = [e for e in events if e["name"] == "merlins-crystal-wax-trade-talk"]
    pages = [e for e in events if e["name"] == "merlins-crystal-wax-trade-page"]
    retries = [e for e in events if e["name"] == "merlins-crystal-wax-trade-retry"]
    stimuli = [e for e in events if e["name"] == "merlins-crystal-wax-trade-stimulus"]
    recovered = [e for e in events if e["name"] == "merlins-crystal-trade-recovered-wax"]
    pickups = [e for e in events if e["name"] == "quest-ground-item-picked"]
    uses = [e for e in actions if e["name"] == "useItemOnLoc"]
    locations = [e for e in actions if e["name"] == "interactLoc"]
    closures = [e for e in actions if e["name"] == "closeModal"]
    require([e["effect"] for e in stimuli] == TRADE_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "Missing or unexpected wax exchange stimulus")
    require(not any(e["name"] in ("interactNpc", "useItemOnNpc", "useItemOnItem",
                                  "bankDeposit", "bankWithdraw", "shopBuy") for e in actions),
            "The exchange used an unrelated NPC option, item, shop, or bank")

    delayed_reminder = False
    if resumed:
        require(not (talks or clicks or talk_attempts or pages or retries) and tile(initial) == tile(live) and
                not any(e["name"] == "walkTo" for e in actions), "A saved candle should resume without another trade")
    else:
        require(len(talks) == 1 and talks[0]["target"]["id"] == CANDLE_MAKER,
                "Expected one real Talk-to dispatch to the candle maker")
        delayed_reminder = (fault == "R02" and len(talk_attempts) == 1 and not talk_attempts[0]["success"])
        expected_talks = [False, True] if fault == "T01" else [not delayed_reminder]
        require([e["success"] for e in talk_attempts] == expected_talks and
                all(e["npcId"] == CANDLE_MAKER for e in talk_attempts), "Unexpected Talk-to attempts")
        trade_clicks = [e for e in clicks if events.index(e) > events.index(talks[0])]
        require(len(trade_clicks) == 3 and all(e.get("option") == "Click here to continue" for e in trade_clicks),
                "Expected exactly three real Continue dispatches in the exchange")
        if paired:
            require(not talks[0]["before"]["dialog"] and talks[0]["before"]["modal"] == -1 and
                    len(closures) <= 1 and all(events.index(e) < events.index(talks[0]) for e in closures),
                    "The candle maker interaction did not start after clearing the hive dialogue")
        page_order = ["reminder", "answer", "exchange"]
        if fault == "D01":
            page_order.insert(1, "answer")
        if fault == "A01":
            page_order.extend(["exchange", "exchange"])
        require([e["page"] for e in pages] == page_order and pages[0]["success"] and
                pages[-1]["success"] == (fault != "R01"), "Unexpected guarded exchange page sequence")
        require(item_counts(pages[-1]["state"]["inventory"])[WAX_BUCKET] == 1 and
                item_counts(pages[-1]["state"]["inventory"])[UNLIT_BLACK_CANDLE] == 0,
                "The final exchange page was not reached with one wax bucket")

    if fault == "I02":
        takes = [e for e in locations if e["parameters"]["locId"] == WAX_HIVE[0]]
        doors = [e for e in locations if e not in takes]
        require(before[1925] == 0 and [(e["id"], e["x"], e["z"]) for e in pickups] == [(1925, 2766, 3441)] and
                len(recovered) == 1 and recovered[0]["wax"] == 1 and
                item_counts(recovered[0]["state"]["inventory"])[1925] == 0,
                "The exchange did not recover a real bucket of wax")
        require(len(uses) == len(takes) == 1 and uses[0]["item"]["id"] == 28 and
                takes[0]["parameters"]["optionIndex"] == 1 and
                all((e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"]) == WAX_HIVE for e in uses + takes) and
                events.index(pickups[0]) < events.index(uses[0]) < events.index(takes[0]) <
                events.index(recovered[0]) < events.index(talks[0]), "The exchange skipped the ordered wax recovery")
        require(all(e.get("option") == "Open" and e["target"]["name"] in ("Door", "Gate") and
                    events.index(e) < events.index(talks[0]) for e in doors) and len(clicks) == 5,
                "The wax recovery used unexpected locations or dialogue")
    else:
        route_doors = paired and talks and all(
            e.get("option") == "Open" and e["target"]["name"] in ("Door", "Gate") and
            events.index(e) < events.index(talks[0]) for e in locations)
        require(not (uses or pickups or recovered) and (not locations or route_doors) and
                len(clicks) == (0 if resumed else 3),
                "The exchange used an unrelated location or dialogue")

    expected_retries = {"T01": 1, "D01": 1, "A01": 2, "R02": int(delayed_reminder)}
    require(len(retries) == expected_retries.get(fault, 0), "The exchange retried unexpectedly")
    if fault == "I01":
        free = {"two-free": 2, "one-free": 1, "full": 0}[case["values"]["pack"]]
        require(28 - len(initial["inventory"]) == 28 - len(live["inventory"]) == free,
                "The exchange changed free backpack space")
    if fault == "T01":
        require(stimuli[0]["npcIndex"] == stimuli[1]["npcIndex"] == talks[0]["parameters"]["npcIndex"] and
                events.index(stimuli[0]) < events.index(retries[0]) < events.index(stimuli[1]) < events.index(talks[0]),
                "The controller did not retry after the candle maker became available")
    if fault == "D01":
        require(not stimuli[0]["success"] and stimuli[0]["reason"] == pages[1]["reason"] == "stale_dialog" and
                not pages[1]["success"] and pages[2]["success"],
                "The stale answer click did not leave a recoverable live page")
    if fault == "A01":
        require([(e["wax"], e["candle"]) for e in stimuli] == [(1, 0), (1, 0)] and
                [e["success"] for e in pages if e["page"] == "exchange"] == [True, False, True] and
                pages[-2]["reason"] == "client_rejected", "The controller did not reconcile both ineffective continuations")
    if fault == "R01":
        lost = stimuli[0]
        require(lost["wax"] == 0 and lost["candle"] == 1 and lost["reason"] == pages[-1]["reason"] == "timeout" and
                lost["before"]["tick"] <= lost["committed"]["tick"] <= cut["tick"],
                "The controller did not reconcile the committed swap after its result timed out")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["first-reminder-frame", "first-candle-frame"] and
                [(e["wax"], e["candle"]) for e in stimuli] == [(1, 0), (0, 1)] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                stimuli[0]["toTick"] <= clicks[0]["before"]["tick"] and stimuli[1]["toTick"] <= cut["tick"],
                "The exchange did not wait for refreshed state at both cuts")
        if delayed_reminder:
            require(retries[0]["reason"] == "Error: Dialog did not open" and
                    events.index(talks[0]) < events.index(talk_attempts[0]) < events.index(retries[0]) <
                    events.index(stimuli[0]) < events.index(pages[0]),
                    "The delayed reminder did not complete the original Talk-to after its local wait expired")
    return {"alreadyExchanged": resumed, "initialComponentBits": initial_bits, "waxBefore": before[WAX_BUCKET],
            "waxAfter": expected[WAX_BUCKET], "candlesBefore": before[UNLIT_BLACK_CANDLE],
            "candlesAfter": expected[UNLIT_BLACK_CANDLE], "cutAtTick": cut["tick"], "talks": talks,
            "talkAttempts": talk_attempts, "delayedReminder": delayed_reminder, "clicks": clicks,
            "pages": pages, "retries": retries, "stimuli": stimuli,
            "recovered": recovered, "pickups": pickups, "uses": uses, "locations": locations, "hiveDialogueClosures": closures,
            "startingFreeSlots": 28 - len(initial["inventory"]), "finalFreeSlots": 28 - len(live["inventory"])}


def verify_candle_lighting(events, initial, live, case, fault, initial_bits):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["light-candle"] and events[-1] == handoffs[0],
            "The controller did not stop at the candle lighting checkpoint")
    cut = handoffs[0]
    evidence = cut["evidence"]
    state = evidence["state"]
    require(cut["journalStage"] == 4 and evidence["sourceItemId"] == TINDERBOX and evidence["itemId"] == LIT_BLACK_CANDLE and
            audit_tile(state) == tile(live) and state["modal"] == live["modalInterface"] == -1 and
            not state["dialog"] and not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"],
            "The candle lighting handoff left an open interface or mismatched the live position")
    require(live["questPoints"] == initial["questPoints"] and live["questJournal"] == initial["questJournal"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"] and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]),
            "Candle lighting changed the journal, quest points, life, or equipment")

    before = item_counts(initial["inventory"])
    resumed = case["values"].get("candle") == "already-lit"
    require(before[UNLIT_BLACK_CANDLE] == 1 and before[LIT_BLACK_CANDLE] == int(resumed) and
            before[TINDERBOX] == int(fault != "I02"), "The lighting fixture loaded the wrong candle or tinderbox")
    expected = before.copy()
    if not resumed:
        expected[UNLIT_BLACK_CANDLE] -= 1
        expected[LIT_BLACK_CANDLE] += 1
    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    uses = [e for e in actions if e["name"] == "useItemOnItem"]
    attempts = [e for e in events if e["name"] == "merlins-crystal-candle-light-dispatch"]
    retries = [e for e in events if e["name"] == "merlins-crystal-candle-light-retry"]
    stimuli = [e for e in events if e["name"] == "merlins-crystal-candle-light-stimulus"]
    recovered = [e for e in events if e["name"] == "merlins-crystal-tinderbox-recovered"]
    funded = [e for e in events if e["name"] == "quest-coins-earned"]
    purchases = [e for e in events if e["name"] == "merlins-crystal-supply-bought"]
    withdrawals = [e for e in actions if e["name"] == "bankWithdraw"]
    buys = [e for e in actions if e["name"] == "shopBuy"]
    npc_actions = [e for e in actions if e["name"] == "interactNpc"]
    require(not any(e["name"] in ("useItemOnLoc", "useItemOnNpc", "pickupItem", "talkToNpc", "bankDeposit")
                    for e in actions), "Candle lighting dispatched an unrelated supply or interaction")
    if fault == "I02":
        expected[TINDERBOX] += 1
        source = "bank" if case["values"]["tinderbox"] == "banked" else "arhein"
        require([e["source"] for e in recovered] == [source] and len(uses) == 1 and
                events.index(recovered[0]) < events.index(uses[0]), "The tinderbox was not reacquired before lighting")
        if source == "bank":
            require(len(withdrawals) == 1 and withdrawals[0]["parameters"]["amount"] == 1 and
                    events.index(withdrawals[0]) < events.index(recovered[0]) and not (funded or purchases or buys),
                    "The stocked-bank fixture did not withdraw one tinderbox without a shop visit")
        else:
            trade = [e for e in npc_actions if e.get("target", {}).get("id") == ARHEIN and e.get("option") == "Trade"]
            require(len(funded) == len(purchases) == len(buys) == len(trade) == 1 and not withdrawals and
                    funded[0]["carried"] >= funded[0]["target"] == 3 and purchases[0]["shop"] == "^Arhein$" and
                    purchases[0]["id"] == TINDERBOX and purchases[0]["quantity"] == buys[0]["parameters"]["amount"] == 1 and
                    0 < purchases[0]["coinsSpent"] <= funded[0]["carried"],
                    "The unstocked-bank fixture did not earn and spend coins at Arhein's shop")
            require(events.index(funded[0]) < events.index(trade[0]) < events.index(buys[0]) <
                    events.index(purchases[0]) < events.index(recovered[0]), "The shop recovery evidence is out of order")
            expected[995] += funded[0]["carried"] - purchases[0]["coinsSpent"]
    else:
        require(not (recovered or purchases or funded or withdrawals or buys or npc_actions) and tile(initial) == tile(live) and
                not any(e["name"] in ("walkTo", "interactLoc", "clickDialogOption") for e in actions),
                "The controller left the lighting tile or opened an unrelated interaction")
    require(item_counts(live["inventory"]) == item_counts(state["inventory"]) == expected,
            "Candle lighting did not preserve the exact inventory outside the swap and tool recovery")
    require([e["effect"] for e in stimuli] == LIGHT_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "The expected lighting stimulus was not applied exactly once")
    require(len(uses) == int(not resumed) and len(retries) == (2 if fault == "A01" else 0),
            "The controller sent an unexpected number of real lighting operations or retries")
    expected_attempts = [] if resumed else [True, False, True] if fault == "A01" else [fault != "R01"]
    require([a["success"] for a in attempts] == expected_attempts and
            all(a["sourceId"] == TINDERBOX and a["targetId"] == UNLIT_BLACK_CANDLE and
                item_counts(a["before"]["inventory"])[TINDERBOX] == 1 and
                item_counts(a["before"]["inventory"])[UNLIT_BLACK_CANDLE] == 1 and
                item_counts(a["before"]["inventory"])[LIT_BLACK_CANDLE] == 0 for a in attempts),
            "A lighting attempt used the wrong slots or lacked the unlit candle")
    if uses:
        require(uses[0]["item"]["id"] == TINDERBOX and uses[0]["parameters"]["sourceSlot"] == attempts[-1]["sourceSlot"] and
                uses[0]["parameters"]["targetSlot"] == attempts[-1]["targetSlot"] and
                events.index(uses[0]) < events.index(attempts[-1]) < events.index(cut),
                "The real item-use packet did not match the scoped controller attempt")
    if fault == "I01":
        free = {"two-free": 2, "one-free": 1, "full": 0}[case["values"]["pack"]]
        require(28 - len(initial["inventory"]) == 28 - len(live["inventory"]) == free,
                "Lighting the candle changed free backpack space")
    if fault == "A01":
        require([(e["tinderbox"], e["unlit"], e["lit"]) for e in stimuli] == [(1, 1, 0), (1, 1, 0)] and
                [e["reason"] for e in retries] == ["candle inventory unchanged", "client_rejected"],
                "The two ineffective item uses did not leave the candle available for retry")
    if fault == "R01":
        committed = stimuli[0]
        require((committed["tinderbox"], committed["unlit"], committed["lit"]) == (1, 0, 1) and
                attempts[0]["reason"] == committed["reason"] == "timeout" and
                committed["before"]["tick"] <= committed["committed"]["tick"] <= cut["tick"],
                "The controller did not confirm the real swap after the dispatch result was lost")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["before-lighting", "after-lighting"] and
                [(e["tinderbox"], e["unlit"], e["lit"]) for e in stimuli] == [(1, 1, 0), (1, 0, 1)] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                stimuli[0]["toTick"] <= uses[0]["before"]["tick"] and stimuli[1]["toTick"] <= cut["tick"],
                "The controller did not wait for fresh state before use and before the handoff")
    return {"alreadyLit": resumed, "initialComponentBits": initial_bits, "unlitBefore": before[UNLIT_BLACK_CANDLE],
            "unlitAfter": expected[UNLIT_BLACK_CANDLE], "litBefore": before[LIT_BLACK_CANDLE],
            "litAfter": expected[LIT_BLACK_CANDLE], "tinderboxBefore": before[TINDERBOX], "tinderboxAfter": expected[TINDERBOX],
            "cutAtTick": cut["tick"], "uses": uses, "attempts": attempts, "retries": retries, "stimuli": stimuli,
            "recovered": recovered, "funded": funded, "purchases": purchases, "withdrawals": withdrawals, "buys": buys,
            "npcActions": npc_actions, "startingFreeSlots": 28 - len(initial["inventory"]),
            "finalFreeSlots": 28 - len(live["inventory"])}


def verify_bread_exchange(events, initial, live, case, fault, initial_bits, *, paired=False):
    def recorded(name):
        return [event for event in events if event["name"] == name]

    handoffs = recorded("merlins-crystal-handoff")
    require([e["step"] for e in handoffs] == ["give-bread"] and events[-1] == handoffs[0],
            "The controller did not stop at the bread exchange")
    cut = handoffs[0]
    handoff = cut["evidence"]
    state = handoff["state"]
    require(cut["journalStage"] == 4 and handoff["itemId"] == EXCALIBUR and handoff["paymentItemId"] == BREAD and
            audit_tile(state) == tile(live) and tile(live)[2] == 0 and state["modal"] == live["modalInterface"] == -1 and
            not state["dialog"] and not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"],
            "The bread exchange did not leave a closed ground-floor checkpoint")
    require(live["questPoints"] == initial["questPoints"] and live["questJournal"] == initial["questJournal"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"] and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]),
            "The bread exchange changed the journal, quest points, player life, or equipment")

    initial_inventory = item_counts(initial["inventory"])
    expected = initial_inventory.copy()
    resumed = bool(initial_bits & EXCALIBUR_REWARDED)
    declined = bool(initial_bits & BEGGAR_DECLINED)
    require(initial_inventory[EXCALIBUR] == int(resumed) and initial_inventory[BREAD] == int(fault != "I02"),
            "The bread or sword fixture inventory differs from the saved progress")
    if not resumed:
        expected[BREAD] = 0
        expected[EXCALIBUR] = 1
    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    locations = [e for e in actions if e["name"] == "interactLoc"]
    doors = [e for e in locations if e["parameters"]["locId"] == BREAD_DOOR[0]]
    descents = [e for e in locations if e["parameters"]["locId"] == 1746]
    recovered = recorded("merlins-crystal-bread-recovered")
    supply_exit = None
    if paired and fault == "I02" and tile(initial) == JEWELLER_UPSTAIRS:
        require(len(recovered) == len(descents) == 1, "Expected one descent and one loaf recovery")
        recovery_index = events.index(recovered[0])
        exits = [door for door in doors if events.index(door) < recovery_index]
        require(len(exits) == 1, "Expected one jeweller exit before sourcing the missing loaf")
        supply_exit = exits[0]
        exit_index = events.index(supply_exit)
        x, z, plane = audit_tile(supply_exit["before"])
        outside = next((e["before"] for e in events[exit_index + 1:recovery_index]
                        if e.get("name") == "walkTo" and e.get("outcome") == "dispatched" and
                        audit_tile(e["before"]) == BREAD_DOOR_OUTSIDE), None)
        require(3013 <= x <= 3015 and 3244 <= z <= 3248 and plane == 0 and
                supply_exit.get("option") == "Open" and
                tuple(supply_exit["parameters"][key] for key in ("x", "z", "optionIndex")) == (*BREAD_DOOR[1:], 1) and
                events.index(descents[0]) < exit_index and outside and not outside["dialog"],
                "The supply trip did not cross the jeweller door from inside after descending")
        supply_exit = {"action": supply_exit, "outside": outside}
        doors.remove(exits[0])
    talks = [e for e in actions if e["name"] == "talkToNpc"]
    scene_start = events.index(doors[0]) if doors else 0
    dialog_clicks = [e for e in actions if e["name"] == "clickDialogOption"]
    recovery_clicks = [e for e in dialog_clicks if events.index(e) < scene_start]
    clicks = [e for e in dialog_clicks if events.index(e) >= scene_start]
    offers = [e for e in clicks if e.get("option") in ("Yes certainly.", "Yes, here you go.")]
    shops = [e for e in actions if e["name"] == "shopBuy"]
    pages = recorded("merlins-crystal-bread-page")
    door_attempts = recorded("merlins-crystal-bread-door")
    crossing_back = recorded("merlins-crystal-bread-exit-for-beggar")
    beggar = recorded("merlins-crystal-bread-beggar")
    ground = recorded("merlins-crystal-bread-ground")
    walk_retries = recorded("merlins-crystal-bread-walk-retry")
    ladder_retries = recorded("merlins-crystal-jeweller-ladder-retry")
    retries = recorded("merlins-crystal-bread-retry")
    funding = recorded("quest-coins-earned")
    stimuli = recorded("merlins-crystal-bread-stimulus")

    require([e["effect"] for e in stimuli] == BREAD_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "The required bread exchange stimulus was not applied")
    require(not any(e["name"] in ("useItemOnLoc", "useItemOnNpc", "useItemOnItem", "pickupItem", "bankDeposit", "bankWithdraw")
                    for e in actions), "The bread exchange used an unrelated supply or action")
    other_locations = [e for e in locations if e not in doors and e not in descents and
                       (not supply_exit or e != supply_exit["action"])]
    require(not other_locations or paired or fault == "I02", "The bread exchange opened a location outside supply recovery")
    bank_access = [e for e in other_locations if e.get("target", {}).get("name") == "Bank booth"]
    travel_doors = [e for e in other_locations if e not in bank_access]
    require(all(e.get("option") in ("Bank", "Use-quickly") and
                (paired or (e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"]) == (2213, 3091, 3245))
                for e in bank_access) and
            all(e.get("option") == "Open" and e["target"]["name"] in ("Door", "Gate") for e in travel_doors) and
            all(events.index(e) < events.index(doors[0]) for e in other_locations),
            "The bread exchange opened an unverified bank booth or travel door")

    if fault == "I02":
        trades = [e for e in actions if e["name"] == "interactNpc" and e.get("option") == "Trade"]
        pickpockets = [e for e in actions if e["name"] == "interactNpc" and e.get("option") == "Pickpocket" and
                       e.get("target", {}).get("name") in ("Man", "Woman")]
        require(len(recovered) == len(funding) == len(shops) == 1 and
                bank_access and len(trades) == 1 and trades[0]["target"]["id"] == 571 and
                recovered[0]["source"] == "baker" and shops[0]["parameters"]["amount"] == 1 and
                initial_inventory[995] == 0 and funding[0]["carried"] >= funding[0]["target"] == 15 and
                0 < recovered[0]["coinsSpent"] <= funding[0]["carried"] and
                item_counts(recovered[0]["state"]["inventory"])[BREAD] == 1,
                "The missing loaf was not bought after earning coins")
        require(events.index(funding[0]) < events.index(trades[0]) < events.index(shops[0]) <
                events.index(recovered[0]) < events.index(doors[0]),
                "The purchase did not precede returning to the beggar")
        require(pickpockets and all(e.get("option") == "Click here to continue" and
                                   events.index(pickpockets[0]) < events.index(e) < events.index(trades[0])
                                   for e in recovery_clicks),
                "A pre-exchange Continue was outside the pickpocketing sequence")
        expected[995] += funding[0]["carried"] - recovered[0]["coinsSpent"]
    else:
        require(not (recovered or funding or shops or recovery_clicks) and not any(e["name"] == "interactNpc" for e in actions),
                "The cook, bank or another NPC was used without missing bread")
    require(item_counts(live["inventory"]) == item_counts(state["inventory"]) == expected,
            "The bread exchange changed unrelated items or did not exchange exactly one loaf")

    require(len(descents) == len(ground) == int(tile(initial)[2] == 1), "Unexpected ladder descent")
    if descents:
        p = descents[0]["parameters"]
        require((p["x"], p["z"], p["optionIndex"]) == (*JEWELLER_LADDER, 1) and
                audit_tile(descents[0]["before"])[2] == 1 and audit_tile(ground[0]["state"]) == JEWELLER_GROUND and
                events.index(descents[0]) < events.index(ground[0]) < events.index(doors[0]),
                "The ladder did not reach the mapped ground landing before opening the door")
    if resumed:
        require(not (doors or talks or clicks or pages or door_attempts or crossing_back or beggar or retries) and tile(initial) == tile(live) and
                not any(e["name"] == "walkTo" for e in actions), "An already rewarded save opened another exchange")
    else:
        require(len(doors) == len(door_attempts) == 1 + len(crossing_back) and len(crossing_back) <= int(declined) and
                all(e["success"] for e in door_attempts) and
                all((e["parameters"]["x"], e["parameters"]["z"], e["parameters"]["optionIndex"]) == (*BREAD_DOOR[1:], 1) and
                    e.get("option") == "Open" for e in doors), "The jeweller door opened without the required route proof")
        require(len(talks) == len(beggar) == int(declined), "The saved refusal used the wrong scene entry")
        if declined:
            require(talks[0]["target"]["id"] == beggar[0]["npcId"] == BEGGAR and beggar[0]["success"] and
                    events.index(doors[0]) < events.index(talks[0]) < events.index(offers[0]),
                    "The controller did not talk to the beggar spawned by the reopened door")
        if crossing_back:
            leave = crossing_back[0]
            require(leave["npcId"] == BEGGAR and not leave["reachable"] and leave["npcIndex"] == beggar[0]["npcIndex"] and
                    audit_tile(leave["state"]) == audit_tile(doors[1]["before"]) == BREAD_DOOR_INSIDE and
                    audit_tile(talks[0]["before"]) == BREAD_DOOR_OUTSIDE and
                    events.index(doors[0]) < events.index(leave) < events.index(doors[1]) < events.index(talks[0]),
                    "The return crossing did not restore access to the same beggar")
        offer_choice = "Yes, here you go." if declined else "Yes certainly."
        require([e.get("option") for e in offers] == [offer_choice] and len(clicks) == (8 if declined else 9) and
                all(e.get("option") in (offer_choice, "Click here to continue") for e in clicks),
                "The controller did not make one real offer and complete the intended pages")
        offer_attempts = 1 + (2 if fault == "A01" else int(fault == "D01"))
        order = ["request"] * (1 if declined else 2) + ["offer"] * offer_attempts + ["request", "payment"] + ["paid"] * 4
        require([e["page"] for e in pages] == order and "here is excalibur" in pages[-1]["text"].lower() and
                all(item_counts(e["state"]["inventory"])[BREAD] == int(e["page"] != "paid") and
                    item_counts(e["state"]["inventory"])[EXCALIBUR] == 0 for e in pages),
                "The guarded dialogue did not record the separate payment and award")

    require(len(retries) == {"T01": 1, "D01": 1, "A01": 2}.get(fault, 0) and
            len(walk_retries) == int(fault == "N02") and len(ladder_retries) == int(fault == "N01"),
            "The controller did not exercise the expected bounded retries")
    if fault == "N01":
        initial_climb = stimuli[0]
        require(initial_climb["target"] == [1746, *JEWELLER_LADDER, 1] and ladder_retries[0]["direction"] == "down" and
                initial_climb["before"]["tick"] <= ladder_retries[0]["state"]["tick"] < descents[0]["before"]["tick"],
                "The controller did not retry the withheld descent from upstairs")
    if fault == "N02":
        retry = walk_retries[0]
        require(tuple(stimuli[0]["destination"]) == BREAD_APPROACHES[0][:2] and
                audit_tile(retry["before"]) == audit_tile(retry["after"]) and
                (paired or audit_tile(retry["before"]) == tile(initial)) and
                audit_tile(doors[0]["before"]) == BREAD_APPROACHES[1],
                "A successful walk acknowledgment without movement did not lead to the alternate approach")
    if fault == "T01":
        require(all(tuple(e["target"]) == (*BREAD_DOOR, 0) for e in stimuli) and
                events.index(stimuli[0]) < events.index(retries[0]) < events.index(stimuli[1]) < events.index(doors[0]),
                "The missing door was not reacquired before the real Open")
    if fault == "I01":
        free = {"two-free": 2, "one-free": 1, "full": 0}[case["values"]["pack"]]
        require(28 - len(initial["inventory"]) == 28 - len(live["inventory"]) == free,
                "The exchange changed the number of free slots")
    offer_pages = [e for e in pages if e["page"] == "offer"]
    if fault == "D01":
        require(not stimuli[0]["success"] and stimuli[0]["reason"] == offer_pages[0]["reason"] == "stale_dialog" and
                [e["success"] for e in offer_pages] == [False, True], "The stale offer was not recovered with a guarded click")
    if fault == "A01":
        require([(e["bread"], e["swords"]) for e in stimuli] == [(1, 0), (1, 0)] and
                [e["success"] for e in offer_pages] == [True, False, True] and offer_pages[1]["reason"] == "client_rejected",
                "The ineffective and rejected offers did not lead to a single successful dispatch")
    if fault == "R01":
        award = stimuli[0]
        require((award["bread"], award["swords"]) == (0, 1) and not pages[-1]["success"] and
                pages[-1]["reason"] == award["reason"] == "timeout" and award["committed"]["tick"] <= cut["tick"],
                "The controller did not recognize the award after its result was withheld")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["first-offer-frame", "first-sword-frame"] and
                [(e["bread"], e["swords"]) for e in stimuli] == [(1, 0), (0, 1)] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                stimuli[0]["toTick"] <= offers[0]["before"]["tick"] and stimuli[1]["toTick"] <= cut["tick"],
                "The offer or handoff preceded the fresh state release")
    return {"initialComponentBits": initial_bits, "wasDeclined": declined, "alreadyRewarded": resumed,
            "breadBefore": initial_inventory[BREAD], "breadAfter": expected[BREAD], "swordBefore": initial_inventory[EXCALIBUR],
            "swordAfter": expected[EXCALIBUR], "cutAtTick": cut["tick"], "doors": doors, "doorAttempts": door_attempts,
            "crossingBack": crossing_back,
            "descents": descents, "ground": ground, "talks": talks, "beggar": beggar, "clicks": clicks,
            "recoveryClicks": recovery_clicks, "pages": pages,
            "retries": retries, "walkRetries": walk_retries, "ladderRetries": ladder_retries, "stimuli": stimuli,
            "recovered": recovered, "supplyExit": supply_exit, "funding": funding, "shops": shops,
            "bankAccess": bank_access, "travelDoors": travel_doors,
            "startingFreeSlots": 28 - len(initial["inventory"]),
            "finalFreeSlots": 28 - len(live["inventory"])}


def verify_altar_reading(events, initial, live, fault, initial_bits, *, paired=False):
    def recorded(name):
        return [event for event in events if event["name"] == name]

    handoffs = recorded("merlins-crystal-handoff")
    require([e["step"] for e in handoffs] == ["read-altar"] and events[-1] == handoffs[0],
            "The controller did not stop at the altar checkpoint")
    cut = handoffs[0]
    state = cut["evidence"]["state"]
    resumed = bool(initial_bits & ALTAR_MASK)
    saved_at_entry = paired and resumed and tile(live) == tile(initial)
    require(cut["journalStage"] == 4 and cut["evidence"]["altarId"] == ALTAR[0] and
            cut["evidence"]["words"] == f"^{ALTAR_WORDS}$" and audit_tile(state) == tile(live) and
            (saved_at_entry or tile(live) in ALTAR_APPROACHES) and state["modal"] == live["modalInterface"] == -1 and
            not state["dialog"] and not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"],
            "The altar handoff did not remain on the verified ground-floor approach with closed interfaces")
    require(live["questPoints"] == initial["questPoints"] and live["questJournal"] == initial["questJournal"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"],
            "The altar changed the journal stage, the player's life, or quest points")
    require(item_counts(live["inventory"]) == item_counts(initial["inventory"]) == item_counts(state["inventory"]) and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]),
            "The altar checkpoint changed carried or worn items")

    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    journeys = recorded("quest-travel")
    route_actions = []
    if paired and not resumed:
        require(len(journeys) == 1 and journeys[0]["outcome"] == "complete",
                "Expected one completed trip from the jeweller to the altar")
        journey = journeys[0]
        x, z, plane = audit_tile(journey["after"])
        require(audit_tile(journey["before"]) == tile(initial) and plane == 0 and
                max(abs(x - ALTAR_APPROACHES[0][0]), abs(z - ALTAR_APPROACHES[0][1])) <= 3,
                "The altar trip did not connect the jeweller and the mapped approach")
        route_events = events[:events.index(journey)]
        route_actions = [e for e in route_events if e["kind"] == "action" and e.get("outcome") == "dispatched" and
                         e["name"] in ("walkTo", "interactLoc")]
        stairs = [e for e in route_actions if e["name"] == "interactLoc" and e.get("target", {}).get("name") == "Staircase"]
        if stairs:
            require([(e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"],
                      e["parameters"]["optionIndex"], e.get("option"), audit_tile(e["before"])[2])
                     for e in stairs] == [(1722, 3175, 3420, 1, "Climb-up", 0), (1723, 3175, 3420, 1, "Climb-down", 1)],
                    "The recorded staircase route did not traverse the mapped Varrock floors in order")
        require(any(e["name"] == "walkTo" for e in route_actions) and
                all(e["name"] == "walkTo" or e in stairs or e.get("option") == "Open" and
                    e.get("target", {}).get("name") in ("Door", "Gate") and e["parameters"]["locId"] != ALTAR[0]
                    for e in route_actions), "The trip dispatched an unrelated location interaction")
        actions = [e for e in actions if e not in route_actions]
    else:
        require(not journeys, "The seeded altar checkpoint unexpectedly travelled")
    reads = [e for e in actions if e["name"] == "interactLoc"]
    clicks = [e for e in actions if e["name"] == "clickDialogOption"]
    walks = [e for e in actions if e["name"] == "walkTo"]
    journal_actions = [e for e in actions if e["name"] == "clickComponent"]
    journal_positions = [i for i, e in enumerate(events)
                         if e["name"] == "quest-journal-read" and e.get("outcome") == "complete"]
    journals = [events[i] for i in journal_positions]
    observed = recorded("merlins-crystal-binding-words-read")
    checks = recorded("merlins-crystal-altar-check")
    continues = recorded("merlins-crystal-altar-continue")
    verified = recorded("merlins-crystal-altar-verified")
    walk_retries = recorded("merlins-crystal-altar-walk-retry")
    check_retries = recorded("merlins-crystal-altar-check-retry")
    continue_retries = recorded("merlins-crystal-altar-continue-retry")
    stimuli = recorded("merlins-crystal-altar-stimulus")

    require(len(verified) == 1 and verified[0]["source"] == ("saved-journal" if resumed else "inscription") and
            verified[0]["clause"] == ALTAR_JOURNAL and journals and ALTAR_JOURNAL in journals[-1]["tail"] and
            journal_actions and all(e["parameters"]["componentId"] == int(JOURNAL) for e in journal_actions) and
            events.index(journal_actions[-1]) < journal_positions[-1] < events.index(verified[0]) < events.index(cut),
            "The final journal inspection did not confirm the memorised words before handoff")
    require(not any(e["name"] not in ("clickComponent", "closeModal", "walkTo", "interactLoc", "clickDialogOption")
                    for e in actions), "The altar checkpoint dispatched an unrelated action")
    require([e["effect"] for e in stimuli] == ALTAR_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "Missing or unexpected altar stimulus")
    require(len(walk_retries) == int(fault in ("N01", "N02")) and
            len(check_retries) == {"T01": 1, "A01": 2}.get(fault, 0) and len(continue_retries) == int(fault == "D01"),
            "The altar checkpoint did not exercise its expected recovery")
    if resumed:
        require(not (reads or clicks or walks or checks or continues or observed) and tile(initial) == tile(live),
                "A saved memorised journal should finish without approaching or checking the altar")
    else:
        require(len(reads) == len(clicks) == len(observed) == 1 and reads[0].get("option") == "Check" and
                tuple(reads[0]["parameters"][k] for k in ("locId", "x", "z", "optionIndex")) == (*ALTAR, 2) and
                clicks[0].get("option") == "Click here to continue" and
                ALTAR_WORDS in " ".join(observed[0]["text"].lower().split()) and
                any(ALTAR_JOURNAL not in e["tail"] for e in journals[:-1]) and
                events.index(reads[0]) < events.index(observed[0]) < events.index(clicks[0]) < events.index(journal_actions[-1]),
                "Expected one mapped Check, its inscription, one real Continue and a fresh journal")
        require([e["success"] for e in checks] == ([True, False, True] if fault == "A01" else [fault != "R01"]) and
                all(e["altarId"] == ALTAR[0] and e["option"] == 2 for e in checks) and
                [e["success"] for e in continues] == ([False, True] if fault == "D01" else [True]),
                "Unexpected altar Check or guarded Continue attempts")
    if fault in ("N01", "N02"):
        recovery = walk_retries[0]
        require(tuple(stimuli[0]["destination"]) == ALTAR_APPROACHES[0][:2] and
                audit_tile(recovery["before"]) == audit_tile(recovery["after"]) == tile(initial) and
                len(walks) == 1 and (walks[0]["parameters"]["x"], walks[0]["parameters"]["z"], 0) == ALTAR_APPROACHES[1] and
                audit_tile(reads[0]["before"]) == ALTAR_APPROACHES[1],
                "The controller did not verify the alternate altar approach after the failed move")
    elif paired:
        require(len(walks) <= 1 and all((e["parameters"]["x"], e["parameters"]["z"], 0) == ALTAR_APPROACHES[0]
                                       for e in walks), "The altar trip used an unexpected final approach")
    else:
        require(not walks, "The seeded altar approach unexpectedly changed")
    if fault == "T01":
        require(all(tuple(e["target"]) == (*ALTAR, 0) for e in stimuli) and
                events.index(stimuli[0]) < events.index(check_retries[0]) < events.index(stimuli[1]) < events.index(reads[0]),
                "The real Check did not wait for the mapped altar to return")
    if fault == "D01":
        require(not stimuli[0]["success"] and stimuli[0]["reason"] == continues[0]["reason"] == "stale_dialog" and
                continues[0]["pageId"] == continues[1]["pageId"],
                "The controller did not recover the current inscription after the stale guard")
    if fault == "A01":
        require(all(not e["before"]["dialog"] for e in stimuli) and checks[1]["reason"] == "client_rejected" and
                events.index(stimuli[0]) < events.index(check_retries[0]) < events.index(stimuli[1]) <
                events.index(check_retries[1]) < events.index(reads[0]),
                "The acknowledged and rejected Checks did not lead to a single real inspection")
    if fault == "R01":
        lost = stimuli[0]
        require(lost["reason"] == checks[0]["reason"] == "timeout" and lost["observed"]["dialog"] and
                lost["observed"]["tick"] <= observed[0]["state"]["tick"] and ALTAR_WORDS in lost["text"].lower(),
                "The committed inscription was not used after the Check result was withheld")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["inscription", "learned-journal"] and
                stimuli[0]["inscription"] and stimuli[1]["journalMemorised"] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                stimuli[0]["toTick"] <= clicks[0]["before"]["tick"] and stimuli[1]["toTick"] <= cut["tick"],
                "The altar continued before its inscription or journal state was refreshed")
    if fault == "Q01":
        require(item_counts(live["inventory"])[563] == 1 and item_counts(live["inventory"])[556] == 5,
                "The altar checkpoint consumed the seeded teleport runes")
    return {"alreadyMemorised": resumed, "initialComponentBits": initial_bits, "cutAtTick": cut["tick"],
            "reads": reads, "clicks": clicks, "walks": walks, "checks": checks, "continues": continues,
            "inscription": observed, "journal": journals, "verification": verified[0], "walkRetries": walk_retries,
            "checkRetries": check_retries, "continueRetries": continue_retries, "stimuli": stimuli,
            "journey": journeys[0] if journeys else None, "travelActions": route_actions}


def verify_completed_rerun(events, initial, live, fault):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["rerun-complete"], "Expected only the completed-quest handoff")
    cut = handoffs[0]
    evidence = cut["evidence"]
    state = evidence["state"]
    ready = [e for e in events if e["name"] == "quest-journal-available"]
    exits = [e for e in events if e["name"] == "script-finish"]
    require(len(ready) == len(exits) == 1 and ready[0]["outcome"] == ready[0]["status"] == exits[0]["outcome"] == "complete" and
            ready[0]["after"]["tick"] < cut["tick"] and events[-1] == exits[0] and
            events.index(ready[0]) < events.index(cut) < events.index(exits[0]),
            "The controller did not verify a fresh completed journal and exit cleanly")
    require(cut["journalStage"] == 7 and evidence["journal"] == int(JOURNAL) and
            evidence["questPoints"] == state["questPoints"] == initial["questPoints"] == live["questPoints"] == 6 and
            evidence["grail"] == initial["questJournal"].get(GRAIL_JOURNAL) == live["questJournal"].get(GRAIL_JOURNAL) == "not-started" and
            initial["questJournal"] == live["questJournal"] and live["questJournal"].get(JOURNAL) == "complete",
            "The completed journal, six quest points, or Holy Grail status changed")
    require(audit_tile(state) == tile(initial) == tile(live) and state["modal"] == live["modalInterface"] == -1 and
            not state["dialog"] and not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"], "The rerun changed position, life, or interface state")
    require(item_counts(initial["inventory"]) == item_counts(live["inventory"]) == item_counts(state["inventory"]) and
            item_counts(initial["equipment"]) == item_counts(live["equipment"]),
            "The completed rerun changed the backpack or equipped items")
    require(not any(e["kind"] == "action" or e["name"] == "merlins-crystal-rerun-action" for e in events),
            "The controller attempted an SDK action on a completed account")

    stimuli = [e for e in events if e["name"] == "merlins-crystal-rerun-stimulus"]
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["completed-journal", "post-journal-tick"] and
                all(e["scenario"] == fault and e["effect"] == "state-released" and e["status"] == "complete" and
                    e["questPoints"] == 6 and e["grail"] == "not-started" and e["heldFrames"] > 0 and
                    e["toTick"] > e["fromTick"] for e in stimuli), "The completed journal was not delayed at both cuts")
        require(events.index(stimuli[0]) < events.index(ready[0]) < events.index(stimuli[1]) < events.index(cut) and
                stimuli[0]["toTick"] == ready[0]["after"]["tick"] and stimuli[1]["toTick"] <= cut["tick"],
                "The completed rerun acted before fresh journal state reached the controller")
    else:
        require(not stimuli, "Unexpected timing stimulus on the completed account")
    return {"initialQuestPoints": initial["questPoints"], "finalQuestPoints": live["questPoints"],
            "journal": live["questJournal"][JOURNAL], "grail": live["questJournal"][GRAIL_JOURNAL],
            "initialTile": tile(initial), "finalTile": tile(live), "actions": 0,
            "journalReadyTick": ready[0]["after"]["tick"], "cutAtTick": cut["tick"], "stimuli": stimuli}


def verify_bat_bones(events, initial, live, fault, *, from_prior_handoff=False):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["collect-bat-bones"] and events[-1] == handoffs[0],
            "Expected the controller to stop at the bat-bones handoff")
    cut = handoffs[0]
    require(audit_tile(cut["evidence"]["state"]) == tile(live) and cut["evidence"]["itemId"] == BAT_BONES and
            not live["dialog"]["isOpen"] and live["modalInterface"] == -1, "The observed bat-bones checkpoint changed")
    require(cut["journalStage"] == 4 and live["questPoints"] == initial["questPoints"] and
            live["questJournal"].get(GRAIL_JOURNAL) == initial["questJournal"].get(GRAIL_JOURNAL) and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"],
            "Collection changed the journal, quest points, or player life")
    inventory = item_counts(initial["inventory"])
    equipment = item_counts(initial["equipment"])
    already_carried = inventory[BAT_BONES] > 0
    actions = [e for e in events if e.get("kind") == "action" and e.get("outcome") == "dispatched"]
    attacks = [e for e in actions if e["name"] == "interactNpc" and e.get("option") == "Attack"]
    pickups = [e for e in actions if e["name"] == "pickupItem"]
    targets = [e for e in events if e["name"] == "merlins-crystal-bat-target"]
    redirects = [e for e in events if e["name"] == "merlins-crystal-bat-redirect"]
    defeats = [e for e in events if e["name"] == "combat-defeat-observed" and e.get("targetId") == BAT_TYPE]
    observations = [e for e in events if e["name"] == "merlins-crystal-bat-pickup"]
    retry = [e for e in events if e["name"] == "merlins-crystal-bat-approach-retry"]
    arrives = [e for e in events if e["name"] == "merlins-crystal-bat-approach"]
    journal_retries = [e for e in events if e["name"] == "merlins-crystal-bat-journal-retry"]
    require(len(journal_retries) <= 1 and all(audit_tile(e["after"]) == (2752, 3424, 0) and
            not e["after"]["player"]["inCombat"] and any(read["name"] == "quest-journal-read" and read["outcome"] == "complete"
            for read in events[events.index(e) + 1:]) for e in journal_retries),
            "The interrupted journal read did not recover at the safe tile")
    require(not any((e.get("target") or {}).get("id") in (250, 251, 562) for e in actions),
            "The controller dispatched an interaction for a different quest checkpoint")
    if already_carried:
        require(not attacks and not pickups and not targets and not redirects and not defeats and not observations and
                not any(e["name"] == "walkTo" for e in actions) and tile(initial) == tile(live),
                "An already-stocked backpack caused a second collection")
    else:
        require(targets and len(defeats) == len(pickups) == 1 and attacks,
                "Expected a Giant bat target, one defeat, and one real pickup")
        defeated, picked = defeats[0], pickups[0]
        indexes = [e["index"] for e in targets]
        require(all(e["id"] == BAT_TYPE for e in targets) and defeated["targetIndex"] == indexes[-1] and
                all(e["target"]["id"] == BAT_TYPE and e["parameters"]["npcIndex"] in indexes for e in attacks),
                "The attack and confirmed defeat did not match the selected Giant bat")
        require([(e["from"], e["to"]) for e in redirects] == list(zip(indexes, indexes[1:])) and
                all(e["hit"]["tick"] <= e["state"]["tick"] <= e["hit"]["tick"] + 10 and
                    e["to"] == (e["hit"]["sourceIndex"] if e["hit"]["type"] == "damage_taken" else e["hit"]["targetIndex"])
                    for e in redirects), "A target switch had no verified combat observation")
        require(picked["parameters"]["itemId"] == BAT_BONES and
                [(e["itemId"], e["x"], e["z"]) for e in observations] ==
                [(BAT_BONES, picked["parameters"]["x"], picked["parameters"]["z"])] * (3 if fault == "A01" else 1) and
                defeated["tick"] <= picked["before"]["tick"] <= observations[-1]["state"]["tick"] <= cut["tick"] and
                observations[-1]["acquired"], "The controller did not pick up the verified defeat's bone drop")
        inventory[BAT_BONES] += 1

    bank = [e for e in events if e["name"] == "merlins-crystal-bat-bank-space"]
    if len(initial["inventory"]) == 28 and not already_carried:
        require(fault == "I01" and len(bank) == 1 and bank[0]["before"] == 28 and bank[0]["after"] == 27 and
                len(bank[0]["banked"]) == 1 and bank[0]["banked"][0]["id"] in (1947, 1965) and
                bank[0]["banked"][0]["count"] == 1, "The full pack did not bank one unprotected filler")
        inventory[bank[0]["banked"][0]["id"]] -= 1
    else:
        require(not bank, "The controller visited the bank despite available backpack space")
    weapons = [e for e in events if e["name"] == "merlins-crystal-bat-weapon"]
    if fault == "I02":
        require([e["itemId"] for e in weapons] == [1424] and
                weapons[0]["state"]["tick"] <= attacks[0]["before"]["tick"], "The available steel mace was not equipped before combat")
        inventory[1424] -= 1
        equipment[1424] += 1
    else:
        require(not weapons, "Collection unexpectedly equipped a backup weapon")

    meals = {e["operationId"]: e for e in events if e["name"] == "quest-combat-eat" and e["kind"] == "intent"}
    eaten = [e for e in events if e["name"] == "quest-combat-eat" and e["kind"] == "result" and e["outcome"] == "complete"]
    healing = []
    for event in eaten:
        meal = meals[event["operationId"]]
        require(meal["parameters"]["food"] == "Lobster", "Combat consumed a protected item instead of a lobster")
        inventory[379] -= 1
        healing.append({"food": "Lobster", "before": meal["before"], "after": event["after"]})
    if fault == "C01":
        loadout = next(e for e in events if e["name"] == "quest-combat-loadout" and e["boss"] == "Giant bat")
        starting_hp = initial["player"]["hp"]
        first_attack = attacks[0]["before"]
        # A preceding checkpoint can change the seeded 12 HP before collection starts.
        maximum_health = loadout["maximumHealth"]
        heal_threshold = min(maximum_health - 3, max(loadout["reserve"] + 4, (55 * maximum_health + 99) // 100))
        starts_low = 0 < starting_hp <= heal_threshold if from_prior_handoff else starting_hp == 12
        require(starts_low and healing and
                healing[0]["before"]["player"]["hp"] <= starting_hp < healing[0]["after"]["player"]["hp"] and
                healing[0]["after"]["tick"] <= first_attack["tick"] and
                first_attack["player"]["hp"] > max(starting_hp, loadout["reserve"]),
                "Low-health collection did not recover with food before the first attack")
    require(item_counts(live["inventory"]) == inventory and item_counts(live["equipment"]) == equipment and
            item_counts(cut["evidence"]["state"]["inventory"]) == inventory, "Collection changed the pack beyond verified transfers")

    stimuli = [e for e in events if e["name"] == "merlins-crystal-bat-stimulus"]
    require([e["effect"] for e in stimuli] == BAT_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "Missing or unexpected bat-bones stimulus")
    if fault in ("N01", "N02"):
        require(len(retry) == len(arrives) == 1 and tuple(stimuli[0]["destination"]) == BAT_APPROACHES[0] and
                audit_tile(retry[0]["before"]) == audit_tile(retry[0]["after"]) == audit_tile(stimuli[0]["before"]) and
                audit_tile(arrives[0]["landed"]) == BAT_APPROACHES[1] and
                arrives[0]["landed"]["tick"] <= attacks[0]["before"]["tick"],
                "The route dispatched combat without verifying the alternate approach")
    if fault == "T01":
        hidden, visible = stimuli
        waits = [e for e in events if e["name"] == "merlins-crystal-bat-wait"]
        require(waits and set(hidden["targets"]) & set(visible["targets"]) and
                hidden["state"]["tick"] <= waits[0]["state"]["tick"] < visible["state"]["tick"] <= attacks[0]["before"]["tick"],
                "The controller did not wait for the Giant bats to return to the live roster")
    if fault == "A01":
        require([e["carried"] for e in stimuli] == [0, 0] and
                [e["acquired"] for e in observations] == [False, False, True] and
                [e["success"] for e in observations] == [False, False, True],
                "The controller did not reconcile the two ineffective pickup responses")
    if fault == "R01":
        require(stimuli[0]["carried"] == inventory[BAT_BONES] == 1 and
                stimuli[0]["received"]["tick"] <= cut["tick"] and not observations[0]["success"] and observations[0]["acquired"],
                "The controller did not accept the committed pickup after the missing result")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["before-combat", "after-pickup"] and
                [e["carried"] for e in stimuli] == [0, 1] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                stimuli[0]["toTick"] <= attacks[0]["before"]["tick"] and stimuli[1]["toTick"] <= cut["tick"],
                "Collection did not verify fresh state after both observation holds")
    return {"alreadyCarried": already_carried, "boneCount": inventory[BAT_BONES], "cutAtTick": cut["tick"],
            "targets": targets, "defeats": defeats, "attacks": attacks, "pickups": pickups, "observations": observations,
            "approaches": arrives, "approachRetries": retry, "redirects": redirects, "stimuli": stimuli, "bank": bank,
            "startingFreeSlots": 28 - len(initial["inventory"]), "finalFreeSlots": 28 - len(live["inventory"]),
            "weapons": weapons, "healing": healing, "journalRetries": journal_retries}


def verify_outbound_boarding(events, initial, live, fault, seeded_destination, *, paired=False):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["board-outbound"] and handoffs[0] == events[-1],
            "Expected only the outbound boarding handoff at the stop boundary")
    handoff = handoffs[0]
    require(audit_tile(handoff["evidence"]["state"]) == tile(live) == CRATE_INTERIOR,
            "The outbound crate interior was not observed")
    require(not live["player"]["isDead"] and live["player"]["lifeId"] == initial["player"]["lifeId"] and
            live["player"]["respawnCount"] == initial["player"]["respawnCount"],
            "Boarding changed the player's life")
    require(live["questPoints"] == initial["questPoints"] and
            live["questJournal"].get(GRAIL_JOURNAL) == initial["questJournal"].get(GRAIL_JOURNAL),
            "Boarding changed quest points or the Holy Grail journal")
    require(item_counts(live["equipment"]) == item_counts(initial["equipment"]), "Boarding changed equipment")

    actions = [e for e in events if e.get("kind") == "action" and e.get("outcome") == "dispatched"]
    require(not any(e["name"] in ("talkToNpc", "interactNpc", "attackNpc", "spellOnNpc", "castSpellOnNpc") for e in actions),
            "Boarding dispatched an NPC interaction")
    locations = [e for e in actions if e["name"] == "interactLoc"]
    crate_actions = [e for e in locations if e["parameters"]["locId"] == 63]
    require([e["parameters"] for e in crate_actions] ==
            [{"locId": 63, "x": OUTBOUND_CRATE[0], "z": OUTBOUND_CRATE[1], "optionIndex": 2}],
            "Expected one real Hide-in dispatch at the outbound crate")
    hide = crate_actions[0]
    first_approach = CATHERBY_LANDING if paired else tile(initial)
    trip = None
    if paired:
        trip = next((e for e in events[:events.index(hide)] if e["name"] == "quest-travel" and e["outcome"] == "complete" and
                     audit_tile(e["before"]) == tile(initial) and audit_tile(e["after"]) == first_approach), None)
        require(tile(initial)[2] == 1 and trip is not None and
                (trip["destination"]["x"], trip["destination"]["z"], trip["destination"]["level"]) == first_approach,
                "The controller did not verify travel from Lancelot's upstairs handoff to the Catherby pier")
        require(all(events.index(e) < events.index(trip) for e in locations if e is not hide),
                "The controller used another scenery interaction after reaching the pier")
    else:
        require(first_approach in OUTBOUND_APPROACHES and locations == crate_actions,
                "The standalone fixture did not board directly from a mapped approach")
    dispatched_from = audit_tile(hide["before"])
    expected_approach = first_approach
    if fault in ("N01", "N02", "T01"):
        expected_approach = OUTBOUND_APPROACHES[1 - OUTBOUND_APPROACHES.index(first_approach)]
    require(dispatched_from == expected_approach, "Hide-in dispatched from the wrong approach")
    dialogue = [e for e in actions if e["name"] == "clickDialogOption"]
    require([e.get("option") for e in dialogue] == ["Click here to continue", "Yes.", "Click here to continue"],
            "Expected one boarding dialogue sequence")
    require(all(audit_tile(e["before"]) in OUTBOUND_APPROACHES for e in dialogue),
            "A dialogue action advanced the voyage")

    heals = [e for e in events if e["name"] == "merlins-crystal-keep-healed"]
    expected_inventory = item_counts(initial["inventory"])
    if fault == "C01":
        require(len(heals) == 1 and heals[0]["foodId"] == 379 and
                heals[0]["before"] == initial["player"]["hp"] == 12 and heals[0]["after"] == 24 and
                events.index(heals[0]) < events.index(hide) and live["player"]["hp"] >= 24,
                "The player did not recover from 12 to 24 HP with one lobster before boarding")
        expected_inventory[379] -= 1
    else:
        require(not heals, "Boarding consumed food in a full-health fixture")
    require(item_counts(live["inventory"]) == expected_inventory, "Boarding changed inventory beyond verified healing")

    pages = [e for e in events if e["name"] == "merlins-crystal-outbound-page"]
    requests = [e for e in events if e["name"] == "merlins-crystal-outbound-hide"]
    retries = [e for e in events if e["name"] == "merlins-crystal-outbound-retry"]
    expected_pages = ["description", "choice", "boarding"]
    if fault in ("D01", "A01"):
        expected_pages[1:1] = ["choice"] * (1 if fault == "D01" else 2)
    require([e["page"] for e in pages] == expected_pages, "Unexpected guarded boarding page sequence")
    require(len(requests) == 1 + int(fault in ("N01", "N02", "T01")) and requests[-1]["success"],
            "Unexpected number or result of Hide-in requests")
    require(not any(e["name"] in ("merlins-crystal-land-keep", "merlins-crystal-outbound-voyage") for e in events),
            "The controller advanced to the landing stage")
    stimuli = [e for e in events if e["name"] == "merlins-crystal-outbound-stimulus"]
    require([e["effect"] for e in stimuli] == BOARDING_STIMULI.get(fault, []) and
            all(e["scenario"] == fault for e in stimuli), "Missing or unexpected outbound boarding stimulus")
    if fault in ("N01", "N02", "T01"):
        require(audit_tile(stimuli[0]["before"]) == first_approach and len(retries) == 1,
                "The first Hide-in fixture did not lead to a retry")
        if fault == "T01":
            require(audit_tile(stimuli[1]["before"]) == expected_approach,
                    "The crate response was not restored at the other approach")
    if fault == "D01":
        require(stimuli[0]["reason"] == pages[1].get("reason") == "stale_dialog" and len(retries) == 1,
                "The expired Yes was not rejected and retried")
    if fault == "A01":
        require([e["success"] for e in pages if e["page"] == "choice"] == [True, False, True] and
                pages[2].get("reason") == "client_rejected" and len(retries) == 2,
                "The controller did not reconcile the two ineffective choice responses")
    if fault == "R01":
        require(seeded_destination == KEEP_DESTINATION and audit_tile(stimuli[0]["boarded"]) == CRATE_INTERIOR and
                not pages[-1]["success"] and pages[-1].get("reason") == "timeout" and not retries,
                "The player did not board before the timeout or the controller repeated boarding")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["before-hide-in", "after-boarding-continue"] and
                [audit_tile(e["state"]) for e in stimuli] == [CATHERBY_LANDING, CRATE_INTERIOR] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                stimuli[0]["toTick"] <= hide["before"]["tick"] and stimuli[1]["toTick"] <= handoff["tick"],
                "The fixture missed a timing hold or boarding advanced during a hold")
    if fault == "Q01":
        require(events[-1] == handoff, "The controller continued after the interior handoff")

    proof = {"interior": CRATE_INTERIOR, "seededDestination": seeded_destination, "cutAtTick": handoff["tick"],
             "hide": hide, "dialogue": dialogue, "pages": pages, "requests": requests,
             "retries": retries, "healing": heals, "stimuli": stimuli}
    if trip is not None:
        proof.update(pierTravel=trip, travelInteractions=[e for e in locations if e is not hide])
    return proof


def verify_keep_landing(events, initial, live, fault, *, paired=False, interrupt_voyage=False):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["land-keep"] and handoffs[0] == events[-1] and
            handoffs[0]["journalStage"] == 3, "Expected the journal 3 Keep landing at the stop boundary")
    require(audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) == KEEP_LANDING,
            "The controller and game state must both show the exact Keep landing")
    require(not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"] and live["modalInterface"] == -1,
            "The crate dialogue is still open")
    require(live["questPoints"] == initial["questPoints"] and live["questJournal"] == initial["questJournal"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"],
            "The crate scene changed the journal, quest points, or player life")
    for field in ("inventory", "equipment"):
        require(item_counts(live[field]) == item_counts(initial[field]), f"The crate scene changed {field}")

    actions = [e for e in events if e.get("kind") == "action" and e.get("outcome") == "dispatched"]
    operations = [e for e in actions if e["name"] == "interactLoc"]
    walls = [e for e in operations if e["parameters"]["locId"] == 65 and e["parameters"]["optionIndex"] == 1]
    boards = [e for e in operations if e["parameters"]["locId"] == 63 and e["parameters"]["optionIndex"] == 2]
    returned = [e for e in events if e["name"] == "merlins-crystal-returned-to-catherby"]
    reboarded = [e for e in events if e["name"] == "merlins-crystal-reboarded-outbound"]
    recovered_voyage = fault == "R01" and (not paired or interrupt_voyage)
    already_landed = tile(initial) == KEEP_LANDING
    require(len(walls) == int(not already_landed and (not paired or interrupt_voyage)) and
            len(boards) == int(recovered_voyage) and len(operations) == len(walls) + len(boards),
            "Unexpected wall, boarding, or scenery dispatch during landing")
    require(not any(e["name"] in ("talkToNpc", "interactNpc", "attackNpc") for e in actions),
            "The controller interacted with an NPC during the voyage")
    if paired:
        require(tile(initial) == CRATE_INTERIOR and initial["dialog"]["isOpen"],
                "The pair did not carry the open voyage dialogue into the landing step")

    proceed, yes = "Click here to continue", "Yes."
    voyage = [proceed] * 19 + [yes, proceed]
    choices = [e for e in actions if e["name"] == "clickDialogOption"]
    if recovered_voyage:
        require([audit_tile(e["state"]) for e in returned] == [CATHERBY_LANDING] and
                [audit_tile(e["state"]) for e in reboarded] == [CRATE_INTERIOR] and
                events.index(walls[0]) < events.index(returned[0]) < events.index(boards[0]) < events.index(reboarded[0]),
                "The interrupted trip did not exit to Catherby and reboard once")
        expected_choices = [yes, proceed, proceed, yes, proceed] + voyage
    else:
        require(not returned and not reboarded, "A normal voyage returned to Catherby or reboarded")
        expected_choices = [] if already_landed else voyage if paired else [yes, proceed]
    require([e["option"] for e in choices] == expected_choices, "Unexpected voyage or exit dialogue sequence")

    stimuli = [e for e in events if e["name"] == "merlins-crystal-landing-stimulus"]
    expected_effects = LANDING_STIMULI.get(fault, [])
    if fault == "R01" and paired:
        expected_effects = ["voyage-interrupted" if interrupt_voyage else "keep-landing-before-acknowledgment"]
    require([e["effect"] for e in stimuli] == expected_effects and all(e["scenario"] == fault for e in stimuli),
            f"Missing or unexpected {fault} landing evidence")
    if interrupt_voyage:
        cut = stimuli[0]
        require(audit_tile(cut["before"]) == audit_tile(cut["after"]) == CRATE_INTERIOR and
                cut["before"]["dialog"] is True and cut["after"]["dialog"] is False and
                cut["before"]["tick"] < cut["after"]["tick"] <= walls[0]["before"]["tick"],
                "The live voyage did not close in the crate before Climb-out")
    elif fault == "R01" and paired:
        effect = stimuli[0]
        require(audit_tile(effect["before"]) == CRATE_INTERIOR and audit_tile(effect["landed"]) == KEEP_LANDING and
                choices[-1]["before"]["tick"] == effect["before"]["tick"] < effect["landed"]["tick"] <= handoffs[0]["tick"],
                "The Keep landing was not observed before the final Continue timeout")
    if fault == "D01":
        require(stimuli[0]["reason"] == "stale_dialog" and not stimuli[0]["success"], "The stale exit choice was not rejected")
    if fault == "R02":
        require([e["phase"] for e in stimuli] == ["before-voyage" if paired else "before-wall", "after-final-continue"] and
                all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                [audit_tile(e["state"]) for e in stimuli] == [CRATE_INTERIOR, KEEP_LANDING] and
                stimuli[0]["toTick"] <= (choices[0] if paired else walls[0])["before"]["tick"] and
                stimuli[1]["toTick"] <= handoffs[0]["tick"], "The voyage did not recover from held frames at both cuts")

    return {"landing": KEEP_LANDING, "cutAtTick": handoffs[0]["tick"], "wall": walls, "dialogue": choices,
            "reboard": boards, "returned": returned, "reboarded": reboarded, "stimuli": stimuli,
            "seededDestination": CATHERBY_DESTINATION if recovered_voyage or paired else KEEP_DESTINATION,
            "validExitChoices": sum(e["option"] == yes for e in choices) - int(recovered_voyage)}

def verify_mordred_arrival(events, initial, live, fault, *, journal_combat=False):
    handoffs = [e for e in events if e.get("name") == "merlins-crystal-handoff" and e.get("step") == "reach-mordred"]
    require(len(handoffs) == 1 and handoffs[0] == events[-1] and handoffs[0]["journalStage"] == 3 and
            audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) == MORDRED_ROOM,
            "Expected one handoff on the exact tile in Sir Mordred's room")
    require(any(npc["id"] == 247 for npc in live["nearbyNpcs"]), "Sir Mordred is missing from the seeded room")
    require(live["questJournal"] == initial["questJournal"] and live["questPoints"] == initial["questPoints"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"],
            "The route changed the journal, quest points, or player life")
    require(item_counts(live["equipment"]) == item_counts(initial["equipment"]), "The route changed equipment")
    require(not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"] and live["modalInterface"] == -1,
            "An interface remains open")
    require(not any(e.get("kind") == "action" and e["name"] in ("interactNpc", "attackNpc", "castSpellOnNpc")
                    for e in events), "The controller interacted with an NPC")

    climbs = [e for e in events if e["name"] == "merlins-crystal-keep-stairs-climbed"]
    start_plane = tile(initial)[2]
    require([e["fromPlane"] for e in climbs] == list(range(start_plane, 2)), "Keep floors were skipped or repeated")
    require([audit_tile(e["state"]) for e in climbs] == list(KEEP_STAIR_LANDINGS[start_plane:]),
            "An intermediate staircase landing was incorrect")
    actions = [e for e in events if e["name"] == "interactLoc" and e.get("outcome") == "dispatched"
               and e["parameters"].get("locId") == 1722]
    dispatches = [(e["parameters"]["x"], e["parameters"]["z"], e["parameters"]["optionIndex"]) for e in actions]
    expected = [(x, z, 1) for x, z in KEEP_STAIR_TILES[start_plane:]]
    require(dispatches == expected, "The controller clicked the wrong staircase or repeated a successful climb")
    require(all(audit_tile(e["before"])[2] == plane and audit_tile(e["before"])[1] == z - 1
                for e, plane, (_, z, _) in zip(actions, range(start_plane, 2), expected)),
            "A climb was dispatched from the wrong floor or approach")

    heals = [e for e in events if e["name"] == "merlins-crystal-keep-healed"]
    expected_inventory = item_counts(initial["inventory"])
    for heal in heals:
        expected_inventory[heal["foodId"]] -= 1
    require(item_counts(live["inventory"]) == expected_inventory, "Inventory changed beyond observed healing")

    proof = {"landing": MORDRED_ROOM, "cutAtTick": handoffs[0]["tick"],
             "climbs": [audit_tile(e["state"]) for e in climbs], "dispatches": dispatches,
             "climbActions": [{"before": e["before"], "landed": climb["state"]} for e, climb in zip(actions, climbs)]}
    if heals:
        proof["healing"] = heals
    if fault == "C01":
        require(initial["player"]["hp"] == 12 and bool(heals) and heals[0]["before"] <= 12 and
                all(heal["after"] > heal["before"] for heal in heals),
                "The low-health fixture did not observe food consumption and healing")
        first_move = next(e for e in events if e.get("outcome") == "dispatched" and e["name"] in ("walkTo", "interactLoc"))
        require(events.index(heals[0]) < events.index(first_move), "The controller moved before healing")
    elif journal_combat:
        withheld = [e for e in events if e["name"] == "merlins-crystal-mordred-stimulus"]
        retreats = [e for e in events if e["name"] == "merlins-crystal-keep-journal-retry"]
        reads = [e for e in events if e["name"] == "quest-journal-read"]
        require(len(withheld) == len(retreats) == 1 and [e["outcome"] for e in reads] == ["failed", "complete"],
                "The knight encounter did not lead to a failed read, retreat and successful journal retry")
        stimulus, retreat = withheld[0], retreats[0]
        require(stimulus["effect"] == "journal-withheld-during-knight-combat" and stimulus["scenario"] == fault and
                stimulus["before"]["player"]["inCombat"] and stimulus["hit"]["type"] == "damage_taken" and
                audit_tile(retreat["after"]) == KEEP_STAIR_LANDINGS[1] and not retreat["after"]["player"]["inCombat"] and
                events.index(stimulus) < events.index(reads[0]) < events.index(actions[0]) < events.index(climbs[0]) <
                events.index(retreat) < events.index(reads[1]) < events.index(handoffs[0]),
                "The controller did not reread the journal on the upper landing before reaching Mordred's room")
        proof.update(stimuli=withheld, journalRetreat=retreat)
    elif fault in MORDRED_STIMULI:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-mordred-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == MORDRED_STIMULI[fault], f"Missing or unexpected {fault} evidence")
        if fault == "N01":
            x, z = KEEP_STAIR_TILES[start_plane]
            require(audit_tile(stimuli[0]["before"]) == (x, z - 1, start_plane) and
                    audit_tile(actions[0]["before"]) == (x + 1, z - 1, start_plane),
                    "The alternate south approach was not used")
        if fault == "R01":
            require(audit_tile(stimuli[0]["landed"]) == KEEP_STAIR_LANDINGS[0],
                    "The first climb did not land before the acknowledgment was withheld")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["before-approach", "after-second-climb"],
                    "World-state frames were not held at both stair cuts")
            require(all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli),
                    "The controller did not recover from a frozen world state")
            require([audit_tile(e["state"]) for e in stimuli] == [KEEP_LANDING, KEEP_STAIR_LANDINGS[1]],
                    "The game was on unexpected tiles when state frames were released")
        proof["stimuli"] = stimuli
    return proof


def in_mordred_room(state):
    x, z, plane = tile(state)
    return plane == 2 and 2765 <= x <= 2774 and 3396 <= z <= 3404


def mordred_attacks(events):
    return [e for e in events if e["name"] == "interactNpc" and e["parameters"]["optionIndex"] == 2]


def verify_fight_block(events, initial, live, code):
    blocks = [e for e in events if e["name"] == MORDRED_BLOCK and e.get("outcome") == "blocked"]
    require(code == 1 and len(blocks) == 1 and not mordred_attacks(events),
            "The ineligible character did not stop before attacking")
    require(tile(live) == tile(initial) and live["questJournal"].get(JOURNAL) == "in-progress",
            "The prerequisite block moved the player or changed the journal")
    for field in ("inventory", "equipment"):
        require(item_counts(live[field]) == item_counts(initial[field]), f"The block changed {field}")
    require(not live["player"]["isDead"] and live["player"]["lifeId"] == initial["player"]["lifeId"]
            and live["player"]["hp"] == initial["player"]["hp"], "The blocked character lost health or life")
    proof = {"block": blocks[0], "tile": tile(live), "hitpoints": live["player"]["hp"], "attacks": 0}
    return {"outcome": "block", "reason": MORDRED_BLOCK, "checks": {"protected-state": proof}, "faults": {"C01": proof}}


def verify_mordred_fight(events, initial, live, scenario):
    handoff = events[-1]
    require(handoff["name"] == "merlins-crystal-handoff" and handoff["step"] == "spare-mordred" and
            handoff["journalStage"] == 4 and audit_tile(handoff["evidence"]["state"]) == tile(live),
            "The controller did not stop at the observed journal 4 handoff")
    attacks = [event for event in mordred_attacks(events) if event.get("outcome") == "dispatched"]
    require(bool(attacks) and all(e.get("target", {}).get("id") == 247 and audit_tile(e["before"])[2] == 2 for e in attacks),
            "Combat did not target Sir Mordred on plane 2")
    damage = [e for e in events if e["name"] == "quest-combat-damage" and e.get("outcome") == "verified"
              and e.get("target") == "Sir Mordred"]
    require(bool(damage), "No verified damage to Sir Mordred")
    arrivals = [e for e in events if e["name"] == "merlins-crystal-morgan-arrived"]
    require(len(arrivals) == (2 if scenario == "decline" else 1), "Unexpected number of Morgan offers")
    choice_actions = [e for e in events if e["name"] == "clickDialogOption" and e.get("outcome") == "dispatched"
                      and e.get("option") != "Click here to continue"]
    choices = [e["option"] for e in choice_actions]
    require(choices == (["Ok then."] if scenario == "decline" else []) + [MORGAN_ASK, MORGAN_DONE],
            "Morgan's dialogue dispatched an unexpected choice")
    journal_reads = [e for e in events if e["name"] == "quest-journal-read" and e.get("component") == int(JOURNAL)]
    require(journal_reads and journal_reads[-1]["outcome"] == "complete" and
            journal_reads[-1]["status"] == journal_status(4) and
            events.index(attacks[0]) < events.index(damage[0]) < events.index(arrivals[0]) and
            events.index(arrivals[-1]) < events.index(choice_actions[-2]) < events.index(journal_reads[-1]),
            "The verified fight, Morgan choices and journal advance were not observed in order")
    require(in_mordred_room(live) and not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"] and
            live["modalInterface"] == -1,
            "The controller did not stop in Mordred's room with the scene closed")
    require(live["questPoints"] == initial["questPoints"] and not live["player"]["isDead"]
            and live["player"]["lifeId"] == initial["player"]["lifeId"], "The fight changed quest points or player life")
    require(item_counts(live["inventory"])[2309] == item_counts(initial["inventory"])[2309],
            "The fight consumed the bread reserved for the quest")
    require(not any(e["name"] == "merlins-crystal-handoff" and e.get("step") in ("leave-keep-door", "board-return")
                    for e in events), "A later quest stage ran")

    proof = {"attacks": len(attacks), "firstAttackTick": attacks[0]["before"]["tick"], "damage": damage,
             "choices": choices, "choiceTicks": [event["before"]["tick"] for event in choice_actions],
             "offers": len(arrivals), "offerTicks": [event["state"]["tick"] for event in arrivals],
             "journalRead": journal_reads[-1], "room": tile(live), "cutAtTick": handoff["tick"]}
    proof["repositions"] = [event for event in events if event["name"] == "merlins-crystal-mordred-reposition"]
    if scenario == "I02":
        weapons = [e for e in events if e["name"] == "merlins-crystal-mordred-weapon"]
        require(not any(i["slot"] == 3 for i in initial["equipment"]) and len(weapons) == 1 and weapons[0]["id"] == 1424
                and events.index(weapons[0]) < events.index(attacks[0])
                and any(i["slot"] == 3 and i["id"] == 1424 for i in live["equipment"])
                and item_counts(live["equipment"]) == item_counts(initial["equipment"]) + Counter({1424: 1})
                and item_counts(initial["inventory"])[1424] == item_counts(live["inventory"])[1424] + 1,
                "The carried steel mace was not equipped before attacking")
        proof["equippedBackup"] = weapons[0]["id"]
        proof["equippedTick"] = weapons[0]["state"]["tick"]
    else:
        require(item_counts(live["equipment"]) == item_counts(initial["equipment"]), "Combat changed equipment")
    if scenario == "C01":
        heals = [e for e in events if e["name"] == "merlins-crystal-keep-healed"]
        require(initial["player"]["hp"] == 12 and bool(heals) and heals[0]["before"] == 12
                and heals[0]["after"] > 12 and events.index(heals[0]) < events.index(attacks[0]),
                "The low-health fixture did not heal before attacking")
        proof["healing"] = heals[0]
    if scenario in FIGHT_STIMULI:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-fight-stimulus" and e["scenario"] == scenario]
        require([e["effect"] for e in stimuli] == FIGHT_STIMULI[scenario], f"Missing or unexpected {scenario} evidence")
        if scenario in ("D01", "R02"):
            phases = ["morgan-offer"] if scenario == "D01" else ["before-fight", "morgan-offer"]
            require([e["phase"] for e in stimuli] == phases and stimuli[-1]["morganVisible"] and
                    all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli),
                    "The fight did not recover from delayed Morgan or game state updates")
        if scenario == "decline":
            retries = [e for e in events if e["name"] == "merlins-crystal-morgan-retry"]
            released = [e for e in events if e["name"] == "merlins-crystal-mordred-released"]
            require(stimuli[0]["success"] and stimuli[0]["requested"] == MORGAN_ASK and len(retries) == 1
                    and retries[0]["journalStage"] == 3 and len(released) == 1
                    and events.index(retries[0]) < events.index(released[0]) < events.index(arrivals[1]),
                    "The spare-only interruption did not preserve journal 3 and release Mordred for a retry")
            proof["steppedBackTo"] = released[0]["steppedTo"]
        if scenario == "R01":
            require(stimuli[0]["stage"] == 4 and stimuli[0]["toTick"] > stimuli[0]["fromTick"],
                    "Journal 4 was not held before acknowledgment")
        proof["stimuli"] = stimuli
    return proof


def verify_keep_exit(events, initial, live, fault):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["leave-keep-door"], "Expected only the Keep door exit handoff")
    destination = tile(live)
    require(destination in KEEP_EXIT_TILES and audit_tile(handoffs[0]["evidence"]["state"]) == destination,
            "Expected an observed landing outside the west door")
    require(not live["dialog"]["isOpen"] and live["modalInterface"] == -1, "An interface remains open")
    require(not live["player"]["isDead"] and live["player"]["respawnCount"] == initial["player"]["respawnCount"],
            "The player died during the Keep exit")
    require(live["questPoints"] == initial["questPoints"], "The Keep exit changed quest points")
    recovery = [e for e in events if e["name"] == "merlins-crystal-keep-journal-retry"]
    start_plane = tile(initial)[2]
    inventory = item_counts(initial["inventory"])
    ascents = []
    if recovery:
        require(len(recovery) == 1 and start_plane < 2 and
                recovery[0]["before"]["player"]["inCombat"] and not recovery[0]["after"]["player"]["inCombat"] and
                audit_tile(recovery[0]["after"]) == KEEP_STAIR_LANDINGS[1], "The journal recovery did not escape Keep combat")
        prefix = events[:events.index(recovery[0])]
        climbs = [e for e in prefix if e["name"] == "merlins-crystal-keep-stairs-climbed"]
        require([audit_tile(e["state"]) for e in climbs] == list(KEEP_STAIR_LANDINGS[start_plane:]),
                "The journal recovery skipped an upstairs landing")
        climbed = [e for e in prefix if e["name"] == "interactLoc" and e.get("outcome") == "dispatched"
                   and e["parameters"]["locId"] == 1722]
        require(len(climbed) == 2 - start_plane, "The journal recovery repeated or skipped a stair dispatch")
        for plane, action in zip(range(start_plane, 2), climbed):
            x, z = KEEP_STAIR_TILES[plane]
            approach = audit_tile(action["before"])
            require(approach in ((x, z - 1, plane), (x + 1, z - 1, plane)),
                    "The journal recovery used an unexpected stair approach")
            ascents.append((1722, x, z, 1, approach))
        reread = events[events.index(recovery[0]) + 1:events.index(handoffs[0])]
        require(any(e["name"] == "quest-journal-read" and e.get("outcome") == "complete" for e in reread),
                "The controller did not reread the journal after combat")
        for e in prefix:
            if e["name"] == "merlins-crystal-keep-healed":
                inventory[e["foodId"]] -= 1
        start_plane = 2
    require(item_counts(live["inventory"]) == inventory and item_counts(live["equipment"]) == item_counts(initial["equipment"]),
            "The Keep exit changed supplies beyond verified recovery meals or changed equipment")

    planes = list(range(start_plane, 0, -1))
    descents = [e for e in events if e["name"] == "merlins-crystal-keep-stairs-descended"]
    require([(e["fromPlane"], e["id"], audit_tile(e["state"])) for e in descents] ==
            [(plane, 1723, KEEP_DESCENT[plane][2]) for plane in planes], "Staircase landings were skipped or repeated")
    actions = [e for e in events if e["kind"] == "action" and e["outcome"] == "dispatched"]
    require(not any(e["name"] in ("interactNpc", "attackNpc", "castSpellOnNpc") for e in actions),
            "The controller interacted with an NPC during the exit")
    interactions = [e for e in actions if e["name"] == "interactLoc"]
    door = next(id for id, (_, outside) in KEEP_DOOR.items() if outside == destination)
    expected = ascents + [(1723, *KEEP_DESCENT[plane][0], 1, KEEP_DESCENT[plane][1]) for plane in planes]
    if tile(initial) in KEEP_EXIT_TILES:
        require(tile(initial) == destination and not any(e["name"] == "walkTo" for e in actions),
                "The outside restart moved away from its saved tile")
    else:
        expected.append((door, *destination[:2], 1, KEEP_DOOR[door][0]))
    dispatches = [(e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"],
                   e["parameters"]["optionIndex"], audit_tile(e["before"])) for e in interactions]
    require(dispatches == expected, "A wrong, outside, or duplicate staircase or door interaction was dispatched")

    proof = {"landing": destination, "descents": [audit_tile(e["state"]) for e in descents], "dispatches": dispatches}
    if recovery:
        proof["journalRecovery"] = recovery[0]
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The controller continued after the first verified exit")
        proof["cutAtTick"] = handoffs[0]["tick"]
    elif fault:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-keep-exit-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == EXIT_STIMULI[fault], f"Missing or unexpected {fault} exit stimulus")
        if fault in ("N01", "N02", "T01"):
            require(audit_tile(stimuli[0]["before"]) == KEEP_DOOR[71][0] and door == 72,
                    "The controller did not recover on the other door leaf")
        if fault == "R01":
            require(audit_tile(stimuli[0]["landed"]) == destination, "The exit did not land before the response was withheld")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["before-door", "after-door"], "The fixture missed a door timing cut")
            require(all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli),
                    "World state did not advance during the freeze")
            require([audit_tile(e["state"]) for e in stimuli] == [KEEP_DOOR[door][0], destination],
                    "The frozen state resumed on an unexpected tile")
        proof["stimuli"] = stimuli
    return proof


def verify_return_boarding(events, initial, live, fault):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["board-return"], "Expected only the return boarding handoff")
    require(audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) == CRATE_INTERIOR,
            "The return crate interior was not observed")
    require(not live["player"]["isDead"] and live["player"]["respawnCount"] == initial["player"]["respawnCount"],
            "Boarding changed the player's life")
    require(live["questPoints"] == initial["questPoints"], "Boarding changed quest points")
    require(item_counts(live["equipment"]) == item_counts(initial["equipment"]), "Boarding changed equipment")

    planes = list(range(tile(initial)[2], 0, -1))
    descents = [e for e in events if e["name"] == "merlins-crystal-keep-stairs-descended"]
    require([(e["fromPlane"], e["id"], audit_tile(e["state"])) for e in descents] ==
            [(plane, 1723, KEEP_DESCENT[plane][2]) for plane in planes], "Incorrect Keep staircase landings")

    actions = [e for e in events if e.get("kind") == "action" and e.get("outcome") == "dispatched"]
    hostiles = [e for e in events if e["name"] == "merlins-crystal-pier-attacker"]
    clears = [e for e in events if e["name"] == "merlins-crystal-pier-clear"]
    require([e["target"] for e in hostiles] == [e["target"] for e in clears] and
            all(e["id"] == 237 and audit_tile(e["state"]) in RETURN_APPROACHES and
                (e.get("combatTarget") == e["target"] or e.get("hit", {}).get("sourceIndex") == e["target"])
                for e in hostiles), "Boarding did not verify and clear the attacking Knight")
    fights = [e for e in actions if e["name"] in ("interactNpc", "attackNpc", "spellOnNpc", "castSpellOnNpc")]
    require(all(e["name"] == "interactNpc" and e.get("option") == "Attack" and e.get("target", {}).get("id") == 237
                and any(start["target"] == e["parameters"]["npcIndex"] and
                        events.index(start) < events.index(e) < events.index(end)
                        for start, end in zip(hostiles, clears)) for e in fights),
            "Boarding attacked an NPC outside verified pier combat")
    heals = [e for e in events if e["name"] == "merlins-crystal-keep-healed"]
    meals = {e["operationId"]: e["parameters"]["food"] for e in events
             if e["name"] == "quest-combat-eat" and e["kind"] == "intent"}
    food_ids = {item["name"]: item["id"] for item in initial["inventory"] if item["id"] in PREPARATION_FOOD}
    expected_inventory = item_counts(initial["inventory"])
    for heal in heals:
        expected_inventory[heal["foodId"]] -= 1
    for event in events:
        if event["name"] == "quest-combat-eat" and event["kind"] == "result" and event["outcome"] == "complete":
            expected_inventory[food_ids[meals[event["operationId"]]]] -= 1
    require(item_counts(live["inventory"]) == expected_inventory, "Inventory changed beyond verified healing")
    interactions = [e for e in actions if e["name"] == "interactLoc"]
    dispatches = [(e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"],
                   e["parameters"]["optionIndex"], audit_tile(e["before"])) for e in interactions]
    doors = [d for d in dispatches if d[0] in (1516, 1519)]
    require(all((id, x, z, option) in ((1516, 2776, 3400, 1), (1519, 2776, 3401, 1)) and before[2] == 0
                for id, x, z, option, before in doors) and len(doors) == len({d[0] for d in doors}),
            "The controller used the wrong pier door or opened one twice")
    climbs = [(1723, *KEEP_DESCENT[plane][0], 1, KEEP_DESCENT[plane][1]) for plane in planes]
    require([d for d in dispatches if d[0] == 1723] == climbs, "Incorrect staircase dispatches on the way to the pier")
    require(all(d[0] in (64, 1516, 1519, 1723) for d in dispatches), "Boarding interacted with an unrelated object")
    crate_actions = [e for e in interactions if e["parameters"]["locId"] == 64]
    crate_dispatches = [d for d in dispatches if d[0] == 64]
    dialogue = [e for e in actions if e["name"] == "clickDialogOption"]
    choices = [e.get("option") for e in dialogue]
    retries = [e for e in events if e["name"] == "merlins-crystal-return-boarding-retry"]
    boarding_pages = [e for e in events if e["name"] == "merlins-crystal-return-boarding-continue"]
    if tile(initial) == CRATE_INTERIOR:
        require(not interactions and not any(e["name"] == "walkTo" for e in actions) and not choices,
                "Restarting inside the return crate issued a movement or dialogue action")
    else:
        require(crate_dispatches and all(d[1:4] == (*RETURN_CRATE[:2], 2) and d[4] in RETURN_APPROACHES for d in crate_dispatches),
                "Hide-in did not use the mapped return crate and pier approach")
        if fault in ("N01", "N02", "T01"):
            require(crate_dispatches[0][4] == RETURN_APPROACHES[1], "Hide-in did not recover from the alternate approach")
        require(boarding_pages and "Yes." in choices and choices[-1] == "Click here to continue" and
                all(choice in ("Yes.", "Click here to continue") for choice in choices), "Unexpected boarding dialogue")
        require([e.get("option") for e in dialogue if events.index(e) > events.index(boarding_pages[-1])] ==
                ["Click here to continue"], "The controller continued beyond the verified boarding page")
        require(all(audit_tile(e["before"]) != CRATE_INTERIOR for e in dialogue), "A dialogue action advanced the return voyage")
        # A dispatch with no observed effect can be retried while the player is still on the pier.
        retry_indexes = [events.index(e) for e in retries if audit_tile(e["state"]) in RETURN_APPROACHES]
        for series in (crate_actions, [e for e in dialogue if e.get("option") == "Yes."], boarding_pages):
            indexes = [events.index(e) for e in series]
            require(all(any(before < retry < after for retry in retry_indexes) for before, after in zip(indexes, indexes[1:])),
                    "A boarding action was repeated without an observed retry at the pier")

    proof = {"interior": CRATE_INTERIOR, "descents": [audit_tile(e["state"]) for e in descents],
             "dispatches": dispatches, "choices": choices,
             "boardingPages": [audit_tile(e["state"]) for e in boarding_pages], "healing": heals,
             "pierCombat": [{"engagement": start, "clear": end} for start, end in zip(hostiles, clears)],
             "retries": [{"attempt": e["attempt"], "reason": e["message"], "tile": audit_tile(e["state"])} for e in retries]}
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The controller continued after the first interior observation")
        proof["cutAtTick"] = handoffs[0]["tick"]
    elif fault == "C01":
        require(heals and heals[0]["foodId"] == 379 and heals[0]["before"] == initial["player"]["hp"]
                and heals[0]["after"] > heals[0]["before"] and events.index(heals[0]) < events.index(crate_actions[0]),
                "The low-health fixture did not use a lobster and recover before boarding")
    elif fault:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-return-board-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == BOARDING_STIMULI[fault], f"Missing or unexpected {fault} boarding stimulus")
        if fault in ("N01", "N02", "T01"):
            require(audit_tile(stimuli[0]["before"]) == RETURN_APPROACHES[0], "The first Hide-in used the wrong approach")
        if fault == "T01":
            require(audit_tile(stimuli[1]["before"]) == RETURN_APPROACHES[1], "The crate was not restored at the alternate approach")
        if fault == "D01":
            require(stimuli[0]["reason"] == "stale_dialog", "The expired Yes was not rejected by the page guard")
        if fault == "R01":
            require(audit_tile(stimuli[0]["boarded"]) == CRATE_INTERIOR, "The player was not inside before the response was withheld")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["before-hide-in", "after-boarding-continue"],
                    "The fixture missed a boarding timing cut")
            require(all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli),
                    "The controller did not resume after world-state holds")
            require([audit_tile(e["state"]) for e in stimuli] == [KEEP_LANDING, CRATE_INTERIOR],
                    "The frozen state resumed on an unexpected tile")
        proof["stimuli"] = stimuli
    return proof


def verify_catherby_landing(events, initial, live, seeded_destination, fault, *, paired=False, interrupted=False):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["land-catherby"], "Expected only the Catherby landing handoff")
    require(audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) == CATHERBY_LANDING,
            "The controller and live state must both show the exact Catherby landing")
    require(not live["dialog"]["isOpen"] and live["modalInterface"] == -1, "The crate dialogue remains open")
    require(not live["player"]["isDead"] and live["player"]["lifeId"] == initial["player"]["lifeId"],
            "The return voyage changed the player's life")
    require(live["questPoints"] == initial["questPoints"] and live["questJournal"] == initial["questJournal"],
            "The return voyage changed the journal or quest points")
    for field in ("inventory", "equipment"):
        require(item_counts(live[field]) == item_counts(initial[field]), f"The return voyage changed {field}")

    actions = [e for e in events if e["kind"] == "action" and e["outcome"] == "dispatched"]
    require(not any(e["name"] in ("pickupItem", "interactNpc", "spellOnNpc", "useItemOnNpc") for e in actions),
            "The controller interacted with an unrelated target during the return voyage")
    operations = [e for e in actions if e["name"] == "interactLoc"]
    locations = [(e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"],
                  e["parameters"]["optionIndex"], audit_tile(e["before"])) for e in operations]
    boarded_again = interrupted or (not paired and seeded_destination == KEEP_DESTINATION)
    ashore = tile(initial) == CATHERBY_LANDING
    require(len(locations) == (2 if boarded_again else 0 if ashore or paired else 1),
            "Unexpected number of wall or crate dispatches")
    if paired:
        require(tile(initial) == CRATE_INTERIOR and initial["dialog"]["isOpen"],
                "The board-return handoff did not carry the active voyage")
    if locations:
        require(locations[0] == (65, 2778, 9838, 1, CRATE_INTERIOR), "The exit used an unexpected wall")
    if boarded_again:
        require(locations[1] == (64, *RETURN_CRATE[:2], 2, KEEP_LANDING),
                "The interrupted voyage never used the mapped return crate on the Keep pier")
    moves = [e for e in actions if e["name"] == "walkTo"]
    require(not moves, "The controller used movement instead of a crate transition")

    returned = [e for e in events if e["name"] == "merlins-crystal-return-interrupted-at-keep"]
    reboarded = [e for e in events if e["name"] == "merlins-crystal-reboarded-return"]
    require([audit_tile(e["state"]) for e in returned] == ([KEEP_LANDING] if boarded_again else []) and
            [audit_tile(e["state"]) for e in reboarded] == ([CRATE_INTERIOR] if boarded_again else []),
            "Unexpected return to the Keep or reboarding")
    dialogue = [e for e in actions if e["name"] == "clickDialogOption"]
    choices = [e.get("option") for e in dialogue]
    require(not any(audit_tile(e["before"]) == CATHERBY_LANDING for e in dialogue),
            "A dialogue action was sent after landing")
    allowed = ("Yes.", "Click here to continue")
    if boarded_again:
        require(events.index(operations[0]) < events.index(returned[0]) < events.index(operations[1]) <
                events.index(reboarded[0]) < events.index(handoffs[0]), "Interrupted voyage events were out of order")
        require(choices.count("Yes.") == 3 and choices[-2:] == list(allowed) and all(c in allowed for c in choices),
                "The interrupted voyage did not accept the two exits and one boarding choice")
        continue_count = len([e for e in dialogue if events.index(e) > events.index(reboarded[0]) and
                              e["option"] == "Click here to continue"])
        require(continue_count >= 16, "Reboarding did not traverse the return narration")
    else:
        expected = [] if ashore else ["Click here to continue"] * 17 + list(allowed) if paired else list(allowed)
        require(choices == expected, "The crate voyage or exit used an unexpected dialogue sequence")
        continue_count = choices.count("Click here to continue")

    proof = {"landing": CATHERBY_LANDING, "seededDestination": seeded_destination, "wallAndCrate": locations,
             "choices": choices, "voyageContinueCount": continue_count,
             "returned": [audit_tile(e["state"]) for e in returned],
             "reboarded": [audit_tile(e["state"]) for e in reboarded]}
    if interrupted:
        cuts = [e for e in events if e.get("effect") == "voyage-interrupted"]
        require(len(cuts) == 1 and audit_tile(cuts[0]["before"]) == audit_tile(cuts[0]["after"]) == CRATE_INTERIOR and
                cuts[0]["before"]["dialog"] and not cuts[0]["after"]["dialog"] and
                events.index(cuts[0]) < events.index(operations[0]), "The live voyage was not closed before Climb-out")
        proof["interruption"] = cuts[0]
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The controller continued after observing the Catherby landing")
        proof["cutAtTick"] = handoffs[0]["tick"]
    elif fault in CATHERBY_STIMULI:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-catherby-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == CATHERBY_STIMULI[fault], f"Missing or unexpected {fault} stimulus")
        if fault == "R01":
            require(audit_tile(stimuli[0]["before"]) == CRATE_INTERIOR and
                    audit_tile(stimuli[0]["landed"]) == CATHERBY_LANDING, "The timed-out Continue did not land first")
        else:
            require([e["phase"] for e in stimuli] == ["before-voyage" if paired else "before-wall", "first-catherby-frame"] and
                    [audit_tile(e["state"]) for e in stimuli] == [CRATE_INTERIOR, CATHERBY_LANDING] and
                    all(e["toTick"] > e["fromTick"] and e["heldFrames"] > 0 for e in stimuli),
                    "The fixture did not hold both advancing state streams around the landing")
        proof["stimuli"] = stimuli
    elif fault:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-landing-stimulus" and e["scenario"] == fault
                   and e["effect"] != "voyage-interrupted"]
        require([e["effect"] for e in stimuli] == LANDING_STIMULI[fault], f"Missing or unexpected {fault} stimulus")
        require(all(audit_tile(e["before"]) == CRATE_INTERIOR for e in stimuli), "The stimulus ran outside the crate")
        if fault == "D01":
            require(stimuli[0]["reason"] == "stale_dialog" and not stimuli[0]["success"],
                    "The sent stale dialogue guard was not rejected")
        proof["stimuli"] = stimuli
    return proof


def verify_candle_request(events, initial, live, initial_bits, fault):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["request-candle"], "Expected only the black candle request handoff")
    x, z, plane = tile(live)
    require(audit_tile(handoffs[0]["evidence"]["state"]) == (x, z, plane) and plane == 0
            and max(abs(x - 2800), abs(z - 3439)) <= 3, "The handoff is not at the Catherby candle shop")
    require(not live["dialog"]["isOpen"] and live["modalInterface"] == -1, "The wax reminder remains open")
    require(not live["player"]["isDead"] and live["player"]["lifeId"] == initial["player"]["lifeId"],
            "The candle request changed the player's life")
    require(live["questPoints"] == initial["questPoints"], "The candle request changed quest points")
    for field in ("inventory", "equipment"):
        require(item_counts(live[field]) == item_counts(initial[field]), f"The candle request changed {field}")

    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    require(not any(e["name"] in ("shopBuy", "useItemOnNpc", "bankDeposit", "bankWithdraw", "pickupItem")
                    for e in actions), "A candle request attempted a trade or unrelated inventory action")
    talks = [e for e in actions if e["name"] in ("talkToNpc", "interactNpc")]
    clicks = [e for e in actions if e["name"] == "clickDialogOption"]
    resumed = bool(initial_bits & WAX_REQUEST_MASK)
    require(len(talks) == (1 if resumed else 2) and all(e["name"] == "talkToNpc" and
            e.get("target", {}).get("id") == CANDLE_MAKER for e in talks), "Unexpected candle maker conversations")
    choices = [e.get("option") for e in clicks]
    require(choices == ([] if resumed else ["Click here to continue", CANDLE_CHOICE] + ["Click here to continue"] * 8),
            "The controller used an unexpected candle dialogue choice")
    require(all(events.index(talks[0]) < events.index(event) < events.index(talks[-1]) for event in clicks),
            "The controller advanced the wax reminder")

    reminders = [e for e in events if e["name"] == "merlins-crystal-wax-reminder"]
    require(len(reminders) == 1 and reminders[0]["text"] == CANDLE_REMINDER and
            reminders[0]["npcId"] == CANDLE_MAKER and reminders[0]["pageId"] and
            reminders[0]["wax"] == item_counts(initial["inventory"])[30], "The wax reminder was not observed")
    require(any(e["name"] == "closeModal" and e["before"]["dialog"] and
                events.index(talks[-1]) < events.index(e) < events.index(reminders[0]) for e in actions),
            "The wax reminder was not closed after verification")
    require(events.index(reminders[0]) < events.index(handoffs[0]), "The handoff preceded the wax reminder verification")
    proof = {"initialComponents": initial_bits, "npcId": CANDLE_MAKER,
             "talks": [{"tick": e["before"]["tick"], "npcIndex": e["parameters"]["npcIndex"],
                        "tile": audit_tile(e["before"])} for e in talks],
             "choices": choices, "reminder": reminders[0],
             "retries": [e for e in events if e["name"] == "merlins-crystal-candle-request-retry"]}
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The controller continued after verifying the candle request")
        proof["cutAtTick"] = handoffs[0]["tick"]
    elif fault:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-candle-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == CANDLE_STIMULI[fault], f"Missing or unexpected {fault} candle stimulus")
        if fault == "D01":
            require(stimuli[0]["reason"] == "stale_dialog" and not stimuli[0]["success"],
                    "The real guarded click did not reject the expired page ID")
        if fault == "R01":
            cut = stimuli[0]
            require(cut["before"]["dialog"] and not cut["finished"]["dialog"] and
                    cut["finished"]["tick"] > cut["before"]["tick"] and
                    events.index(cut) < events.index(talks[-1]), "The timeout did not follow the committed dialogue")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["first-choice-frame", "first-reminder-frame"] and
                    all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] and e["pageId"] for e in stimuli) and
                    stimuli[1]["pageId"] == reminders[0]["pageId"], "The fixture did not hold both observed candle pages")
        proof["stimuli"] = stimuli
    return proof


def verify_excalibur_request(events, initial, live, initial_bits, fault, ownership=None, *, paired=False):
    require(not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"] and live["modalInterface"] == -1,
            "The Lady's dialogue remains open")
    require(not live["player"]["isDead"] and live["player"]["lifeId"] == initial["player"]["lifeId"],
            "The Excalibur request changed the player's life")
    require(live["questPoints"] == initial["questPoints"], "The Excalibur request changed quest points")
    for field in ("inventory", "equipment"):
        require(item_counts(live[field]) == item_counts(initial[field]), f"The Excalibur request changed {field}")
    x, z, plane = tile(live)
    require(plane == LAKE_TILE[2] and max(abs(x - LAKE_TILE[0]), abs(z - LAKE_TILE[1])) <= 3,
            "The checkpoint was not observed beside the Lady's lake")
    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    talks = [e for e in actions if e["name"] in ("talkToNpc", "interactNpc")]
    require(len(talks) == 1 and talks[0]["name"] == "talkToNpc" and
            talks[0].get("target", {}).get("id") == LADY_OF_THE_LAKE, "Unexpected talks at the lake")
    require(not any(e["name"] in ("useItemOnNpc", "pickupItem", "shopBuy", "bankDeposit", "bankWithdraw")
                    for e in actions), "Excalibur activation issued an unrelated item action")
    if paired:
        require(not any(e["name"] == "useItemOnItem" for e in actions),
                "An inventory item was used during the lake request")
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    clicks = [e for e in actions if e["name"] == "clickDialogOption"]
    choices = [e.get("option") for e in clicks]
    directions = [e for e in events if e["name"] == "merlins-crystal-excalibur-directions"]
    endings = [e for e in events if e["name"] == "merlins-crystal-excalibur-test-closed"]
    blocked = [e for e in events if e["name"] == "merlins-crystal-excalibur-already-owned"]
    proof = {"initialComponents": initial_bits, "npcId": LADY_OF_THE_LAKE,
             "talk": {"tick": talks[0]["before"]["tick"], "npcIndex": talks[0]["parameters"]["npcIndex"],
                      "tile": audit_tile(talks[0]["before"])},
             "choices": choices, "lakeTile": tile(live)}
    if ownership:
        require(len(blocked) == 1 and blocked[0]["options"] == ["Who are you?", "Good day."] and
                not handoffs and not directions and not endings and choices == ["Click here to continue"],
                "The sword owner's menu did not protect the existing sword or test")
        require(any(e["name"] == "closeModal" and events.index(talks[0]) < events.index(e) < events.index(blocked[0])
                    and e["before"]["dialog"] for e in actions), "The sword owner's menu was not closed")
        return {**proof, "ownership": ownership, "observedMenu": blocked[0]["options"],
                "blockedTick": blocked[0]["state"]["tick"]}

    require([e["step"] for e in handoffs] == ["request-excalibur"] and
            audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) and not blocked,
            "Expected exactly one Excalibur test activation at the lake")
    require(choices == ["Click here to continue", EXCALIBUR_CHOICE] + ["Click here to continue"] * 8,
            "The Lady's dialogue did not use the one expected sword choice")
    require(len(directions) == len(endings) == 1 and "port sarim" in directions[0]["text"].lower() and
            "upstairs room" in directions[0]["text"].lower() and not endings[0]["state"]["dialog"] and
            events.index(clicks[1]) < events.index(directions[0]) < events.index(clicks[-1]) <
            events.index(endings[0]) < events.index(handoffs[0]), "The test was not observed through its final page")
    require(endings[0]["outcome"] == ("observed-after-timeout" if fault == "R01" else "dispatched"),
            "Unexpected result for the Lady's final page")
    proof.update({"directions": directions[0], "ending": endings[0],
                  "retries": [e for e in events if e["name"] in ("merlins-crystal-excalibur-request-retry",
                                                             "merlins-crystal-lake-approach-retry")]})
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The controller continued after verifying the test")
        proof["cutAtTick"] = handoffs[0]["tick"]
    elif fault:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-excalibur-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == EXCALIBUR_STIMULI[fault], f"Missing or unexpected {fault} Excalibur stimulus")
        if fault in ("N01", "N02"):
            walks = [e for e in actions if e["name"] == "walkTo" and
                     events.index(stimuli[0]) < events.index(e) < events.index(talks[0])]
            require(audit_tile(stimuli[0]["before"]) == tile(initial) and walks and
                    proof["talk"]["tile"] != tile(initial), "The controller did not recover the lake approach")
            if paired:
                retries = [e for e in proof["retries"] if e["name"] == "merlins-crystal-lake-approach-retry"]
                require(stimuli[0]["requestedTile"] == list(LAKE_TILE[:2]) and len(retries) == 1 and
                        events.index(stimuli[0]) < events.index(retries[0]) < events.index(walks[0]),
                        "The controller did not retry the failed approach from the candle handoff")
            proof["approach"] = [{"target": [e["parameters"]["x"], e["parameters"]["z"]],
                                  "beforeTile": audit_tile(e["before"])} for e in walks]
        if fault == "D01":
            require(stimuli[0]["reason"] == "stale_dialog" and not stimuli[0]["success"], "The stale page was not rejected")
        if fault == "R01":
            require(stimuli[0]["before"]["dialog"] and not stimuli[0]["finished"]["dialog"] and
                    stimuli[0]["finished"]["tick"] > stimuli[0]["before"]["tick"] and
                    events.index(stimuli[0]) < events.index(endings[0]), "The timeout did not follow the completed scene")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["first-request-choice-frame", "first-closed-test-frame"] and
                    all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli) and
                    stimuli[0]["state"]["dialog"] and not stimuli[1]["state"]["dialog"],
                    "The fixture did not hold the menu and closing frames")
        proof["stimuli"] = stimuli
    return proof


def verify_jeweller_climb(events, initial, live, initial_bits, fault):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["climb-jeweller"], "Expected exactly the jeweller ladder handoff")
    require(audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) == JEWELLER_UPSTAIRS,
            "The controller and live state must show the exact upstairs landing")
    require(not live["dialog"]["isOpen"] and live["modalInterface"] == -1, "The Lady's upstairs dialogue remains open")
    require(not live["player"]["isDead"] and live["player"]["lifeId"] == initial["player"]["lifeId"] and
            live["questPoints"] == initial["questPoints"], "The ladder changed player life or quest points")
    for field in ("inventory", "equipment"):
        require(item_counts(live[field]) == item_counts(initial[field]), f"The ladder changed {field}")

    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    require(not any(e["name"] in ("interactNpc", "talkToNpc", "useItemOnNpc", "pickupItem", "shopBuy")
                    for e in actions), "The ladder stage performed an NPC or item action")
    climbs = [e for e in actions if e["name"] == "interactLoc"]
    ops = [(e["parameters"]["locId"], e["parameters"]["x"], e["parameters"]["z"],
            e["parameters"]["optionIndex"], audit_tile(e["before"])) for e in climbs]
    resumed = tile(initial)[2] == 1
    require(len(ops) == (2 if resumed else 1), "Unexpected number of jeweller ladder interactions")
    require(ops[-1][:4] == (60, *JEWELLER_LADDER, 1) and
            ops[-1][4] in (JEWELLER_PRIMARY_APPROACH, JEWELLER_SECONDARY_APPROACH),
            "The controller did not use Climb-up on the mapped ground ladder")
    if resumed:
        require(ops[0] == (1746, *JEWELLER_LADDER, 1, JEWELLER_UPSTAIRS), "The upstairs restart used the wrong descent")
    recoveries = [e for e in events if e["name"] == "merlins-crystal-jeweller-resumed-from-ground"]
    require([audit_tile(e["state"]) for e in recoveries] == ([JEWELLER_GROUND] if resumed else []),
            "The upstairs restart did not reach the ground before retrying")

    landings = [e for e in events if e["name"] == "merlins-crystal-jeweller-upstairs"]
    observations = [e for e in events if e["name"] == "merlins-crystal-jeweller-lady-observed"]
    require(len(landings) == len(observations) == 1 and audit_tile(landings[0]["state"]) == JEWELLER_UPSTAIRS,
            "The controller did not observe the Lady at the mapped upstairs landing")
    observed = observations[0]
    require(observed["observedDialogue"] and observed["npcId"] == LADY_OF_THE_LAKE and
            any(npc["id"] == LADY_OF_THE_LAKE and npc["index"] == observed["npcIndex"] for npc in live["nearbyNpcs"]),
            "The upstairs encounter with the Lady was not confirmed in live state")
    clicks = [e for e in actions if e["name"] == "clickDialogOption"]
    require([e.get("option") for e in clicks] == ["Click here to continue"] * 3 and
            all(audit_tile(e["before"]) == JEWELLER_UPSTAIRS for e in clicks),
            "The upstairs refusal used an unexpected choice or location")
    require(events.index(climbs[-1]) < events.index(landings[0]) < events.index(clicks[0]) <
            events.index(clicks[-1]) < events.index(observed) < events.index(handoffs[0]),
            "The upstairs dialogue and handoff were recorded out of order")
    proof = {"initialComponents": initial_bits, "climbs": ops, "upstairs": audit_tile(landings[0]["state"]),
             "landingTick": landings[0]["state"]["tick"],
             "lady": {"npcId": observed["npcId"], "npcIndex": observed["npcIndex"], "tile": observed["npcTile"],
                      "tick": observed["state"]["tick"]},
             "continueTicks": [e["before"]["tick"] for e in clicks], "resumedFromGround": bool(recoveries),
             "retries": [e for e in events if e["name"] in ("merlins-crystal-jeweller-ladder-retry",
                                                          "merlins-crystal-jeweller-dialogue-retry")]}
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The controller continued after verifying the upstairs checkpoint")
        proof["cutAtTick"] = handoffs[0]["tick"]
    elif fault:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-jeweller-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == JEWELLER_STIMULI[fault], f"Missing or unexpected {fault} ladder stimulus")
        if fault in ("N01", "N02", "T01"):
            cut = stimuli[0]
            require(audit_tile(cut.get("before") or cut["state"]) == JEWELLER_PRIMARY_APPROACH and
                    ops[-1][4] == JEWELLER_SECONDARY_APPROACH, "The controller did not recover through the other ladder approach")
        if fault == "D01":
            require(stimuli[0]["reason"] == "stale_dialog" and not stimuli[0]["success"],
                    "The real guard did not reject the expired upstairs page")
        if fault == "R01":
            cut = stimuli[0]
            require(audit_tile(cut["before"]) == JEWELLER_PRIMARY_APPROACH and audit_tile(cut["upstairs"]) == JEWELLER_UPSTAIRS
                    and cut["upstairs"]["tick"] > cut["before"]["tick"] and events.index(cut) < events.index(landings[0]),
                    "The timeout did not follow the observed plane change")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["before-ladder", "first-upstairs-frame"] and
                    [audit_tile(e["state"]) for e in stimuli] == [JEWELLER_PRIMARY_APPROACH, JEWELLER_UPSTAIRS] and
                    all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli),
                    "The fixture did not hold the advancing state before and after the climb")
        proof["stimuli"] = stimuli
    return proof


def verify_entry_from_lake(events, carried):
    entries = [e for e in events if e["name"] == "merlins-crystal-jeweller-entered"]
    require(len(entries) == 1, "Expected one verified ground-floor jeweller entry")
    entered = entries[0]
    cut = events.index(entered)
    actions = [e for e in events[:cut] if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    doors = [e for e in actions if e["name"] == "interactLoc" and e["parameters"]["locId"] == BREAD_DOOR[0]]
    choices = [e for e in actions if e["name"] == "clickDialogOption"]
    declined = "No I don't have any bread with me."
    require(len(doors) == 1 and
            tuple(doors[0]["parameters"][k] for k in ("locId", "x", "z", "optionIndex")) == (*BREAD_DOOR, 1) and
            entered["doorId"] == BREAD_DOOR[0] and audit_tile(entered["state"]) == BREAD_DOOR_INSIDE and
            not entered["state"]["dialog"] and entered["state"]["modal"] == -1,
            "The controller did not cross the mapped jeweller door into the ground floor")
    require([e.get("option") for e in choices].count(declined) == 1 and
            all(e.get("option") in ("Click here to continue", declined) and actions.index(doors[0]) < actions.index(e)
                for e in choices) and not any(e["name"] in ("talkToNpc", "interactNpc", "useItemOnNpc", "useItemOnItem",
                                                           "bankDeposit", "bankWithdraw", "shopBuy", "pickupItem") for e in actions),
            "The jeweller entry did not decline the bread offer or dispatched an unrelated interaction")
    require(item_counts(entered["state"]["inventory"]) == item_counts(carried["inventory"]) and
            carried["tick"] < entered["state"]["tick"], "The entry did not preserve the lake handoff inventory")
    return {"door": doors[0], "choices": [e["option"] for e in choices], "entry": entered}, events[cut + 1:]


def verify_binding(events, initial, live, case, entry_stage, entry_bits, fault, *, after_altar=False, sword_recovery=False):
    handoffs = [e for e in events if e["name"] == "merlins-crystal-handoff"]
    require([e["step"] for e in handoffs] == ["bind-thrantax"] and handoffs[0]["journalStage"] == 5 and
            audit_tile(handoffs[0]["evidence"]["state"]) == tile(live) == RITUAL_LANDING,
            "Expected the journal 5 handoff on the forced step west of the symbol")
    require(not live["dialog"]["isOpen"] and live["modalInterface"] == -1, "The ritual dialogue remains open")
    require(live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"] and
            live["questPoints"] == initial["questPoints"], "The ritual changed the player's life or quest points")
    require(item_counts(live["equipment"]) == item_counts(initial["equipment"]), "The ritual changed equipment")
    require(not any(npc["id"] == 238 for npc in live["nearbyNpcs"]), "Thrantax remained in the scene after binding")

    inventory = item_counts(initial["inventory"])
    missing = case["fixture"].get("missing")
    if fault == "C01" or missing == "lit-candle":
        inventory[38] -= 1
        if missing == "lit-candle":
            inventory[32] += 1
    if missing == "bat-bones":
        inventory[530] += 1
    learned = not entry_bits & 1 and entry_stage == 4
    teleport = after_altar and case["fixture"].get("camelotTeleport", False)
    if learned or teleport:
        inventory[563] -= 1
        inventory[556] -= 5
    require(item_counts(live["inventory"]) == inventory, "The ritual inventory differs from the expected scoped recovery")
    require(inventory[35] == int(not sword_recovery) and inventory[32] == 1 and inventory[530] == 1,
            "The bound checkpoint did not retain its ritual items and Excalibur")

    actions = [e for e in events if e["kind"] == "action" and e.get("outcome") == "dispatched"]
    require(not any(e["name"] in ("interactNpc", "talkToNpc", "useItemOnNpc", "useItemOnLoc", "pickupItem", "shopBuy")
                    for e in actions), "The binding dispatched an unrelated NPC, crystal, or pickup action")
    drops = [e for e in events if e["name"] == "merlins-crystal-ritual-drop"]
    summons = [e for e in events if e["name"] == "merlins-crystal-ritual-summoned"]
    choices = [e for e in actions if e["name"] == "clickDialogOption" and e.get("option") in RITUAL_ORDERS["first"]]
    require([e["option"] for e in choices] == ([] if entry_stage == 5 else
            [RITUAL_WRONG, RITUAL_WORDS] if fault == "C01" else [RITUAL_WORDS]), "Unexpected dispatched binding words")
    require(len(summons) == (0 if entry_stage == 5 else 2 if fault == "C01" else 1) and
            all(audit_tile(e["state"]) == RITUAL_LANDING for e in summons), "Unexpected number or location of real summons")
    require(len(drops) == len(summons) + int(fault in ("N01", "N02")) and
            all(e["itemId"] == 530 and audit_tile(e["state"]) in (RITUAL_SYMBOL, RITUAL_ALTERNATE) for e in drops),
            "The bones drop did not stay within the verified symbol area")
    if choices:
        require(events.index(summons[-1]) < events.index(choices[-1]) < events.index(handoffs[0]),
                "Binding events occurred out of order")
    altar = [e for e in events if e["name"] == "merlins-crystal-binding-words-read"]
    restored = [e for e in events if e["name"] == "merlins-crystal-ritual-candle-lit"]
    bank = [e for e in events if e["name"] == "merlins-crystal-ritual-bank-supplies"]
    require(len(altar) == int(learned) and all(e["altarId"] == 61 for e in altar), "Unexpected altar visit in the ritual")
    require(len(restored) == int(fault == "C01" or missing == "lit-candle"), "Missing or unexpected candle relight")
    require([e["items"] for e in bank] == ([[530]] if missing == "bat-bones" else []), "Unexpected bank recovery")
    proof = {"entryJournal": entry_stage, "entryComponents": entry_bits, "drops": drops,
             "summonTicks": [e["state"]["tick"] for e in summons],
             "choices": [{"word": e["option"], "tick": e["before"]["tick"], "index": e["parameters"]["optionIndex"]} for e in choices],
             "menus": [e for e in events if e["name"] == "merlins-crystal-binding-choice"],
             "altar": altar, "relit": restored, "bank": bank,
             "retries": [e for e in events if e["name"] in ("merlins-crystal-binding-dialogue-retry",
                                                          "merlins-crystal-ritual-summon-retry")]}
    if fault == "I01":
        capacity = {"two-free": 26, "one-free": 27, "full": 28}[case["values"]["pack"]]
        require(len(initial["inventory"]) == len(drops[0]["state"]["inventory"]) == capacity,
                "The capacity fixture loaded the wrong backpack")
        proof["occupiedSlots"] = len(initial["inventory"])
    if after_altar:
        casts = [e for e in actions if e["name"] == "clickComponent" and
                 e["parameters"].get("componentId") == CAMELOT_TELEPORT_COMPONENT]
        returns = [e for e in events if e["name"] == "merlins-crystal-binding-returned-to-camelot"]
        require(len(casts) == len(returns) == int(teleport), "The ritual used a different transport than the fixture")
        if teleport:
            x, z, plane = audit_tile(returns[0]["state"])
            require(audit_tile(casts[0]["before"]) == tile(initial) and plane == 0 and
                    max(abs(x - RITUAL_SYMBOL[0]), abs(z - RITUAL_SYMBOL[1])) <= 65 and
                    events.index(casts[0]) < events.index(returns[0]) < events.index(drops[0]),
                    "The controller did not cast at the verified altar and reach Camelot before summoning")
            proof["camelotReturn"] = returns[0]
        else:
            walks = [e for e in events if e["name"] == "quest-travel" and e.get("outcome") == "complete" and
                     audit_tile(e["before"]) == tile(initial) and audit_tile(e["after"]) == RITUAL_SYMBOL]
            require(len(walks) == 1 and events.index(walks[0]) < events.index(drops[0]),
                    "The walking fixture did not reach the symbol from the altar before summoning")
            proof["overlandReturn"] = walks[0]
    if fault == "Q01":
        require(events[-1] == handoffs[0], "The controller continued after the bound handoff")
        proof["cutAtTick"] = handoffs[0]["tick"]
    if fault == "C01":
        loss = [e for e in events if e["name"] == "merlins-crystal-ritual-candle-lost"]
        retreat = [e for e in events if e["name"] == "merlins-crystal-ritual-retreated"]
        require(len(loss) == len(retreat) == 1 and loss[0]["litBefore"] == 1 and loss[0]["litAfter"] == 0 and
                loss[0].get("npc", {}).get("id") == 238 and
                (loss[0]["npc"]["inCombat"] or loss[0]["npc"]["targetIndex"] >= 0) and retreat[0]["journalStage"] == 4 and
                events.index(loss[0]) < events.index(retreat[0]) < events.index(restored[0]) < events.index(summons[1]),
                "The incorrect branch did not demonstrate a hostile spirit and safe recovery")
        proof.update({"candleLoss": loss[0], "retreat": retreat[0]})
    if fault in RITUAL_STIMULI:
        stimuli = [e for e in events if e["name"] == "merlins-crystal-thrantax-stimulus" and e["scenario"] == fault]
        require([e["effect"] for e in stimuli] == RITUAL_STIMULI[fault], f"Missing or unexpected {fault} ritual stimulus")
        if fault in ("N01", "N02"):
            require(audit_tile(stimuli[0]["before"]) == RITUAL_SYMBOL and audit_tile(drops[-1]["state"]) == RITUAL_ALTERNATE,
                    "The failed drop did not recover through the other verified approach")
        if fault == "D01":
            permutation = RITUAL_ORDERS[case["values"]["choice-order"]]
            require(stimuli[0]["offered"] == permutation and stimuli[0]["heldFrames"] > 0 and
                    all(e["offered"] == permutation for e in proof["menus"]) and stimuli[1]["reason"] == "stale_dialog",
                    "The delayed menu order or stale-page guard was not verified")
        if fault == "R01":
            require(stimuli[0]["completed"]["tick"] >= stimuli[0]["before"]["tick"] and
                    audit_tile(stimuli[0]["completed"]) == RITUAL_LANDING, "The binding was not observed before the timeout")
        if fault == "R02":
            require([e["phase"] for e in stimuli] == ["before-bones-drop", "first-forced-step-frame"] and
                    [audit_tile(e["state"]) for e in stimuli] == [RITUAL_SYMBOL, RITUAL_LANDING] and
                    all(e["heldFrames"] > 0 and e["toTick"] > e["fromTick"] for e in stimuli),
                    "The fixture missed the state holds before and after the forced step")
        proof["stimuli"] = stimuli
    return proof


def verify_crystal_release(events, initial, live, case, config, fault, *, after_binding=False):
    def named(name):
        return [event for event in events if event["name"] == name]

    handoffs = named("merlins-crystal-handoff")
    require(len(handoffs) == 1 and handoffs[0]["step"] == "free-merlin" and handoffs[0]["journalStage"] == 6 and
            handoffs[0] == events[-1], "The controller did not stop at the crystal handoff")
    require(tile(live) in CRYSTAL_STRIKE_TILES and not live["dialog"]["isOpen"] and live["modalInterface"] == -1 and
            live["questPoints"] == initial["questPoints"] and not live["player"]["isDead"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"], "The handoff changed protected state or left Merlin's UI open")
    journals = [event for event in named("quest-journal-read") if event.get("component") == 7368]
    require(journals and "Now that Merlin is freed" in journals[-1]["tail"], "The controller did not read Merlin's release in the journal")
    stage = config["varps"][str(ARTHUR)]
    dispatches = [event for event in named("useItemOnLoc") if event["parameters"]["locId"] == 62]
    strikes = named("merlins-crystal-strike")
    effects = named("merlins-crystal-shattered")
    observed = named("merlins-crystal-crystal-observed")
    climbs = named("merlins-crystal-tower-climb")
    landings = named("merlins-crystal-tower-landing")
    continuations = []
    require(handoffs[0]["evidence"]["resumed"] == (stage == 6), "The controller confused a fresh release with a resume")
    if stage == 5:
        require(len(dispatches) == len(effects) == len(observed) == 1 and not observed[0]["present"] and
                "shatters under the force of Excalibur" in (effects[0].get("message") or ""),
                "Expected one successful shatter and an empty crystal tile")
        dispatch = dispatches[0]
        require(dispatch["outcome"] == "dispatched" and dispatch["item"]["id"] == 35 and
                (dispatch["parameters"]["x"], dispatch["parameters"]["z"]) == (2767, 3493) and
                audit_tile(dispatch["before"]) in CRYSTAL_STRIKE_TILES,
                "The real operation did not apply Excalibur to the crystal on plane 2")
        continuations = [event for event in events[events.index(effects[0]) + 1:] if event["name"] == "clickDialogOption"
                         and event["outcome"] == "dispatched"]
        require(len(continuations) == 4 and all(event["option"] == "Click here to continue" for event in continuations),
                "The four Merlin pages did not close through their own Continue actions")
        require(len(strikes) == (3 if fault == "A01" else 1), "Unexpected count of sword attempts")
    else:
        require(not any((strikes, dispatches, effects, observed, climbs, landings)), "The journal 6 resume repeated a crystal operation")

    carried = item_counts(initial["inventory"])
    equipped = item_counts(initial["equipment"])
    final = item_counts(live["inventory"])
    picked = named("merlins-crystal-sword-ready")
    proof = {"entryJournal": stage, "climbs": climbs, "landings": landings, "strikes": strikes, "dispatches": dispatches,
             "effects": effects, "observedCrystal": observed, "continues": continuations, "finalJournal": journals[-1]["tail"]}
    if fault == "I02":
        from_bank = item_counts(config.get("bank", []))[35] == 1
        source = "equipment" if equipped[35] else "bank" if from_bank else "beggar"
        require(len(picked) == 1 and picked[0]["source"] == source and final[35] == 1,
                "The controller did not recover the one Excalibur from the planned source")
        carried[35] += 1
        if source == "equipment":
            equipped[35] -= 1
            removed = [event for event in named("useEquipmentItem") if event["outcome"] == "dispatched"]
            require(len(removed) == 1 and removed[0]["parameters"]["slot"] == 3, "The worn sword was not removed from its slot once")
            proof["unequip"] = removed[0]
        deposits = [event for event in named("bankDeposit") if event["outcome"] == "dispatched"]
        require(len(deposits) == int(case["id"] == "worn-sword-full-pack"), "Unexpected banking while restoring the sword")
        if deposits:
            clutter = carried - final
            require(sum(clutter.values()) == 1 and next(iter(clutter)) in {1947, 1965} and len(live["inventory"]) == 28,
                    "Banking the full pack did not retain the protected items")
            carried.subtract(clutter)
            proof["deposit"] = {"action": deposits[0], "items": dict(clutter)}
        if source == "bank":
            withdrawals = [event for event in named("bankWithdraw") if event["outcome"] == "dispatched"]
            planned = named("quest-bank-withdrawals")
            require(len(withdrawals) == len(planned) == 1 and withdrawals[0]["parameters"]["amount"] == 1 and
                    planned[0]["supplies"] == [{"id": 35, "name": "Excalibur", "count": 1}],
                    "The bank did not supply the exact sword")
            proof["withdrawal"] = withdrawals[0]
        if source == "beggar":
            bought = named("merlins-crystal-replacement-bread")
            beggar = named("merlins-crystal-replacement-beggar")
            traded = named("merlins-crystal-replacement-exchanged")
            require(len(bought) == len(beggar) == len(traded) == 1 and bought[0]["itemId"] == 2309 and
                    0 < bought[0]["coinsSpent"] <= carried[995] and traded[0]["paidItem"] == 2309 and
                    events.index(bought[0]) < events.index(beggar[0]) < events.index(traded[0]) < events.index(picked[0]),
                    "The repeat test did not buy and exchange one loaf of bread for the sword")
            require(final[2309] == 0, "The bread exchange left its payment in the backpack")
            carried[995] -= bought[0]["coinsSpent"]
            spent = {rune: carried[rune] - final[rune] for rune in (555, 556, 563)}
            require(all(amount >= 0 for amount in spent.values()), "The recovery unexpectedly added runes")
            carried.subtract(spent)
            proof["replacement"] = {"purchase": bought[0], "beggar": beggar[0], "trade": traded[0], "runesSpent": spent}
        proof["swordSource"] = picked[0]
    else:
        require(not picked, "The controller looked for a replacement sword while one was held")
    require(final == carried and item_counts(live["equipment"]) == equipped, "The release changed unrelated inventory or equipment")
    if fault == "I01":
        slots = {"two-free": 26, "one-free": 27, "full": 28}[case["values"]["pack"]]
        require(len(initial["inventory"]) == len(live["inventory"]) == slots, "The inventory did not exercise the required capacity")
        proof["occupiedSlots"] = slots
    if after_binding or case["id"] == "from-thrantax-handoff":
        upper_landing = (*CRYSTAL_LOWER_ALTERNATE[:2], 2) if fault in ("N01", "N02") else CRYSTAL_PRIMARY
        require([(event["from"], event["to"], audit_tile(event["state"])) for event in landings] ==
                [(0, 1, (2769, 3492, 1)), (1, 2, upper_landing)], "The ritual handoff did not exercise both tower climbs")
    if fault in CRYSTAL_STIMULI:
        stimuli = named("merlins-crystal-release-stimulus")
        require([event["effect"] for event in stimuli] == CRYSTAL_STIMULI[fault] and
                all(event["scenario"] == fault for event in stimuli), f"Missing or unexpected {fault} release stimulus")
        proof["stimuli"] = stimuli
        if fault in ("N01", "N02"):
            upper_climbs = [event for event in climbs if event["from"] == 1]
            require([audit_tile(event["state"]) for event in upper_climbs] == [CRYSTAL_LOWER_APPROACH, CRYSTAL_LOWER_ALTERNATE] and
                    audit_tile(landings[-1]["state"]) == (*CRYSTAL_LOWER_ALTERNATE[:2], 2) and
                    len(landings) == (2 if after_binding else 1),
                    "The upper ladder did not retry from the alternate plane 1 approach")
        if fault == "T01":
            require(stimuli[0]["locId"] == 62 and audit_tile(dispatches[0]["before"]) == CRYSTAL_ALTERNATE,
                    "The crystal scan did not recover on the alternate approach")
        if fault == "A01":
            require(strikes[0]["success"] and not strikes[1]["success"] and strikes[1]["reason"] == "client_rejected" and
                    strikes[2]["success"] and [audit_tile(event["state"]) for event in strikes] ==
                    [CRYSTAL_PRIMARY, CRYSTAL_ALTERNATE, CRYSTAL_PRIMARY],
                    "The ineffective sword results did not lead to a verified retry")
        if fault == "R01":
            require(not strikes[0]["success"] and strikes[0]["reason"] == "timeout" and
                    stimuli[0]["committed"]["tick"] > stimuli[0]["before"]["tick"] and
                    "shatters under the force of Excalibur" in stimuli[0]["message"],
                    "The real shatter did not precede the withheld action result")
        if fault == "D01":
            require(stimuli[0]["phase"] == "first-merlin-page" and stimuli[0]["heldFrames"] > 0 and
                    stimuli[1]["reason"] == "stale_dialog", "The delayed Merlin page did not exercise its stale guard")
        if fault == "R02":
            require([event["phase"] for event in stimuli] == ["before-sword-use", "first-merlin-page"] and
                    all(event["heldFrames"] > 0 and event["toTick"] > event["fromTick"] for event in stimuli) and
                    stimuli[0]["toTick"] <= dispatches[0]["before"]["tick"] < stimuli[1]["toTick"] <= continuations[0]["before"]["tick"],
                    "The state holds did not straddle the sword action and Merlin dialogue")
    if fault == "Q01":
        proof["cutAtTick"] = handoffs[0]["tick"]
    return proof


def verify_reward(events, initial, live, case, fault, *, after_release=False):
    def named(name):
        return [event for event in events if event["name"] == name]

    marks = named("merlins-crystal-handoff")
    require(len(marks) == 1 and marks[0]["step"] == "claim-reward" and marks[0]["journalStage"] == 7 and
            not any(event["kind"] == "action" for event in events[events.index(marks[0]) + 1:]),
            "Controller progress continued past the reward handoff")
    require(live["questJournal"].get(JOURNAL) == "complete" and
            live["questJournal"].get(GRAIL_JOURNAL) == initial["questJournal"].get(GRAIL_JOURNAL) == "not-started" and
            live["questPoints"] - initial["questPoints"] == 6 and live["player"]["level"] == 0 and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"],
            "Reward state differs from the completed journal, six-point gain or protected Grail state")
    require(item_counts(live["inventory"]) == item_counts(initial["inventory"]) and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]), "The reward changed inventory or equipment")
    require(live["modalInterface"] == -1 and not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"],
            "The reward left its interface or dialogue open")

    talks = named("merlins-crystal-arthur-talk")
    dispatched = named("talkToNpc")
    require(len(talks) == (3 if fault == "A01" else 1) and len(dispatched) == 1 and
            dispatched[0]["outcome"] == "dispatched" and dispatched[0]["target"]["id"] == 251,
            "Expected one real Talk-to on King Arthur")
    continues = [event for event in named("clickDialogOption") if event["outcome"] == "dispatched"]
    require(len(continues) == 2 and all(event["option"] == "Click here to continue" for event in continues),
            "The reward did not use the two expected Continue actions")
    rewards = named("merlins-crystal-reward-observed")
    require(len(rewards) == 1 and rewards[0]["modal"] == 297 and rewards[0]["pointsBefore"] == initial["questPoints"] and
            rewards[0]["pointsAfter"] == live["questPoints"], "The real reward scroll or point delta was not observed")
    closures = [event for event in named("closeModal") if event["before"]["modal"] == 297]
    require(len(closures) == 1 and closures[0]["outcome"] == "dispatched" and
            events.index(dispatched[0]) < events.index(continues[0]) < events.index(continues[1]) <
            events.index(rewards[0]) < events.index(closures[0]) < events.index(marks[0]),
            "The reward was not observed and closed before the handoff")
    stairs = named("merlins-crystal-tower-climb")
    landings = named("merlins-crystal-tower-landing")
    proof = {"talks": talks, "dispatch": dispatched[0], "continues": continues, "climbs": stairs, "landings": landings,
             "reward": rewards[0], "closure": closures[0], "handoffTick": marks[0]["tick"]}
    if after_release or case["id"] == "from-crystal-handoff":
        require([(event["from"], event["to"]) for event in landings] == [(2, 1), (1, 0)],
                "The crystal handoff did not descend both ladders")
    if fault in REWARD_STIMULI:
        stimuli = named("merlins-crystal-reward-stimulus")
        require([event["effect"] for event in stimuli] == REWARD_STIMULI[fault] and
                all(event["scenario"] == fault for event in stimuli), f"Missing or unexpected {fault} reward stimulus")
        proof["stimuli"] = stimuli
        if fault in ("N01", "N02"):
            lower_stairs = [event for event in stairs if event["from"] == 1]
            require([audit_tile(event["state"]) for event in lower_stairs] == [(2769, 3492, 1), (2768, 3493, 1)] and
                    len(landings) == (2 if after_release else 1) and audit_tile(landings[-1]["state"]) == (2768, 3493, 0),
                    "The lower ladder did not recover from the alternate approach")
        if fault == "T01":
            require(stimuli[0]["npcIndex"] == stimuli[1]["npcIndex"] == dispatched[0]["parameters"]["npcIndex"] and
                    stimuli[0]["before"]["tick"] < stimuli[1]["before"]["tick"],
                    "The reward did not reacquire the hidden King Arthur")
        if fault == "D01":
            require(stimuli[0]["phase"] == "first-arthur-page" and stimuli[0]["heldFrames"] > 0 and
                    stimuli[1]["reason"] == "stale_dialog", "The first Arthur page did not exercise its stale guard")
        if fault == "A01":
            require(talks[0]["success"] and not talks[1]["success"] and talks[1]["reason"] == "client_rejected" and
                    talks[2]["success"], "The real talk did not recover from both failed responses")
        if fault == "R01":
            before, earned = stimuli[0]["before"], stimuli[0]["earned"]
            require(before["questPoints"] == initial["questPoints"] and earned["questPoints"] == live["questPoints"] and
                    earned["modal"] == 297 and stimuli[0]["grail"] == "not-started" and earned["tick"] > before["tick"] and
                    "withheld" in rewards[0].get("receiptError", ""), "The reward did not commit before the missing receipt")
        if fault == "R02":
            require([event["phase"] for event in stimuli] == ["before-arthur-talk", "first-reward-scroll"] and
                    all(event["heldFrames"] > 0 and event["toTick"] > event["fromTick"] for event in stimuli) and
                    stimuli[0]["toTick"] <= dispatched[0]["before"]["tick"] and
                    stimuli[1]["toTick"] <= closures[0]["before"]["tick"] and stimuli[1]["state"]["modal"] == 297,
                    "The held frames did not bracket Arthur's talk and the scroll close")
    if fault == "Q01":
        require(initial["questPoints"] == 1 and live["questPoints"] == 7, "The reward did not preserve the prior point")
    return proof


def verify_start(events, initial, live, fault, *, paired=False):
    def named(name):
        return [event for event in events if event["name"] == name]

    marks = named("merlins-crystal-handoff")
    require([event["step"] for event in marks] == ["prepare", "start"] and
            [event["journalStage"] for event in marks] == [0, 1] and marks[-1] == events[-1],
            "The acceptance fixture did not stop at its journal 1 handoff")
    require(not any(event["kind"] == "action" for event in events[:events.index(marks[0])]),
            "The stocked start fixture performed preparation actions")
    require(live["questJournal"].get(JOURNAL) == "in-progress" and initial["questJournal"].get(JOURNAL) == "not-started" and
            live["questPoints"] == initial["questPoints"] and live["player"]["lifeId"] == initial["player"]["lifeId"] and
            not live["player"]["isDead"] and live["player"]["level"] == 0 and
            live["questJournal"].get(GRAIL_JOURNAL) == initial["questJournal"].get(GRAIL_JOURNAL) == "not-started",
            "Acceptance changed points, player life, floor or Holy Grail unexpectedly")
    require(item_counts(live["inventory"]) == item_counts(initial["inventory"]) and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]) and live["modalInterface"] == -1 and
            not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"], "The acceptance changed gear or left its UI open")
    journals = named("quest-journal-read")
    require(len(journals) == 1 and journals[0]["outcome"] == "complete" and journals[0]["component"] == 7368 and
            "ask the other Knights" in journals[0]["tail"], "The normal controller did not read the stage 1 journal")
    talks = named("talkToNpc")
    require(len(talks) == 1 and talks[0]["target"]["id"] == 251 and talks[0]["outcome"] == "dispatched" and
            audit_tile(talks[0]["before"]) in START_APPROACHES, "Expected one Talk-to on King Arthur from a verified approach")
    choices = [event for event in named("clickDialogOption") if event["outcome"] == "dispatched"]
    require([e["option"] for e in choices] == ["Click here to continue", START_CHOICE] + ["Click here to continue"] * 7 and
            events.index(talks[0]) < events.index(choices[0]) < events.index(choices[-1]) <
            events.index(journals[0]) < events.index(marks[-1]), "The acceptance clicked an unexpected option or left pages unfinished")
    attempts = named("merlins-crystal-accept-page")
    proof = {"talk": talks[0], "choices": choices, "attempts": attempts, "journalRead": journals[0],
             "handoffTick": marks[-1]["tick"]}
    if fault in START_STIMULI:
        stimuli = named("merlins-crystal-start-stimulus")
        require([event["effect"] for event in stimuli] == START_STIMULI[fault] and
                all(event["scenario"] == fault for event in stimuli), f"Missing or unexpected {fault} acceptance stimulus")
        proof["stimuli"] = stimuli
        if fault in ("N01", "N02"):
            stimulus = stimuli[0]
            before = stimulus["before"]
            if paired:
                court_travel = [event for event in named("quest-travel") if
                                (event["destination"]["x"], event["destination"]["z"], event["destination"]["level"]) in START_APPROACHES]
                require(court_travel and court_travel[0]["before"]["tick"] <= before["tick"] <=
                        court_travel[0]["after"]["tick"] and events.index(stimulus) < events.index(court_travel[0]) and
                        not any(event["name"] == "walkTo" and event["kind"] == "action" for event in events[:events.index(stimulus)]),
                        "The walk fixture did not intercept the first dispatch on the court trip")
                proof["courtTravel"] = court_travel
            else:
                require(audit_tile(before) == (2764, 3514, 0) and stimulus["requestedTile"] == [2764, 3515],
                        "The walk fixture did not exercise the direct court approach")
            require(marks[0]["tick"] <= before["tick"] < talks[0]["before"]["tick"],
                    "The walk stimulus did not happen between preparation and Arthur's dialogue")
            proof["walks"] = named("walkTo")
            proof["approachRetries"] = named("merlins-crystal-arthur-retry")
        if fault == "T01":
            require(stimuli[0]["npcIndex"] == stimuli[1]["npcIndex"] == talks[0]["parameters"]["npcIndex"] and
                    stimuli[0]["before"]["tick"] < stimuli[1]["before"]["tick"], "The controller did not reacquire King Arthur")
        if fault == "D01":
            require(stimuli[0]["phase"] == "first-quest-choice" and stimuli[0]["heldFrames"] > 0 and
                    stimuli[1]["reason"] == "stale_dialog", "The offer did not receive the stale-page rejection")
        if fault == "A01":
            offers = [event for event in attempts if event["choice"] == START_CHOICE]
            require(len(offers) == 3 and [event["success"] for event in offers] == [True, False, True] and
                    offers[1]["reason"] == "client_rejected" and all(s["journal"] == "not-started" for s in stimuli),
                    "The ineffective responses did not retry the same uncommitted offer")
        if fault == "R01":
            timeouts = [event for event in attempts if event.get("reason") == "timeout"]
            require(len(timeouts) == 1 and "Back in England" in timeouts[0]["page"] and
                    stimuli[0]["journal"] == "in-progress" and stimuli[0]["accepted"]["tick"] > stimuli[0]["before"]["tick"],
                    "The journal did not commit before the withheld Continue result")
        if fault == "R02":
            require([event["phase"] for event in stimuli] == ["first-quest-choice", "first-accepted-journal-page"] and
                    all(event["heldFrames"] > 0 and event["toTick"] > event["fromTick"] for event in stimuli) and
                    [event["journal"] for event in stimuli] == ["not-started", "in-progress"] and
                    stimuli[0]["toTick"] <= choices[1]["before"]["tick"] and stimuli[1]["toTick"] <= choices[-2]["before"]["tick"],
                    "The held frames did not bracket the offer selection and the accepted journal page")
    return proof


def verify_gawain(events, initial, live, fault, *, entry_journal=None):
    def named(name):
        return [event for event in events if event["name"] == name]

    marks = named("merlins-crystal-handoff")
    require(len(marks) == 1 and marks[0]["step"] == "gawain" and marks[0]["journalStage"] == 2 and marks[0] == events[-1],
            "The controller did not stop at the Gawain handoff")
    require(live["questJournal"] == initial["questJournal"] and live["questJournal"].get(JOURNAL) == "in-progress" and
            live["questJournal"].get(GRAIL_JOURNAL) == "not-started" and live["questPoints"] == initial["questPoints"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"] and live["player"]["level"] == 0,
            "Gawain changed another quest, points, player life, or plane")
    require(item_counts(live["inventory"]) == item_counts(initial["inventory"]) and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]) and live["modalInterface"] == -1 and
            not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"], "Gawain changed items or left dialogue open")
    journals = named("quest-journal-read")
    if entry_journal is not None:
        journals.insert(0, entry_journal)
    require(len(journals) == 2 and all(event["outcome"] == "complete" and event["component"] == 7368 for event in journals) and
            "ask the other Knights" in journals[0]["tail"] and "impenetrable fortress south of here" in journals[1]["tail"],
            "The controller did not verify the stage 1 and stage 2 journal text")
    talks = named("talkToNpc")
    require(len(talks) == 1 and talks[0]["target"]["id"] == 240 and talks[0]["outcome"] == "dispatched" and
            audit_tile(talks[0]["before"]) in GAWAIN_APPROACHES, "Expected one Talk-to on Sir Gawain from a mapped approach")
    choices = [event for event in named("clickDialogOption") if event["outcome"] == "dispatched"]
    proceed = "Click here to continue"
    require([event["option"] for event in choices] ==
            [proceed, GAWAIN_INQUIRY, proceed, proceed, proceed, proceed, GAWAIN_THANKS, proceed, proceed] and
            (entry_journal is not None or events.index(journals[0]) < events.index(talks[0])) and
            events.index(talks[0]) < events.index(choices[0]) < events.index(choices[-1]) <
            events.index(journals[1]) < events.index(marks[0]), "A choice differed from the inquiry and thank-you branch")
    pages = named("merlins-crystal-gawain-page")
    proof = {"talk": talks[0], "choices": choices, "attempts": pages, "journalReads": journals, "handoffTick": marks[0]["tick"]}
    if fault in GAWAIN_STIMULI:
        stimuli = named("merlins-crystal-gawain-stimulus")
        require([event["effect"] for event in stimuli] == GAWAIN_STIMULI[fault] and
                all(event["scenario"] == fault for event in stimuli), f"Missing or unexpected {fault} Gawain stimulus")
        proof["stimuli"] = stimuli
        if fault in ("N01", "N02"):
            stimulus = stimuli[0]
            before = stimulus["before"]
            if entry_journal is not None:
                travel = [event for event in named("quest-travel") if
                          (event["destination"]["x"], event["destination"]["z"], event["destination"]["level"]) in GAWAIN_APPROACHES]
                require(travel and travel[0]["before"]["tick"] <= before["tick"] <= travel[0]["after"]["tick"] and
                        events.index(stimulus) < events.index(travel[0]) < events.index(talks[0]) and
                        not any(event["name"] == "walkTo" and event["kind"] == "action" for event in events[:events.index(stimulus)]),
                        "The walk fault missed the first dispatch from Arthur to Gawain")
                proof["courtTravel"] = travel
            else:
                require(audit_tile(before) == (2763, 3505, 0) and stimulus["requestedTile"] == [2763, 3506],
                        "The walk fault did not reach the direct court approach")
            require(before["tick"] < talks[0]["before"]["tick"], "The walk fault did not precede Gawain’s dialogue")
            proof["walks"] = named("walkTo")
            proof["approachRetries"] = named("merlins-crystal-gawain-retry")
        if fault == "T01":
            require(stimuli[0]["npcIndex"] == stimuli[1]["npcIndex"] == talks[0]["parameters"]["npcIndex"] and
                    stimuli[0]["before"]["tick"] < stimuli[1]["before"]["tick"], "The controller did not reacquire Sir Gawain")
        if fault == "D01":
            require(stimuli[0]["phase"] == "first-gawain-inquiry" and stimuli[0]["heldFrames"] > 0 and
                    stimuli[1]["reason"] == "stale_dialog", "Gawain's inquiry menu did not reject the stale guard")
        if fault == "A01":
            inquiries = [event for event in pages if event["choice"] == GAWAIN_INQUIRY]
            require([event["success"] for event in inquiries] == [True, False, True] and
                    inquiries[1]["reason"] == "client_rejected" and stimuli[0]["pageId"] == stimuli[1]["pageId"],
                    "The two ineffective responses did not leave Gawain's inquiry menu available")
        if fault == "R01":
            timeouts = [event for event in pages if event.get("reason") == "timeout"]
            require(len(timeouts) == 1 and "led by Sir Mordred" in timeouts[0]["page"] and
                    GAWAIN_THANKS in stimuli[0]["offered"] and stimuli[0]["accepted"]["tick"] > stimuli[0]["before"]["tick"],
                    "The post-journal follow-up menu did not open before the withheld Continue result")
        if fault == "R02":
            require([event["phase"] for event in stimuli] == ["first-gawain-inquiry", "first-gawain-follow-up"] and
                    all(event["heldFrames"] > 0 and event["toTick"] > event["fromTick"] for event in stimuli) and
                    stimuli[0]["toTick"] <= choices[1]["before"]["tick"] and stimuli[1]["toTick"] <= choices[6]["before"]["tick"],
                    "The held frames did not bracket both Gawain choices")
    return proof


def verify_lancelot(events, initial, live, fault, *, entry_journal=None, miss_first_talk=False):
    def named(name):
        return [event for event in events if event["name"] == name]

    marks = named("merlins-crystal-handoff")
    require(len(marks) == 1 and marks[0]["step"] == "lancelot" and marks[0]["journalStage"] == 3 and marks[0] == events[-1],
            "The controller did not stop at the Lancelot handoff")
    require(live["questJournal"] == initial["questJournal"] and live["questJournal"].get(JOURNAL) == "in-progress" and
            live["questJournal"].get(GRAIL_JOURNAL) == "not-started" and live["questPoints"] == initial["questPoints"] and
            live["player"]["lifeId"] == initial["player"]["lifeId"] and not live["player"]["isDead"] and live["player"]["level"] == 1,
            "Lancelot changed another quest, points, player life, or plane")
    require(item_counts(live["inventory"]) == item_counts(initial["inventory"]) and
            item_counts(live["equipment"]) == item_counts(initial["equipment"]) and live["modalInterface"] == -1 and
            not live["dialog"]["isOpen"] and not live["dialog"]["isWaiting"], "Lancelot changed items or left dialogue open")
    journals = named("quest-journal-read")
    if entry_journal is not None:
        journals.insert(0, entry_journal)
    require(len(journals) == 2 and all(event["outcome"] == "complete" and event["component"] == 7368 for event in journals) and
            "impenetrable fortress south of here" in journals[0]["tail"] and "enter with a delivery by sea" in journals[1]["tail"],
            "The controller did not verify the stage 2 and stage 3 journal text")
    talks = named("talkToNpc")
    openings = named("merlins-crystal-lancelot-talk")
    require(talks and len(openings) == len(talks) + int(miss_first_talk) and
            all(event["target"]["id"] == 239 and event["outcome"] == "dispatched" and
                audit_tile(event["before"]) in LANCELOT_APPROACHES for event in talks),
            "Lancelot must receive Talk-to only from mapped upstairs approaches")
    real_openings = openings[int(miss_first_talk):]
    require(all(sent["before"]["tick"] == opened["state"]["tick"] and sent["parameters"]["npcIndex"] == opened["npcIndex"] and
                opened["npcId"] == 239 for sent, opened in zip(talks, real_openings)),
            "The recorded Lancelot opening attempts must match their dispatches")
    timeouts = []
    for opening, next_opening in zip(openings, openings[1:]):
        between = events[events.index(opening) + 1:events.index(next_opening)]
        retry = next((event for event in between if event["name"] == "merlins-crystal-lancelot-retry" and
                      event["message"] == "Error: waitForCondition timed out" and
                      event["state"]["dialog"] is False and event["state"]["modal"] == -1 and
                      event["state"]["tick"] > opening["state"]["tick"]), None)
        require(retry is not None and not any(event["name"] == "clickDialogOption" for event in between),
                "Lancelot was contacted again without an observed timeout and closed dialogue")
        timeouts.append(retry)
    talk = talks[-1]
    choices = [event for event in named("clickDialogOption") if event["outcome"] == "dispatched"]
    proceed = "Click here to continue"
    require([event["option"] for event in choices] == [proceed, LANCELOT_INQUIRY] + [proceed] * 5 and
            (entry_journal is not None or events.index(journals[0]) < events.index(openings[0])) and
            events.index(talk) < events.index(choices[0]) < events.index(choices[-1]) <
            events.index(journals[1]) < events.index(marks[0]), "The inquiry or delivery briefing did not finish in order")
    pages = named("merlins-crystal-lancelot-page")
    require(len(pages) == 7 + (2 if fault == "A01" else 1 if fault == "D01" else 0) and
            "deliveries by boat from Catherby" in pages[-1]["page"], "The controller did not finish the Catherby delivery page")
    proof = {"talk": talk, "choices": choices, "attempts": pages, "journalReads": journals, "handoffTick": marks[0]["tick"]}
    if timeouts:
        proof.update(talkAttempts=openings, talkRetries=timeouts)
    climbs = [event for event in named("interactLoc") if event["parameters"]["locId"] == 1725 and event["outcome"] == "dispatched"]
    if initial["player"]["level"] == 0:
        require(len(climbs) == 1 and climbs[0]["parameters"]["optionIndex"] == 1 and
                (climbs[0]["parameters"]["x"], climbs[0]["parameters"]["z"]) == LANCELOT_STAIRS[:2],
                "The ground-floor account did not dispatch one climb via the mapped staircase")
        landing = next((event["before"] for event in events[events.index(climbs[0]) + 1:events.index(openings[0])]
                        if event.get("before") and event["before"].get("player") and audit_tile(event["before"]) == LANCELOT_LANDING), None)
        require(landing is not None, "The climb did not produce the mapped upstairs landing before Talk-to")
        proof.update({"climb": climbs[0], "landing": landing})
    else:
        require(not climbs, "An upstairs fixture used the ground-floor staircase")
    if fault in LANCELOT_STIMULI:
        stimuli = named("merlins-crystal-lancelot-stimulus")
        effects = ["talk-acknowledged-without-dialogue"] if miss_first_talk else LANCELOT_STIMULI[fault]
        require([event["effect"] for event in stimuli] == effects and
                all(event["scenario"] == fault for event in stimuli), f"Missing or unexpected {fault} Lancelot stimulus")
        proof["stimuli"] = stimuli
        if fault in ("N01", "N02"):
            require(stimuli[0]["locId"] == 1725 and tuple(stimuli[0]["stair"]) == LANCELOT_STAIRS[:2] and
                    stimuli[0]["before"]["player"]["plane"] == 0 and
                    stimuli[0]["before"]["tick"] < climbs[0]["before"]["tick"] < proof["landing"]["tick"],
                    "The staircase stimulus did not precede the verified climb and landing")
        if miss_first_talk:
            missed = stimuli[0]
            require(timeouts and openings[0]["npcId"] == 239 and openings[0]["success"] and
                    missed["npcIndex"] == openings[0]["npcIndex"] == talk["parameters"]["npcIndex"] and
                    missed["before"]["tick"] == openings[0]["state"]["tick"] and
                    audit_tile(missed["before"]) in LANCELOT_APPROACHES,
                    "The first Talk-to must time out before one completed Lancelot briefing")
        elif fault == "T01":
            require(stimuli[0]["npcIndex"] == stimuli[1]["npcIndex"] == talk["parameters"]["npcIndex"] and
                    stimuli[0]["before"]["tick"] < stimuli[1]["before"]["tick"], "The controller did not reacquire Sir Lancelot")
        if fault == "D01":
            require(stimuli[0]["phase"] == "first-lancelot-inquiry" and stimuli[0]["heldFrames"] > 0 and
                    stimuli[1]["reason"] == "stale_dialog", "Lancelot's menu did not reject the expired guard")
        if fault == "A01":
            inquiries = [event for event in pages if event["choice"] == LANCELOT_INQUIRY]
            require([event["success"] for event in inquiries] == [True, False, True] and
                    inquiries[1]["reason"] == "client_rejected" and stimuli[0]["pageId"] == stimuli[1]["pageId"],
                    "The two ineffective responses did not leave Lancelot's inquiry menu available")
        if fault == "R01":
            timeouts = [event for event in pages if event.get("reason") == "timeout"]
            require(len(timeouts) == 1 and "big rock sticking out into the sea" in timeouts[0]["page"] and
                    "There are two ways in that I know of" in stimuli[0]["text"] and
                    stimuli[0]["accepted"]["tick"] > stimuli[0]["before"]["tick"], "The route page did not precede the synthetic timeout")
        if fault == "R02":
            require([event["phase"] for event in stimuli] == ["first-lancelot-inquiry", "first-sea-entrance-page"] and
                    all(event["heldFrames"] > 0 and event["toTick"] > event["fromTick"] for event in stimuli) and
                    stimuli[0]["toTick"] <= choices[1]["before"]["tick"] and stimuli[1]["toTick"] <= choices[-2]["before"]["tick"],
                    "The held frames did not bracket the inquiry and the first route page")
    return proof


def pair_boundary(events, first_step):
    snapshot_name = {
        "start": "merlins-crystal-pair-accepted", "gawain": "merlins-crystal-pair-gawain",
        "lancelot": "merlins-crystal-pair-lancelot",
        "board-outbound": "merlins-crystal-pair-boarded",
        "land-keep": "merlins-crystal-pair-landed-keep",
        "reach-mordred": "merlins-crystal-pair-reached-mordred",
        "spare-mordred": "merlins-crystal-pair-spared-mordred",
        "leave-keep-door": "merlins-crystal-pair-left-keep",
        "board-return": "merlins-crystal-pair-boarded-return",
        "land-catherby": "merlins-crystal-pair-landed-catherby",
        "collect-bat-bones": "merlins-crystal-pair-collected-bones",
        "request-candle": "merlins-crystal-pair-requested-candle",
        "collect-wax": "merlins-crystal-pair-collected-wax",
        "trade-wax": "merlins-crystal-pair-traded-wax",
        "light-candle": "merlins-crystal-pair-lit-candle",
        "request-excalibur": "merlins-crystal-pair-requested-excalibur",
        "climb-jeweller": "merlins-crystal-pair-climbed-jeweller",
        "give-bread": "merlins-crystal-pair-exchanged-bread",
        "read-altar": "merlins-crystal-pair-read-altar",
        "bind-thrantax": "merlins-crystal-pair-bound-thrantax",
        "free-merlin": "merlins-crystal-pair-freed-merlin",
    }[first_step]
    snapshots = [event for event in events if event["name"] == snapshot_name]
    require(len(snapshots) == 1, f"The pair did not capture exactly one live {first_step} state")
    carried = snapshots[0]
    boundary = events.index(carried) + 1
    mark = events[boundary]
    require(mark["name"] == "merlins-crystal-handoff" and mark["step"] == first_step and
            mark["tick"] == carried["tick"] and mark["evidence"]["state"]["revision"] == carried["revision"],
            f"The {first_step} snapshot differs from the first handoff")
    return carried, events[:boundary + 1], events[boundary + 1:]


def exercise(game, case, initial):
    config = seed_config(case)
    keep_exit = case["steps"] == ["leave-keep-door"]
    exit_bat_pair = case["steps"] == ["leave-keep-door", "collect-bat-bones"]
    x, z, plane = tile(initial)
    # Ordinary lower-floor exits can already be under attack when the client attaches.
    lower_exit = (keep_exit or exit_bat_pair) and plane < 2 and 2764 <= x <= 2775 and 3396 <= z <= 3407
    login_hits = verify_entry(initial, config,
                              allow_knight_login=lower_exit and "currentHitpoints" not in config)
    fault = case["fixture"].get("fault")
    fault_at = fault["at"] if fault else None
    preparation = case["steps"] == ["prepare"]
    prepare_start_pair = case["steps"] == ["prepare", "start"]
    start_gawain_pair = case["steps"] == ["start", "gawain"]
    gawain_lancelot_pair = case["steps"] == ["gawain", "lancelot"]
    court_pair = start_gawain_pair or gawain_lancelot_pair
    lancelot_outbound_pair = case["steps"] == ["lancelot", "board-outbound"]
    outbound_landing_pair = case["steps"] == ["board-outbound", "land-keep"]
    landing_mordred_pair = case["steps"] == ["land-keep", "reach-mordred"]
    mordred_fight_pair = case["steps"] == ["reach-mordred", "spare-mordred"]
    fight_exit_pair = case["steps"] == ["spare-mordred", "leave-keep-door"]
    fight_return_pair = case["steps"] == ["spare-mordred", "board-return"]
    return_landing_pair = case["steps"] == ["board-return", "land-catherby"]
    catherby_bat_pair = case["steps"] == ["land-catherby", "collect-bat-bones"]
    bat_candle_pair = case["steps"] == ["collect-bat-bones", "request-candle"]
    candle_wax_pair = case["steps"] == ["request-candle", "collect-wax"]
    wax_trade_pair = case["steps"] == ["collect-wax", "trade-wax"]
    trade_light_pair = case["steps"] == ["trade-wax", "light-candle"]
    light_excalibur_pair = case["steps"] == ["light-candle", "request-excalibur"]
    excalibur_jeweller_pair = case["steps"] == ["request-excalibur", "climb-jeweller"]
    excalibur_bread_pair = case["steps"] == ["request-excalibur", "give-bread"]
    jeweller_bread_pair = case["steps"] == ["climb-jeweller", "give-bread"]
    bread_altar_pair = case["steps"] == ["give-bread", "read-altar"]
    altar_ritual_pair = case["steps"] == ["read-altar", "bind-thrantax"]
    ritual_release_pair = case["steps"] == ["bind-thrantax", "free-merlin"]
    release_reward_pair = case["steps"] == ["free-merlin", "claim-reward"]
    observed_pair = (prepare_start_pair or court_pair or lancelot_outbound_pair or outbound_landing_pair or
                     landing_mordred_pair or mordred_fight_pair or fight_exit_pair or fight_return_pair or exit_bat_pair
                     or return_landing_pair or catherby_bat_pair or bat_candle_pair or candle_wax_pair or wax_trade_pair
                     or trade_light_pair or light_excalibur_pair or excalibur_jeweller_pair or excalibur_bread_pair
                     or jeweller_bread_pair or bread_altar_pair or altar_ritual_pair or ritual_release_pair or release_reward_pair)
    dual_pair_fault = observed_pair and not prepare_start_pair and fault_at == "--".join(case["steps"])
    faulted_steps = case["steps"] if dual_pair_fault else (fault_at,)
    preparation_fault = fault["id"] if (preparation or prepare_start_pair) and fault and fault["at"] == "prepare" else None
    bat_bones = case["steps"] == ["collect-bat-bones"]
    bat_fault = fault["id"] if (bat_bones or exit_bat_pair or catherby_bat_pair or bat_candle_pair) and "collect-bat-bones" in faulted_steps else None
    wax = case["steps"] == ["collect-wax"]
    wax_fault = fault["id"] if (wax or candle_wax_pair or wax_trade_pair) and "collect-wax" in faulted_steps else None
    trade = case["steps"] == ["trade-wax"]
    trade_fault = fault["id"] if (trade or wax_trade_pair or trade_light_pair) and "trade-wax" in faulted_steps else None
    lighting = case["steps"] == ["light-candle"]
    light_fault = fault["id"] if (lighting or trade_light_pair or light_excalibur_pair) and "light-candle" in faulted_steps else None
    empty_bank = fault and fault["id"] == "I02" and fault["at"] == "prepare" and case["steps"][0] == "prepare"
    outbound = case["steps"] == ["board-outbound"]
    outbound_fault = fault["id"] if (outbound or lancelot_outbound_pair or outbound_landing_pair) and "board-outbound" in faulted_steps else None
    landing = case["steps"] == ["land-keep"]
    landing_fault = fault["id"] if (landing or outbound_landing_pair or landing_mordred_pair) and "land-keep" in faulted_steps else None
    interrupt_voyage = outbound_landing_pair and case["fixture"].get("interruptVoyage", False)
    mordred = case["steps"] == ["reach-mordred"]
    mordred_fault = fault["id"] if (mordred or landing_mordred_pair or mordred_fight_pair) and "reach-mordred" in faulted_steps else None
    fight = case["steps"] == ["spare-mordred"]
    fight_fault = fault["id"] if (fight or mordred_fight_pair or fight_exit_pair or fight_return_pair) and "spare-mordred" in faulted_steps else None
    journal_combat = (mordred or keep_exit) and case["fixture"].get("journalCombat", False)
    exit_fault = fault["id"] if (keep_exit or fight_exit_pair or exit_bat_pair) and "leave-keep-door" in faulted_steps else None
    return_boarding = case["steps"] == ["board-return"]
    return_fault = fault["id"] if (return_boarding or fight_return_pair or return_landing_pair) and "board-return" in faulted_steps else None
    catherby = case["steps"] == ["land-catherby"]
    catherby_fault = fault["id"] if (catherby or return_landing_pair or catherby_bat_pair) and "land-catherby" in faulted_steps else None
    interrupt_return = return_landing_pair and case["fixture"].get("interruptReturnVoyage", False)
    candle = case["steps"] == ["request-candle"]
    candle_fault = fault["id"] if (candle or bat_candle_pair or candle_wax_pair) and "request-candle" in faulted_steps else None
    excalibur = case["steps"] == ["request-excalibur"]
    excalibur_fault = fault["id"] if (excalibur or light_excalibur_pair or excalibur_jeweller_pair or excalibur_bread_pair) and "request-excalibur" in faulted_steps else None
    jeweller = case["steps"] == ["climb-jeweller"]
    jeweller_fault = fault["id"] if (jeweller or excalibur_jeweller_pair or jeweller_bread_pair) and "climb-jeweller" in faulted_steps else None
    bread_exchange = case["steps"] == ["give-bread"]
    bread_fault = fault["id"] if (bread_exchange or excalibur_bread_pair or jeweller_bread_pair or bread_altar_pair) and "give-bread" in faulted_steps else None
    altar_reading = case["steps"] == ["read-altar"]
    altar_fault = fault["id"] if (altar_reading or bread_altar_pair or altar_ritual_pair) and "read-altar" in faulted_steps else None
    thrantax = case["steps"] == ["bind-thrantax"]
    thrantax_fault = fault["id"] if (thrantax or altar_ritual_pair or ritual_release_pair) and "bind-thrantax" in faulted_steps else None
    crystal_release = case["steps"] == ["free-merlin"]
    crystal_fault = fault["id"] if (crystal_release or ritual_release_pair or release_reward_pair) and "free-merlin" in faulted_steps else None
    reward = case["steps"] == ["claim-reward"]
    reward_fault = fault["id"] if (reward or release_reward_pair) and "claim-reward" in faulted_steps else None
    completed_rerun = case["steps"] == ["rerun-complete"]
    rerun_fault = fault["id"] if completed_rerun and fault and fault["at"] == "rerun-complete" else None
    acceptance = case["steps"] == ["start"]
    acceptance_fault = fault["id"] if (acceptance or prepare_start_pair or start_gawain_pair) and "start" in faulted_steps else None
    gawain = case["steps"] == ["gawain"]
    gawain_fault = fault["id"] if (gawain or court_pair) and "gawain" in faulted_steps else None
    lancelot = case["steps"] == ["lancelot"]
    lancelot_fault = fault["id"] if (lancelot or gawain_lancelot_pair or lancelot_outbound_pair) and "lancelot" in faulted_steps else None
    miss_first_lancelot_talk = lancelot_fault == "T01" and case["fixture"].get("missFirstLancelotTalk", False)
    scenario = "decline" if case["id"] == "declined-morgan-retry" else fight_fault
    if fault and not (empty_bank or preparation_fault or bat_fault or wax_fault or trade_fault or light_fault
                      or outbound_fault or landing_fault or mordred_fault or fight_fault or exit_fault
                      or return_fault or catherby_fault or candle_fault or excalibur_fault or jeweller_fault or bread_fault or altar_fault
                      or thrantax_fault or crystal_fault or reward_fault or rerun_fault or acceptance_fault or gawain_fault or lancelot_fault):
        raise RuntimeError(f"Fixture {case['id']} requires the planned {fault['id']} runtime stimulus")
    if empty_bank:
        require(not any(config.get(key) for key in ("bank", "inventory", "equipment", "coins")),
                "The empty-bank case requires an empty bank, backpack, equipment and coin purse")
    if wax or candle_wax_pair or wax_trade_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        repelled = case["values"].get("hive") == "repelled"
        require(start_vars.get(ARTHUR) == 4 and start_vars.get(REPELLED_HIVE, 0) == int(repelled) and
                (candle_wax_pair or start_vars.get(COMPONENTS, 0) & WAX_REQUEST_MASK),
                "Wax collection started without the expected saved journal, request or hive state")
    if trade or wax_trade_pair or trade_light_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        trade_bits = start_vars.get(COMPONENTS, 0)
        resumed_trade = case["values"].get("exchange") == "already-exchanged"
        require(start_vars.get(ARTHUR) == 4 and trade_bits == config["varps"].get(str(COMPONENTS), 0) and
                bool(trade_bits & WAX_REQUEST_MASK) == (not resumed_trade),
                "The wax exchange started with the wrong saved journal or request")
    if lighting or light_excalibur_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        light_bits = start_vars.get(COMPONENTS, 0)
        require(start_vars.get(ARTHUR) == 4 and light_bits == config["varps"].get(str(COMPONENTS), 0) and
                not light_bits & WAX_REQUEST_MASK, "Candle lighting started without the saved exchange")
    if outbound or lancelot_outbound_pair or outbound_landing_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        seeded_destination = start_vars.get(CRATE_DESTINATION, 0)
        require(start_vars.get(ARTHUR) == (2 if lancelot_outbound_pair else 3) and
                seeded_destination == config["varps"].get(str(CRATE_DESTINATION), 0),
                "Outbound boarding loaded the wrong journal stage or saved destination")
    if landing or landing_mordred_pair:
        destination = saved_vars(game.directory / "initial.sav").get(CRATE_DESTINATION)
        require(destination == (CATHERBY_DESTINATION if landing_fault == "R01" else KEEP_DESTINATION),
                "Unexpected crate destination in the initial save")
    if return_boarding or catherby or return_landing_pair or catherby_bat_pair:
        seeded_destination = saved_vars(game.directory / "initial.sav").get(CRATE_DESTINATION)
        require(seeded_destination == config["varps"].get(str(CRATE_DESTINATION)), "Return start loaded the wrong destination")
    if catherby_bat_pair and bat_fault == "C01":
        require(config.get("currentHitpoints") == 12, "The low-health pair must seed 12 Hitpoints")
    if candle or bat_candle_pair or candle_wax_pair:
        initial_bits = saved_vars(game.directory / "initial.sav").get(COMPONENTS, 0)
        require(initial_bits == config["varps"].get(str(COMPONENTS), 0), "Unexpected initial candle request bits")
    if excalibur or light_excalibur_pair or excalibur_jeweller_pair or excalibur_bread_pair:
        initial_bits = saved_vars(game.directory / "initial.sav").get(COMPONENTS, 0)
        require(initial_bits == config["varps"].get(str(COMPONENTS), 0), "Unexpected initial Excalibur test bits")
        owned = [container for container in ("inventory", "equipment", "bank")
                 if item_counts(config.get(container, []))[35]]
        require(len(owned) == int(case["outcome"] == "block"), "The seeded sword ownership differs from the fixture outcome")
    if jeweller or jeweller_bread_pair:
        initial_bits = saved_vars(game.directory / "initial.sav").get(COMPONENTS, 0)
        require(initial_bits == config["varps"].get(str(COMPONENTS), 0) and
                initial_bits & EXCALIBUR_STARTED and not initial_bits & EXCALIBUR_REWARDED,
                "The initial Lady's test must be active and incomplete")
    if bread_exchange or bread_altar_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        bread_bits = start_vars.get(COMPONENTS, 0)
        require(start_vars.get(ARTHUR) == 4 and bread_bits == config["varps"].get(str(COMPONENTS), 0) and
                bread_bits & EXCALIBUR_STARTED and bool(bread_bits & EXCALIBUR_REWARDED) ==
                (case["id"] == "resume-with-excalibur"), "The saved Lady's test does not match the bread exchange fixture")
    if altar_reading or altar_ritual_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        altar_bits = start_vars.get(COMPONENTS, 0)
        require(start_vars.get(ARTHUR) == 4 and altar_bits == config["varps"].get(str(COMPONENTS), 0) and
                bool(altar_bits & ALTAR_MASK) == (case["id"] == "resume-words-memorised"),
                "The altar fixture started with the wrong journal or learned-words flag")
    if thrantax or ritual_release_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        entry_stage, initial_bits = start_vars.get(ARTHUR, 0), start_vars.get(COMPONENTS, 0)
        require(entry_stage in (4, 5) and entry_stage == config["varps"][str(ARTHUR)] and
                initial_bits == config["varps"][str(COMPONENTS)], "The ritual loaded the wrong journal or flags")
    if crystal_release or release_reward_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        require(start_vars.get(ARTHUR) == config["varps"][str(ARTHUR)] in (5, 6) and
                start_vars.get(COMPONENTS, 0) == config["varps"][str(COMPONENTS)], "The crystal loaded the wrong journal or flags")
    if reward:
        start_vars = saved_vars(game.directory / "initial.sav")
        require(start_vars.get(ARTHUR) == 6 and start_vars.get(COMPONENTS, 0) == start_vars.get(GRAIL, 0) == 0,
                "The reward fixture must start with Merlin freed and Holy Grail untouched")
    if completed_rerun:
        start_vars = saved_vars(game.directory / "initial.sav")
        require(start_vars.get(ARTHUR) == 7 and start_vars.get(GRAIL, 0) == 0 and
                initial["questPoints"] == 6 and initial["questJournal"].get(GRAIL_JOURNAL) == "not-started",
                "The rerun must start after the six-point reward and before Holy Grail")
    if acceptance or prepare_start_pair or start_gawain_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        require(start_vars.get(ARTHUR, 0) == start_vars.get(COMPONENTS, 0) == start_vars.get(GRAIL, 0) == 0,
                "Acceptance must start with an untouched journal and component flags")
    if gawain or gawain_lancelot_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        require(start_vars.get(ARTHUR, 0) == 1 and start_vars.get(COMPONENTS, 0) == start_vars.get(GRAIL, 0) == 0,
                "Gawain must start with King Arthur's accepted quest and clean component flags")
    if lancelot or lancelot_outbound_pair:
        start_vars = saved_vars(game.directory / "initial.sav")
        require(start_vars.get(ARTHUR, 0) == 2 and start_vars.get(COMPONENTS, 0) == start_vars.get(GRAIL, 0) == 0,
                "Lancelot must start after Gawain's briefing with clean component flags")

    last = case["steps"][-1]
    terminal = last in FINAL_STEPS
    env = {} if terminal else {"RS_MERLINS_BENCH_BOUNDARY": last}
    route = case["fixture"].get("route", {
        ("request-candle", "collect-wax"): "request-candle",
        ("collect-wax", "trade-wax"): "collect-wax",
        ("trade-wax", "light-candle"): "trade-wax",
    }.get(tuple(case["steps"]), last if candle or trade else None))
    if route:
        env["RS_MERLINS_BENCH_ROUTE"] = route
    preload = [PROJECT / "boundary.ts"]
    if observed_pair:
        preload.append(PROJECT / "pair-observation.ts")
        env["RS_MERLINS_PAIR_HANDOFF"] = case["steps"][0]
    if completed_rerun:
        preload.append(PROJECT / "completed-rerun.ts")
        if rerun_fault == "R02":
            env["RS_MERLINS_RERUN_FAULT"] = rerun_fault
    if wax_fault in WAX_STIMULI:
        preload.append(PROJECT / "wax-faults.ts")
        env["RS_MERLINS_WAX_FAULT"] = wax_fault
    if trade_fault in TRADE_STIMULI:
        preload.append(PROJECT / "trade-wax-faults.ts")
        env["RS_MERLINS_TRADE_WAX_FAULT"] = trade_fault
    if light_fault in LIGHT_STIMULI:
        preload.append(PROJECT / "light-candle-faults.ts")
        env["RS_MERLINS_LIGHT_CANDLE_FAULT"] = light_fault
    if bat_fault in BAT_STIMULI:
        preload.append(PROJECT / "bat-bones-faults.ts")
        env["RS_MERLINS_BAT_BONES_FAULT"] = bat_fault
    if preparation_fault in PREPARATION_BANK_STIMULI:
        preload.append(PROJECT / "prepare-bank-faults.ts")
        env["RS_MERLINS_PREP_BANK_FAULT"] = preparation_fault
    if outbound_fault in BOARDING_STIMULI:
        preload.append(PROJECT / "return-board-faults.ts")
        env["RS_MERLINS_OUTBOUND_BOARD_FAULT"] = outbound_fault
    if landing_fault in LANDING_STIMULI or outbound_landing_pair and landing_fault == "R01":
        preload.append(PROJECT / "landing-faults.ts")
        env["RS_MERLINS_LANDING_FAULT"] = landing_fault
        if interrupt_voyage:
            env["RS_MERLINS_INTERRUPT_OUTBOUND_VOYAGE"] = "1"
    if mordred_fault in MORDRED_STIMULI or journal_combat:
        preload.append(PROJECT / "mordred-faults.ts")
        env["RS_MERLINS_MORDRED_FAULT"] = mordred_fault or exit_fault
        if journal_combat:
            env["RS_MERLINS_MORDRED_JOURNAL_COMBAT"] = "1"
    if scenario in FIGHT_STIMULI:
        preload.append(PROJECT / "fight-faults.ts")
        env["RS_MERLINS_FIGHT_FAULT"] = scenario
    if exit_fault in EXIT_STIMULI:
        preload.append(PROJECT / "exit-faults.ts")
        env["RS_MERLINS_EXIT_FAULT"] = exit_fault
    if return_fault in BOARDING_STIMULI:
        preload.append(PROJECT / "return-board-faults.ts")
        env["RS_MERLINS_RETURN_BOARD_FAULT"] = return_fault
    if catherby_fault in CATHERBY_STIMULI:
        preload.append(PROJECT / "catherby-faults.ts")
        env["RS_MERLINS_CATHERBY_FAULT"] = catherby_fault
    elif catherby_fault in LANDING_STIMULI:
        preload.append(PROJECT / "landing-faults.ts")
        env["RS_MERLINS_LANDING_FAULT"] = catherby_fault
    if interrupt_return:
        if catherby_fault not in LANDING_STIMULI:
            preload.append(PROJECT / "landing-faults.ts")
        env["RS_MERLINS_INTERRUPT_RETURN_VOYAGE"] = "1"
    if candle_fault in CANDLE_STIMULI:
        preload.append(PROJECT / "candle-faults.ts")
        env["RS_MERLINS_CANDLE_FAULT"] = candle_fault
    if excalibur_fault in EXCALIBUR_STIMULI:
        preload.append(PROJECT / "excalibur-faults.ts")
        env["RS_MERLINS_EXCALIBUR_FAULT"] = excalibur_fault
    if jeweller_fault in JEWELLER_STIMULI:
        preload.append(PROJECT / "jeweller-faults.ts")
        env["RS_MERLINS_JEWELLER_FAULT"] = jeweller_fault
    if bread_fault in BREAD_STIMULI:
        preload.append(PROJECT / "give-bread-faults.ts")
        env["RS_MERLINS_GIVE_BREAD_FAULT"] = bread_fault
    if altar_fault in ALTAR_STIMULI:
        preload.append(PROJECT / "altar-faults.ts")
        env["RS_MERLINS_ALTAR_FAULT"] = altar_fault
    if thrantax_fault in RITUAL_STIMULI:
        preload.append(PROJECT / "thrantax-faults.ts")
        env["RS_MERLINS_THRANTAX_FAULT"] = thrantax_fault
        if thrantax_fault == "D01":
            env["RS_MERLINS_THRANTAX_ORDER"] = case["values"]["choice-order"]
    if crystal_fault in CRYSTAL_STIMULI:
        preload.append(PROJECT / "crystal-faults.ts")
        env["RS_MERLINS_CRYSTAL_FAULT"] = crystal_fault
    if reward_fault in REWARD_STIMULI:
        preload.append(PROJECT / "reward-faults.ts")
        env["RS_MERLINS_REWARD_FAULT"] = reward_fault
    if acceptance_fault in START_STIMULI:
        preload.append(PROJECT / "start-faults.ts")
        env["RS_MERLINS_START_FAULT"] = acceptance_fault
    if gawain_fault in GAWAIN_STIMULI:
        preload.append(PROJECT / "gawain-faults.ts")
        env["RS_MERLINS_GAWAIN_FAULT"] = gawain_fault
    if lancelot_fault in LANCELOT_STIMULI:
        preload.append(PROJECT / "lancelot-faults.ts")
        env["RS_MERLINS_LANCELOT_FAULT"] = lancelot_fault
        if miss_first_lancelot_talk:
            env["RS_MERLINS_LANCELOT_MISS_FIRST_TALK"] = "1"
    prior = None
    if preparation_fault in ("H01", "H02"):
        prior = start_preparation_prior_task(game, preparation_fault, initial)
    if journal_combat:
        setup_env = {"RS_MERLINS_JOURNAL_KNIGHT_PLANE": str(tile(initial)[2])}
        require(game.start_script(PROJECT / "mordred-journal-setup.ts", env=setup_env,
                                  log="knight-fixture.log").wait(timeout=30) == 0,
                "The journal fixture did not start Knight combat; see knight-fixture.log")
        ready = [event for event in audit_events(game.directory / "knight-fixture.log")
                 if event["name"] == "merlins-crystal-knight-fixture-ready"]
        require(len(ready) == 1 and ready[0]["knightId"] == 237 and ready[0]["state"]["player"]["inCombat"],
                "The fixture did not observe live Renegade Knight combat before the controller started")
    controller = game.start_script(MANIFEST["script"], preload=preload, env=env)
    if preparation_fault == "H02":
        process, signal, _ = prior
        bank_open = game.wait_for_state(lambda s: s["bank"]["isOpen"], timeout=30)
        pending = signal.with_suffix(".pending")
        pending.write_text(str(bank_open["tick"]))
        pending.replace(signal)
        require(process.wait(timeout=15) == 0, "The held prior-task result did not settle after quest dispatch")
    code = controller.wait(timeout=1800)
    if fight and case["outcome"] == "block":
        return verify_fight_block(list(audit_events(game.directory / "task.log")), initial, game.state(), code)
    if excalibur and case["outcome"] == "block":
        require(code == 0, "The character who already owned Excalibur did not stop cleanly")
        proof = verify_excalibur_request(list(audit_events(game.directory / "task.log")), initial, game.state(),
                                        initial_bits, None, owned[0])
        return {"outcome": "block", "reason": EXCALIBUR_OWNED, "checks": {"protected-state": proof}}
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
    if empty_bank and not (preparation or prepare_start_pair):
        result["faults"] = {"I02": verify_empty_bank(audit)}
    if preparation or prepare_start_pair:
        preparation_audit, prepared = audit, live
        if prepare_start_pair:
            snapshots = [event for event in audit if event["name"] == "merlins-crystal-pair-prepared"]
            require(len(snapshots) == 1, "The pair did not record exactly one prepared state")
            prepared = snapshots[0]
            cut = audit.index(prepared) + 1
            mark = audit[cut]
            require(mark["name"] == "merlins-crystal-handoff" and mark["step"] == "prepare" and
                    mark["tick"] == prepared["tick"] and mark["evidence"]["state"]["revision"] == prepared["revision"],
                    "The prepared state does not match the first controller handoff")
            preparation_audit = audit[:cut + 1]
            result["preparedState"] = prepared
        proof = verify_preparation_run(preparation_audit, initial, prepared, config, preparation_fault, prior)
        result["preparation"] = proof
        result["restartWorldAtCheckpoint"] = True
        if preparation_fault:
            result["faults"] = {preparation_fault: proof}
    if bat_bones:
        proof = verify_bat_bones(audit, initial, live, bat_fault)
        result["batBones"] = proof
        result["restartWorldAtCheckpoint"] = True
        if bat_fault:
            result["faults"] = {bat_fault: proof}
    if wax:
        proof = verify_wax_collection(audit, initial, live, case, wax_fault, repelled)
        result["waxCollection"] = proof
        result["restartWorldAtCheckpoint"] = True
        if wax_fault:
            result["faults"] = {wax_fault: proof}
    if trade:
        proof = verify_wax_trade(audit, initial, live, case, trade_fault, trade_bits)
        result["waxTrade"] = proof
        result["restartWorldAtCheckpoint"] = True
        if trade_fault:
            result["faults"] = {trade_fault: proof}
    if lighting:
        proof = verify_candle_lighting(audit, initial, live, case, light_fault, light_bits)
        result["candleLighting"] = proof
        result["restartWorldAtCheckpoint"] = True
        if light_fault:
            result["faults"] = {light_fault: proof}
    if outbound:
        proof = verify_outbound_boarding(audit, initial, live, outbound_fault, seeded_destination)
        result["outboundBoarding"] = proof
        result["restartWorldAtCheckpoint"] = True
        if outbound_fault:
            result["faults"] = {outbound_fault: proof}
    if landing:
        proof = verify_keep_landing(audit, initial, live, landing_fault)
        result.update(keepLanding=proof, restartWorldAtCheckpoint=True)
        if landing_fault:
            result["faults"] = {landing_fault: proof}
    if mordred:
        proof = verify_mordred_arrival(audit, initial, live, mordred_fault, journal_combat=journal_combat)
        if journal_combat:
            require(proof["stimuli"][0]["hit"]["sourceIndex"] == ready[0]["knightIndex"] and
                    ready[0]["state"]["tick"] <= proof["stimuli"][0]["before"]["tick"],
                    "The withheld journal did not follow the verified Knight fixture setup")
            proof["journalCombatSetup"] = ready[0]
        result.update(mordredArrival=proof, restartWorldAtCheckpoint=True)
        if mordred_fault:
            result["faults"] = {mordred_fault: proof}
    if fight:
        proof = verify_mordred_fight(audit, initial, live, scenario)
        result.update(mordredFight=proof, restartWorldAtCheckpoint=True)
        if fight_fault:
            result["faults"] = {fight_fault: proof}
    if keep_exit:
        proof = verify_keep_exit(audit, initial, live, exit_fault)
        if login_hits:
            proof["verifiedLoginHits"] = login_hits
        if journal_combat:
            cut = [e for e in audit if e.get("effect") == "journal-withheld-during-knight-combat"]
            require(len(cut) == 1 and cut[0]["hit"]["sourceIndex"] == ready[0]["knightIndex"] and
                    ready[0]["state"]["tick"] <= cut[0]["before"]["tick"] and
                    audit_tile(cut[0]["before"])[2] == 0 and "journalRecovery" in proof,
                    "The exit did not exercise and recover from a ground-floor Knight interrupting the journal")
            proof["journalCombatSetup"] = ready[0]
            proof["withheldJournal"] = cut[0]
        result["keepExit"] = proof
        result["restartWorldAtCheckpoint"] = True
        if exit_fault:
            result["faults"] = {exit_fault: proof}
    if return_boarding:
        proof = verify_return_boarding(audit, initial, live, return_fault)
        proof["seededDestination"] = seeded_destination
        result["returnBoarding"] = proof
        result["restartWorldAtCheckpoint"] = True
        if return_fault:
            result["faults"] = {return_fault: proof}
    if catherby:
        proof = verify_catherby_landing(audit, initial, live, seeded_destination, catherby_fault)
        result["catherbyLanding"] = proof
        if catherby_fault:
            result["faults"] = {catherby_fault: proof}
    if candle:
        proof = verify_candle_request(audit, initial, live, initial_bits, candle_fault)
        result["candleRequest"] = proof
        if candle_fault:
            result["faults"] = {candle_fault: proof}
    if excalibur:
        proof = verify_excalibur_request(audit, initial, live, initial_bits, excalibur_fault)
        result["excaliburRequest"] = proof
        if excalibur_fault:
            result["faults"] = {excalibur_fault: proof}
    if jeweller:
        proof = verify_jeweller_climb(audit, initial, live, initial_bits, jeweller_fault)
        result["jewellerClimb"] = proof
        if jeweller_fault:
            result["faults"] = {jeweller_fault: proof}
    if bread_exchange:
        proof = verify_bread_exchange(audit, initial, live, case, bread_fault, bread_bits)
        result["breadExchange"] = proof
        result["restartWorldAtCheckpoint"] = True
        if bread_fault:
            result["faults"] = {bread_fault: proof}
    if altar_reading:
        proof = verify_altar_reading(audit, initial, live, altar_fault, altar_bits)
        result["altarReading"] = proof
        result["restartWorldAtCheckpoint"] = True
        if altar_fault:
            result["faults"] = {altar_fault: proof}
    if thrantax:
        proof = verify_binding(audit, initial, live, case, entry_stage, initial_bits, thrantax_fault)
        result["thrantaxBinding"] = proof
        if thrantax_fault:
            result["faults"] = {thrantax_fault: proof}
    if crystal_release:
        proof = verify_crystal_release(audit, initial, live, case, config, crystal_fault)
        result["crystalRelease"] = proof
        # Wait for the world to finish persisting before copying the checkpoint.
        result["restartWorldAtCheckpoint"] = True
        if crystal_fault:
            result["faults"] = {crystal_fault: proof}
    if reward:
        proof = verify_reward(audit, initial, live, case, reward_fault)
        if reward_fault == "R01":
            repeat_code = game.start_script(MANIFEST["script"], log="reward-repeat.log").wait(timeout=60)
            repeat_audit = list(audit_events(game.directory / "reward-repeat.log"))
            after = game.state()
            require(repeat_code == 0 and not any(e["kind"] == "action" for e in repeat_audit) and
                    after["questPoints"] == live["questPoints"] and after["questJournal"] == live["questJournal"] and
                    item_counts(after["inventory"]) == item_counts(live["inventory"]) and
                    item_counts(after["equipment"]) == item_counts(live["equipment"]) and
                    tile(after) == tile(live) and after["modalInterface"] == -1 and not after["dialog"]["isOpen"],
                    "The same-account restart after the delayed receipt repeated or changed an effect")
            proof["repeat"] = {"controllerExit": repeat_code, "actions": 0, "questPoints": after["questPoints"],
                               "grail": after["questJournal"][GRAIL_JOURNAL], "tile": tile(after)}
        result["rewardClaim"] = proof
        result["restartWorldAtCheckpoint"] = True
        if reward_fault:
            result["faults"] = {reward_fault: proof}
    if completed_rerun:
        proof = verify_completed_rerun(audit, initial, live, rerun_fault)
        result["completedRerun"] = proof
        result["restartWorldAtCheckpoint"] = True
        if rerun_fault:
            result["faults"] = {rerun_fault: proof}
    if acceptance or prepare_start_pair:
        proof = (verify_start(audit[cut:], prepared, live, acceptance_fault, paired=True) if prepare_start_pair else
                 verify_start(audit, initial, live, acceptance_fault))
        require(not prepare_start_pair or recorded[0]["tick"] < recorded[1]["tick"] and
                audit_tile(recorded[1]["evidence"]["state"]) == tile(live),
                "The pair did not finish at the observed acceptance handoff")
        result["questAcceptance"] = proof
        result["restartWorldAtCheckpoint"] = True
        if acceptance_fault:
            result["faults"] = {acceptance_fault: proof}
    if gawain:
        proof = verify_gawain(audit, initial, live, gawain_fault)
        result["gawainInquiry"] = proof
        result["restartWorldAtCheckpoint"] = True
        if gawain_fault:
            result["faults"] = {gawain_fault: proof}
    if court_pair:
        carried, first_audit, second_audit = pair_boundary(audit, case["steps"][0])
        if start_gawain_pair:
            acceptance_proof = verify_start(first_audit, initial, carried, acceptance_fault)
            gawain_proof = verify_gawain(second_audit, carried, live, gawain_fault,
                                         entry_journal=acceptance_proof["journalRead"])
            result.update(acceptedState=carried, questAcceptance=acceptance_proof, gawainInquiry=gawain_proof)
            proofs = {"start": acceptance_proof, "gawain": gawain_proof}
        else:
            gawain_proof = verify_gawain(first_audit, initial, carried, gawain_fault)
            lancelot_proof = verify_lancelot(second_audit, carried, live, lancelot_fault,
                                             entry_journal=gawain_proof["journalReads"][-1],
                                             miss_first_talk=miss_first_lancelot_talk)
            result.update(gawainState=carried, gawainInquiry=gawain_proof, lancelotBriefing=lancelot_proof)
            proofs = {"gawain": gawain_proof, "lancelot": lancelot_proof}
        require(recorded[0]["tick"] < recorded[1]["tick"] and audit_tile(recorded[1]["evidence"]["state"]) == tile(live),
                "The pair did not advance from the first handoff to the observed final tile")
        result["restartWorldAtCheckpoint"] = True
        if fault:
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if lancelot_outbound_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "lancelot")
        briefing = verify_lancelot(first_audit, initial, carried, lancelot_fault,
                                   miss_first_talk=miss_first_lancelot_talk)
        boarding = verify_outbound_boarding(second_audit, carried, live, outbound_fault, seeded_destination, paired=True)
        require(recorded[0]["tick"] < boarding["pierTravel"]["before"]["tick"] < recorded[1]["tick"],
                "The pier journey did not follow the live Lancelot handoff")
        result.update(lancelotState=carried, lancelotBriefing=briefing, outboundBoarding=boarding,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"lancelot": briefing, "board-outbound": boarding}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if outbound_landing_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "board-outbound")
        boarding = verify_outbound_boarding(first_audit, initial, carried, outbound_fault, seeded_destination)
        arrival = verify_keep_landing(second_audit, carried, live, landing_fault, paired=True,
                                       interrupt_voyage=interrupt_voyage)
        require(boarding["cutAtTick"] < arrival["cutAtTick"], "The Keep landing did not follow the live boarding handoff")
        result.update(outboundState=carried, outboundBoarding=boarding, keepLanding=arrival,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"board-outbound": boarding, "land-keep": arrival}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if landing_mordred_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "land-keep")
        landing_proof = verify_keep_landing(first_audit, initial, carried, landing_fault)
        arrival = verify_mordred_arrival(second_audit, carried, live, mordred_fault)
        require(landing_proof["cutAtTick"] < arrival["climbActions"][0]["before"]["tick"] < arrival["cutAtTick"],
                "The stairs were not climbed between the live Keep landing and Mordred room handoffs")
        result.update(landedState=carried, keepLanding=landing_proof, mordredArrival=arrival,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"land-keep": landing_proof, "reach-mordred": arrival}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if mordred_fight_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "reach-mordred")
        arrival = verify_mordred_arrival(first_audit, initial, carried, mordred_fault)
        fight_proof = verify_mordred_fight(second_audit, carried, live, scenario)
        require(arrival["cutAtTick"] < fight_proof["firstAttackTick"] < fight_proof["cutAtTick"],
                "Mordred's fight did not follow the live room handoff")
        result.update(mordredRoomState=carried, mordredArrival=arrival, mordredFight=fight_proof,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"reach-mordred": arrival, "spare-mordred": fight_proof}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if fight_exit_pair or fight_return_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "spare-mordred")
        fight_proof = verify_mordred_fight(first_audit, initial, carried, scenario)
        departure = (verify_keep_exit(second_audit, carried, live, exit_fault) if fight_exit_pair else
                     verify_return_boarding(second_audit, carried, live, return_fault))
        require(fight_proof["cutAtTick"] < recorded[-1]["tick"],
                "Departure must follow Morgan's verified journal handoff")
        result.update(morganState=carried, mordredFight=fight_proof, restartWorldAtCheckpoint=True)
        result["keepExit" if fight_exit_pair else "returnBoarding"] = departure
        if fault:
            proofs = {"spare-mordred": fight_proof, last: departure}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if exit_bat_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "leave-keep-door")
        departure = verify_keep_exit(first_audit, initial, carried, exit_fault)
        collection = verify_bat_bones(second_audit, carried, live, bat_fault, from_prior_handoff=True)
        require(carried["tick"] <= collection["cutAtTick"], "The collection handoff preceded the verified exit")
        if login_hits:
            departure["verifiedLoginHits"] = login_hits
        result.update(outsideKeepState=carried, keepExit=departure, batBones=collection, restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"leave-keep-door": departure, "collect-bat-bones": collection}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if return_landing_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "board-return")
        boarding = verify_return_boarding(first_audit, initial, carried, return_fault)
        boarding["seededDestination"] = seeded_destination
        landing_proof = verify_catherby_landing(second_audit, carried, live, KEEP_DESTINATION, catherby_fault,
                                                 paired=True, interrupted=interrupt_return)
        require(carried["tick"] < recorded[-1]["tick"], "Catherby landing must follow the live boarding handoff")
        result.update(returnCrateState=carried, returnBoarding=boarding, catherbyLanding=landing_proof,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"board-return": boarding, "land-catherby": landing_proof}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if catherby_bat_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "land-catherby")
        landing_proof = verify_catherby_landing(first_audit, initial, carried, seeded_destination, catherby_fault)
        collection = verify_bat_bones(second_audit, carried, live, bat_fault, from_prior_handoff=True)
        require(carried["tick"] < collection["cutAtTick"], "The bones handoff must follow the Catherby landing")
        if not collection["alreadyCarried"]:
            require(len(collection["approaches"]) == 1 and
                    audit_tile(collection["approaches"][0]["landed"]) in BAT_APPROACHES and
                    carried["tick"] <= collection["approaches"][0]["before"]["tick"] <
                    collection["approaches"][0]["landed"]["tick"] <= collection["attacks"][0]["before"]["tick"],
                    "The controller did not travel from Catherby to a mapped bat approach before combat")
        result.update(catherbyState=carried, catherbyLanding=landing_proof, batBones=collection,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"land-catherby": landing_proof, "collect-bat-bones": collection}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if bat_candle_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "collect-bat-bones")
        collection = verify_bat_bones(first_audit, initial, carried, bat_fault)
        candle_request = verify_candle_request(second_audit, carried, live, initial_bits, candle_fault)
        require(carried["tick"] < candle_request["talks"][0]["tick"] < recorded[-1]["tick"] and
                collection["boneCount"] == item_counts(live["inventory"])[BAT_BONES] == 1,
                "The candle request did not carry one set of bones from the collection handoff")
        result.update(batBonesState=carried, batBones=collection, candleRequest=candle_request,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"collect-bat-bones": collection, "request-candle": candle_request}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if candle_wax_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "request-candle")
        candle_request = verify_candle_request(first_audit, initial, carried, initial_bits, candle_fault)
        collection = verify_wax_collection(second_audit, carried, live, case, wax_fault, repelled, paired=True)
        require(carried["tick"] < collection["cutAtTick"] and collection["waxCount"] == 1,
                "The wax collection did not follow the confirmed request and finish with exactly one bucket")
        result.update(candleRequestState=carried, candleRequest=candle_request, waxCollection=collection,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"request-candle": candle_request, "collect-wax": collection}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if wax_trade_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "collect-wax")
        collection = verify_wax_collection(first_audit, initial, carried, case, wax_fault, repelled)
        exchange = verify_wax_trade(second_audit, carried, live, case, trade_fault, trade_bits, paired=True)
        require(collection["waxCount"] == exchange["waxBefore"] == 1 and exchange["waxAfter"] == 0 and
                carried["tick"] < exchange["talks"][0]["before"]["tick"] < exchange["cutAtTick"],
                "The trade did not spend the one wax bucket carried from the collection handoff")
        result.update(waxCollectionState=carried, waxCollection=collection, waxTrade=exchange,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"collect-wax": collection, "trade-wax": exchange}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if trade_light_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "trade-wax")
        exchange = verify_wax_trade(first_audit, initial, carried, case, trade_fault, trade_bits)
        lit = verify_candle_lighting(second_audit, carried, live, case, light_fault, trade_bits & ~WAX_REQUEST_MASK)
        require(exchange["candlesAfter"] == lit["unlitBefore"] == 1 and lit["unlitAfter"] == 0 and
                lit["litAfter"] == 1 and carried["tick"] < lit["uses"][0]["before"]["tick"] < lit["cutAtTick"],
                "The lighting phase did not use the unlit candle from the exchange handoff")
        result.update(waxTradeState=carried, waxTrade=exchange, candleLighting=lit, restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"trade-wax": exchange, "light-candle": lit}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if light_excalibur_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "light-candle")
        lit = verify_candle_lighting(first_audit, initial, carried, case, light_fault, light_bits)
        request = verify_excalibur_request(second_audit, carried, live, initial_bits, excalibur_fault, paired=True)
        require(lit["litAfter"] == item_counts(live["inventory"])[LIT_BLACK_CANDLE] == 1 and
                carried["tick"] < request["talk"]["tick"] < recorded[-1]["tick"] and
                audit[-1]["name"] == "merlins-crystal-handoff" and audit[-1]["step"] == "request-excalibur",
                "The controller did not carry the lit candle to the Lady and stop at her test handoff")
        result.update(candleLightingState=carried, candleLighting=lit, excaliburRequest=request,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"light-candle": lit, "request-excalibur": request}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if excalibur_jeweller_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "request-excalibur")
        request = verify_excalibur_request(first_audit, initial, carried, initial_bits, excalibur_fault)
        entry, ladder_audit = verify_entry_from_lake(second_audit, carried)
        test_bits = (initial_bits & ~EXCALIBUR_PROGRESS_MASK) | EXCALIBUR_STARTED | BEGGAR_DECLINED
        climb = verify_jeweller_climb(ladder_audit, carried, live, test_bits, jeweller_fault)
        require(entry["entry"]["state"]["tick"] < climb["landingTick"] < recorded[-1]["tick"] and
                audit[-1]["name"] == "merlins-crystal-handoff" and audit[-1]["step"] == "climb-jeweller",
                "The ladder did not finish the upstairs scene after the lake and door handoffs")
        result.update(excaliburRequestState=carried, excaliburRequest=request, jewellerEntry=entry,
                      jewellerClimb=climb, restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"request-excalibur": request, "climb-jeweller": climb}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if excalibur_bread_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "request-excalibur")
        request = verify_excalibur_request(first_audit, initial, carried, initial_bits, excalibur_fault)
        test_bits = (initial_bits & ~EXCALIBUR_PROGRESS_MASK) | EXCALIBUR_STARTED
        exchange = verify_bread_exchange(second_audit, carried, live, case, bread_fault, test_bits, paired=True)
        require(carried["tick"] < exchange["doors"][0]["before"]["tick"] < exchange["cutAtTick"],
                "The bread exchange did not follow the confirmed lake handoff")
        result.update(excaliburRequestState=carried, excaliburRequest=request, breadExchange=exchange,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"request-excalibur": request, "give-bread": exchange}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if jeweller_bread_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "climb-jeweller")
        climb = verify_jeweller_climb(first_audit, initial, carried, initial_bits, jeweller_fault)
        exchange = verify_bread_exchange(second_audit, carried, live, case, bread_fault, initial_bits, paired=True)
        require(carried["tick"] < exchange["descents"][0]["before"]["tick"] < exchange["cutAtTick"],
                "The bread exchange did not descend from the confirmed upstairs handoff")
        result.update(jewellerClimbState=carried, jewellerClimb=climb, breadExchange=exchange,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"climb-jeweller": climb, "give-bread": exchange}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if bread_altar_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "give-bread")
        exchange = verify_bread_exchange(first_audit, initial, carried, case, bread_fault, bread_bits)
        reading = verify_altar_reading(second_audit, carried, live, altar_fault, bread_bits | EXCALIBUR_REWARDED,
                                       paired=True)
        require(exchange["cutAtTick"] < reading["cutAtTick"] and item_counts(live["inventory"])[EXCALIBUR] == 1,
                "The altar checkpoint did not carry the verified sword from the exchange")
        result.update(breadExchangeState=carried, breadExchange=exchange, altarReading=reading,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"give-bread": exchange, "read-altar": reading}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if altar_ritual_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "read-altar")
        reading = verify_altar_reading(first_audit, initial, carried, altar_fault, altar_bits)
        binding = verify_binding(second_audit, carried, live, case, 4, altar_bits | ALTAR_MASK, thrantax_fault,
                                  after_altar=True)
        cut = second_audit[-1]
        require(reading["cutAtTick"] < binding["summonTicks"][0] < recorded[-1]["tick"] and
                cut["name"] == "merlins-crystal-handoff" and cut["step"] == "bind-thrantax" and
                cut["tick"] == recorded[-1]["tick"], "The ritual did not stop after using the verified altar handoff")
        result.update(altarReadingState=carried, altarReading=reading, thrantaxBinding=binding,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"read-altar": reading, "bind-thrantax": binding}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if ritual_release_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "bind-thrantax")
        binding = verify_binding(first_audit, initial, carried, case, entry_stage, initial_bits, thrantax_fault,
                                 sword_recovery=crystal_fault == "I02")
        crystal_config = {**config, "varps": {**config["varps"], str(ARTHUR): 5}}
        release = verify_crystal_release(second_audit, carried, live, case, crystal_config, crystal_fault,
                                         after_binding=True)
        require(carried["tick"] < release["dispatches"][0]["before"]["tick"] < recorded[-1]["tick"],
                "The crystal strike did not follow the verified binding handoff")
        result.update(thrantaxBindingState=carried, thrantaxBinding=binding, crystalRelease=release,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"bind-thrantax": binding, "free-merlin": release}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if release_reward_pair:
        carried, first_audit, second_audit = pair_boundary(audit, "free-merlin")
        release = verify_crystal_release(first_audit, initial, carried, case, config, crystal_fault)
        claim = verify_reward(second_audit, carried, live, case, reward_fault, after_release=True)
        require(carried["tick"] < claim["dispatch"]["before"]["tick"] < claim["handoffTick"],
                "The reward did not follow the verified release and descent")
        result.update(crystalReleaseState=carried, crystalRelease=release, rewardClaim=claim,
                      restartWorldAtCheckpoint=True)
        if fault:
            proofs = {"free-merlin": release, "claim-reward": claim}
            result["faults"] = {fault["id"]: proofs if dual_pair_fault else proofs[fault_at]}
    if lancelot:
        proof = verify_lancelot(audit, initial, live, lancelot_fault, miss_first_talk=miss_first_lancelot_talk)
        result["lancelotBriefing"] = proof
        result["restartWorldAtCheckpoint"] = True
        if lancelot_fault:
            result["faults"] = {lancelot_fault: proof}
    if last in ("reach-mordred", "spare-mordred") and live["player"]["combat"]["inCombat"]:
        # The game can keep logout locked after the final combat action.
        checkpoint_tile = tile(live)
        ready = game.wait_for_state(
            lambda state: tile(state) == checkpoint_tile and not state["player"]["combat"]["inCombat"]
            and state["tick"] >= live["tick"] + COMBAT_LOGOUT_TICKS, timeout=18)
        result["saveReadyTick"] = ready["tick"]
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
    if case["outcome"] == "pass":
        for step in case["steps"]:
            stage = JOURNAL_AFTER.get(step, stage)
    require(variables.get(ARTHUR, 0) == stage, "Saved journal stage differs from the required handoff")
    bits = variables.get(COMPONENTS, 0)
    last = case["steps"][-1]
    if last in COMPONENT_AFTER and case["outcome"] == "pass":
        mask, value = COMPONENT_AFTER[last]
        require(bits & mask == value, "Saved quest component bits differ from the required handoff")
    require(variables.get(GRAIL, 0) == 0, "Holy Grail advanced during Merlin's Crystal")
    require(reloaded["questJournal"].get(JOURNAL) == journal_status(stage), "Relogged journal differs from the save")
    require(live["questPoints"] == reloaded["questPoints"], "Quest points changed across reload")
    require(item_counts(live["inventory"]) == item_counts(reloaded["inventory"]), "Inventory changed across reload")
    require(item_counts(live["equipment"]) == item_counts(reloaded["equipment"]), "Equipment changed across reload")
    checkpoint = {"journalStage": stage, "componentBits": bits, "questPoints": reloaded["questPoints"],
                  "liveTile": tile(live), "reloadedTile": tile(reloaded)}
    if last == "collect-bat-bones":
        bones = item_counts(reloaded["inventory"])[BAT_BONES]
        destination = CATHERBY_DESTINATION if "land-catherby" in case["steps"] else config["varps"].get(str(CRATE_DESTINATION), 0)
        require(stage == 4 and bones > 0 and tile(live) == tile(reloaded) and reloaded["modalInterface"] == -1 and
                not reloaded["dialog"]["isOpen"], "The bat-bones checkpoint was not preserved on reload")
        require(bits == config["varps"].get(str(COMPONENTS), 0) and
                variables.get(CRATE_DESTINATION, 0) == destination,
                "Collection changed saved component flags or the crate destination")
        checkpoint["batBones"] = bones
        if "land-catherby" in case["steps"]:
            checkpoint["crateDestination"] = destination
    if last == "collect-wax":
        wax = item_counts(reloaded["inventory"])[30]
        expected_bits = config["varps"].get(str(COMPONENTS), 0)
        if "request-candle" in case["steps"]:
            expected_bits |= WAX_REQUEST_MASK
        require(stage == 4 and wax > 0 and tile(live) == tile(reloaded) and
                not reloaded["dialog"]["isOpen"] and reloaded["modalInterface"] == -1,
                "The wax checkpoint was not preserved across reload")
        require(bits == expected_bits and bits & WAX_REQUEST_MASK and variables.get(REPELLED_HIVE, 0) == 0 and
                variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "The wax swap changed saved quest flags or failed to reset the hive")
        checkpoint["waxBucket"] = wax
        checkpoint["emptyBucket"] = item_counts(reloaded["inventory"])[1925]
        checkpoint["repelledHiveFlag"] = variables.get(REPELLED_HIVE, 0)
    if last == "trade-wax":
        inventory = item_counts(reloaded["inventory"])
        resumed = case["values"].get("exchange") == "already-exchanged"
        require(stage == 4 and inventory[UNLIT_BLACK_CANDLE] == 1 and inventory[WAX_BUCKET] == int(resumed) and
                tile(live) == tile(reloaded) and reloaded["modalInterface"] == -1 and not reloaded["dialog"]["isOpen"] and
                not reloaded["dialog"]["isWaiting"],
                "The exact wax exchange was not preserved on reload")
        require(bits == config["varps"].get(str(COMPONENTS), 0) & ~WAX_REQUEST_MASK and
                variables.get(REPELLED_HIVE, 0) == 0 and
                variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "The exchange changed an unrelated saved flag or left the wax request set")
        checkpoint["waxBucket"] = inventory[WAX_BUCKET]
        checkpoint["unlitBlackCandle"] = inventory[UNLIT_BLACK_CANDLE]
        checkpoint["waxRequestActive"] = bool(bits & WAX_REQUEST_MASK)
        checkpoint["repelledHiveFlag"] = variables.get(REPELLED_HIVE, 0)
    if last == "light-candle":
        inventory = item_counts(reloaded["inventory"])
        resumed = case["values"].get("candle") == "already-lit"
        traded = "trade-wax" in case["steps"]
        expected_bits = config["varps"].get(str(COMPONENTS), 0)
        if traded:
            expected_bits &= ~WAX_REQUEST_MASK
            require(inventory[WAX_BUCKET] == int(case["values"].get("exchange") == "already-exchanged"),
                    "The pair did not preserve the expected wax count across lighting and reload")
            checkpoint["waxBucket"] = inventory[WAX_BUCKET]
            checkpoint["waxRequestActive"] = bool(bits & WAX_REQUEST_MASK)
        require(stage == 4 and inventory[LIT_BLACK_CANDLE] == inventory[TINDERBOX] == 1 and
                inventory[UNLIT_BLACK_CANDLE] == int(resumed) and tile(live) == tile(reloaded) and
                reloaded["modalInterface"] == -1 and not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"],
                "The lit candle and its tinderbox were not preserved on reload")
        require(bits == expected_bits and
                variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0) and
                variables.get(REPELLED_HIVE, 0) == config["varps"].get(str(REPELLED_HIVE), 0),
                "Candle lighting changed saved quest flags")
        checkpoint["litBlackCandle"] = inventory[LIT_BLACK_CANDLE]
        checkpoint["unlitBlackCandle"] = inventory[UNLIT_BLACK_CANDLE]
        checkpoint["tinderbox"] = inventory[TINDERBOX]
    if last == "prepare":
        require(tile(live) == tile(reloaded) and reloaded["modalInterface"] == -1 and not reloaded["dialog"]["isOpen"],
                "Preparation reloaded at a different tile or in an open interface")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "Preparation changed saved quest component flags")
        checkpoint["preparedLoadout"] = verify_preparation(reloaded)
    if last == "board-outbound":
        require(tile(live) == tile(reloaded) == CRATE_INTERIOR, "The outbound crate interior was not preserved across reload")
        require(variables.get(CRATE_DESTINATION) == CATHERBY_DESTINATION, "The saved destination advanced beyond boarding")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "Boarding changed other quest component flags")
        checkpoint["crateDestination"] = CATHERBY_DESTINATION
    if last == "land-keep":
        require(tile(live) == tile(reloaded) == KEEP_LANDING, "The Keep landing was not preserved across reload")
        require(variables.get(CRATE_DESTINATION) == KEEP_DESTINATION, "The saved crate destination is not the Keep")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "The crate scene changed other component flags")
        checkpoint["crateDestination"] = KEEP_DESTINATION
    if last == "reach-mordred":
        require(tile(live) == tile(reloaded) == MORDRED_ROOM, "The save did not reload in Sir Mordred's room")
        require(not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"] and reloaded["modalInterface"] == -1,
                "An interface was open on reload in Sir Mordred's room")
        require(variables.get(CRATE_DESTINATION) == KEEP_DESTINATION, "The route changed the saved crate destination")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "The route changed other quest component flags")
        checkpoint["crateDestination"] = KEEP_DESTINATION
    if last == "spare-mordred":
        require(in_mordred_room(reloaded) and tile(live) == tile(reloaded), "The save changed rooms after Mordred's fight")
        require(not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"] and reloaded["modalInterface"] == -1,
                "An interface was open on reload after Morgan's instructions")
        require(variables.get(CRATE_DESTINATION) == KEEP_DESTINATION, "Mordred's fight changed the saved crate destination")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "Mordred's fight changed other quest component flags")
        checkpoint["crateDestination"] = KEEP_DESTINATION
    if last == "leave-keep-door":
        require(tile(live) == tile(reloaded) and tile(reloaded) in KEEP_EXIT_TILES,
                "The exact outside tile was not preserved across reload")
        require(variables.get(CRATE_DESTINATION) == KEEP_DESTINATION, "The exit changed the saved crate destination")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "The exit changed other quest component flags")
        checkpoint["crateDestination"] = KEEP_DESTINATION
    if last == "board-return":
        require(tile(live) == tile(reloaded) == CRATE_INTERIOR, "The return crate interior was not preserved across reload")
        require(variables.get(CRATE_DESTINATION) == KEEP_DESTINATION, "The return voyage moved the saved destination beyond boarding")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "Boarding changed other quest component flags")
        checkpoint["crateDestination"] = KEEP_DESTINATION
    if last == "land-catherby":
        require(tile(live) == tile(reloaded) == CATHERBY_LANDING, "The Catherby landing was not preserved across reload")
        require(not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"] and
                reloaded["modalInterface"] == -1, "The voyage reloaded with an open interface")
        require(variables.get(CRATE_DESTINATION) == CATHERBY_DESTINATION, "The saved crate destination is not Catherby")
        require(bits == config["varps"].get(str(COMPONENTS), 0), "The voyage changed other quest component flags")
        checkpoint["crateDestination"] = CATHERBY_DESTINATION
    if last == "request-candle":
        require(tile(live) == tile(reloaded), "The candle shop position changed across reload")
        require(bits == (config["varps"].get(str(COMPONENTS), 0) | WAX_REQUEST_MASK),
                "The candle request changed other component bits")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "The candle request changed the saved crate destination")
        if "collect-bat-bones" in case["steps"]:
            bones = item_counts(reloaded["inventory"])[BAT_BONES]
            require(stage == 4 and bones == 1 and not reloaded["dialog"]["isOpen"] and
                    not reloaded["dialog"]["isWaiting"] and reloaded["modalInterface"] == -1,
                    "The candle shop checkpoint did not reload with the collected bones and closed dialogue")
            checkpoint.update(batBones=bones, waxRequestActive=bool(bits & WAX_REQUEST_MASK))
    if last == "request-excalibur":
        entry = config["varps"].get(str(COMPONENTS), 0)
        expected = entry if case["outcome"] == "block" else (entry & ~EXCALIBUR_PROGRESS_MASK) | EXCALIBUR_STARTED
        require(bits == expected, "The Excalibur request did not preserve the unrelated component bits")
        require(tile(live) == tile(reloaded), "The lake position changed across reload")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "The Excalibur request changed the saved crate destination")
        if "light-candle" in case["steps"]:
            inventory = item_counts(reloaded["inventory"])
            require(stage == 4 and inventory[LIT_BLACK_CANDLE] == inventory[TINDERBOX] == 1 and
                    inventory[UNLIT_BLACK_CANDLE] == int(case["values"].get("candle") == "already-lit") and
                    not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"] and
                    reloaded["modalInterface"] == -1 and inventory[EXCALIBUR] == 0,
                    "The saved request lost the candle or tinderbox or advanced beyond the lake")
            checkpoint.update(litBlackCandle=inventory[LIT_BLACK_CANDLE], tinderbox=inventory[TINDERBOX],
                              unlitBlackCandle=inventory[UNLIT_BLACK_CANDLE], testActive=bool(bits & EXCALIBUR_STARTED))
    if last == "climb-jeweller":
        require(tile(live) == tile(reloaded) == JEWELLER_UPSTAIRS, "The upstairs landing changed across reload")
        expected = config["varps"].get(str(COMPONENTS), 0)
        if "request-excalibur" in case["steps"]:
            expected = (expected & ~EXCALIBUR_PROGRESS_MASK) | EXCALIBUR_STARTED | BEGGAR_DECLINED
            inventory = item_counts(reloaded["inventory"])
            require(stage == 4 and inventory[BREAD] == 1 and inventory[EXCALIBUR] == 0 and
                    not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"] and
                    reloaded["modalInterface"] == -1, "The paired ladder reload lost bread or advanced beyond the refusal")
            checkpoint.update(testActive=bool(bits & EXCALIBUR_STARTED), beggarDeclined=bool(bits & BEGGAR_DECLINED),
                              bread=inventory[BREAD])
        require(bits == expected, "The ladder changed the saved test flags")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "The ladder changed the saved crate destination")
    if last == "give-bread":
        inventory = item_counts(reloaded["inventory"])
        entry_bits = config["varps"].get(str(COMPONENTS), 0)
        if "request-excalibur" in case["steps"]:
            entry_bits = (entry_bits & ~EXCALIBUR_PROGRESS_MASK) | EXCALIBUR_STARTED
        require(stage == 4 and inventory[EXCALIBUR] == 1 and inventory[BREAD] == int(bool(entry_bits & EXCALIBUR_REWARDED)) and
                tile(live) == tile(reloaded) and tile(reloaded)[2] == 0 and reloaded["modalInterface"] == -1 and
                not reloaded["dialog"]["isOpen"], "Reload did not preserve the ground-floor sword exchange")
        require(bits == entry_bits | EXCALIBUR_REWARDED and
                variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0) and
                variables.get(REPELLED_HIVE, 0) == config["varps"].get(str(REPELLED_HIVE), 0),
                "The bread exchange changed a saved flag other than the sword reward")
        checkpoint["bread"] = inventory[BREAD]
        checkpoint["excalibur"] = inventory[EXCALIBUR]
        checkpoint["rewarded"] = bool(bits & EXCALIBUR_REWARDED)
    if last == "read-altar":
        entry_bits = config["varps"].get(str(COMPONENTS), 0)
        paired = "give-bread" in case["steps"]
        require(stage == 4 and tile(live) == tile(reloaded) and
                (tile(reloaded) in ALTAR_APPROACHES or paired and entry_bits & ALTAR_MASK) and
                reloaded["modalInterface"] == -1 and not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"],
                "Reload did not preserve the altar handoff position and closed interfaces")
        if paired:
            entry_bits |= EXCALIBUR_REWARDED
            inventory = item_counts(reloaded["inventory"])
            require(inventory[EXCALIBUR] == 1 and inventory[BREAD] == 0,
                    "The altar save did not retain the sword from the bread exchange")
            checkpoint.update(excalibur=inventory[EXCALIBUR], bread=inventory[BREAD], rewarded=bool(bits & EXCALIBUR_REWARDED))
        require(bits == entry_bits | ALTAR_MASK and
                variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0) and
                variables.get(REPELLED_HIVE, 0) == config["varps"].get(str(REPELLED_HIVE), 0),
                "Reading the altar changed saved flags other than the learned words")
        checkpoint["wordsMemorised"] = bool(bits & ALTAR_MASK)
    if last == "bind-thrantax":
        require(tile(live) == tile(reloaded) == RITUAL_LANDING, "The saved ritual handoff moved across reload")
        require(bits == config["varps"].get(str(COMPONENTS), 0) & ~3, "Binding changed an unrelated quest component")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "Binding changed the saved crate destination")
        if "read-altar" in case["steps"]:
            items = item_counts(reloaded["inventory"])
            require(stage == 5 and items[EXCALIBUR] == items[LIT_BLACK_CANDLE] == items[BAT_BONES] == 1 and
                    not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"] and
                    reloaded["modalInterface"] == -1, "The paired ritual save lost supplies or retained an interface")
            checkpoint.update(excalibur=items[EXCALIBUR], litBlackCandle=items[LIT_BLACK_CANDLE],
                              batBones=items[BAT_BONES], bound=True)
    if last == "free-merlin":
        require(tile(live) == tile(reloaded) and tile(live) in CRYSTAL_STRIKE_TILES,
                "The save did not reload on a verified crystal approach")
        require(bits == 0 and variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "The release did not preserve the crate destination or clear the component flags")
    if last == "claim-reward":
        require(tile(live) == tile(reloaded) and bits == 0 and reloaded["modalInterface"] == -1 and
                not reloaded["dialog"]["isOpen"] and reloaded["questJournal"].get(GRAIL_JOURNAL) == "not-started",
                "The reward reload moved the player or changed the closed interface or Grail state")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0) and
                variables.get(160, 0) == config["varps"].get("160", 0), "The reward changed unrelated saved progress")
        checkpoint["grailStage"] = variables.get(GRAIL, 0)
    if case["steps"] == ["rerun-complete"]:
        initial_vars = saved_vars(game.directory / "initial.sav")
        require(all(variables.get(key, 0) == initial_vars.get(key, 0) for key in RERUN_SAVED_VARS),
                "The completed rerun changed saved quest variables")
        require(stage == 7 and tile(live) == tile(reloaded) and reloaded["questPoints"] == 6 and
                reloaded["questJournal"].get(GRAIL_JOURNAL) == "not-started" and reloaded["modalInterface"] == -1 and
                not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"],
                "The completed rerun did not reload at the same six-point, closed-interface state")
        checkpoint["grailStage"] = variables.get(GRAIL, 0)
        checkpoint["grailJournal"] = reloaded["questJournal"][GRAIL_JOURNAL]
        checkpoint["savedQuestVars"] = {key: variables.get(key, 0) for key in RERUN_SAVED_VARS}
    if last == "start":
        require(tile(live) == tile(reloaded) and bits == 0 and reloaded["modalInterface"] == -1 and not reloaded["dialog"]["isOpen"],
                "The acceptance reload changed position, component flags or interface state")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "Acceptance changed the saved crate destination")
        checkpoint["grailStage"] = variables.get(GRAIL, 0)
        if case["steps"] == ["prepare", "start"]:
            checkpoint["preparedLoadout"] = verify_preparation(reloaded)
    if last == "gawain":
        require(tile(live) == tile(reloaded) and bits == config["varps"].get(str(COMPONENTS), 0) and
                reloaded["modalInterface"] == -1 and not reloaded["dialog"]["isOpen"],
                "Gawain reload changed position, component flags, or interface state")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "Gawain changed the saved crate destination")
        checkpoint["grailStage"] = variables.get(GRAIL, 0)
    if last == "lancelot":
        require(tile(live) == tile(reloaded) and reloaded["player"]["level"] == 1 and
                bits == config["varps"].get(str(COMPONENTS), 0) and reloaded["modalInterface"] == -1 and
                not reloaded["dialog"]["isOpen"] and not reloaded["dialog"]["isWaiting"],
                "Lancelot reload changed position, component flags, or interface state")
        require(variables.get(CRATE_DESTINATION, 0) == config["varps"].get(str(CRATE_DESTINATION), 0),
                "Lancelot changed the saved crate destination")
        checkpoint["grailStage"] = variables.get(GRAIL, 0)
    return {"saved-checkpoint": checkpoint}
