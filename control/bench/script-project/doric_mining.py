"""One Doric delivery from an empty bank, with per-item I02 evidence."""

import json
from pathlib import Path
import time

from main import load_adapter
from suite import ROOT, require

# Reuse the same CRC-checked inventory reader as the Smithing bench.
STOCK_READER = "control/bench/projects/falador-steel-cannonballs/support.py"
stock = load_adapter(ROOT / STOCK_READER)
LEVELS = dict(Attack=99, Strength=99, Defence=99, Hitpoints=99, Mining=41)
PICK, COINS = 1275, 995
GEMS = (1617, 1619, 1621, 1623)  # mining_gem_table, uncut only
ITEMS = {
    434: ("Clay", 6, (2108, 2109)),
    436: ("Copper ore", 4, (2090, 2091)),
    440: ("Iron ore", 2, (2092, 2093)),
}
NEEDED = {item: count for item, (_, count, _) in ITEMS.items()}


def seed_config(case):
    return dict(skills=LEVELS, position=dict(x=2953, z=3451, level=0),
                inventory=[dict(id=PICK, count=1)], bank=[])


def prepare_game(game, case):
    probe = case["fixture"].get("probe")
    if probe == "iron-loss":
        return Path(__file__).with_name("doric-iron-loss.ts"), {"RS_BENCH_ACTOR": game.account}
    if probe:
        require(game.simulation is not None and probe in ("sapphire", "competition", "retry"), "Probe requires lockstep")
        game.simulation["miningProbe"] = {
            "sapphire": {"sapphire": True},
            "retry": {"misses": 2},
            "competition": {"exhaust": [list(ITEMS[item][2]) for item in (434, 440)]},
        }[probe]
    if game.simulation is not None:
        game.simulation["traceMining"] = True


def gems(bag):
    return {item: bag[item] for item in GEMS if bag.get(item, 0) > 0}


def mining_xp(state):
    return next(row["experience"] for row in state["skills"] if row["name"] == "Mining")


def observe_kit(game, task):
    """Observe actual quantities before consumption, even when the resolver reports success."""
    with (game.directory / "stock.jsonl").open("w") as stream:
        previous = None
        while task.poll() is None:
            state = game.state()
            if state and state.get("inGame") and state.get("skills"):
                bag = stock.counts(state["inventory"])
                held = {item: bag[item] for item in ITEMS}
                bonus = gems(bag)
                if (held, bonus) != previous:
                    sample = dict(tick=state["tick"], held=held, gems=bonus, miningXp=mining_xp(state),
                                  journal=state.get("questJournal", {}).get("7336"))
                    print(json.dumps(sample), file=stream, flush=True)
                    previous = held, bonus
                    if held == NEEDED and sample["journal"] == "in-progress":
                        return sample
            time.sleep(0.035)
    raise ValueError("No complete mining loadout observed before delivery, see task.log")


def mining_checks(case, rows, full):
    require(full["held"] == NEEDED and full["journal"] == "in-progress", "Missing pre-delivery kit")
    proofs = {}
    for item, (name, count, rocks) in ITEMS.items():
        events = [r for r in rows if r.get("goal") == name and r.get("source") == "doric-mine"
                  and r["name"] in ("requirement-source", "requirement-source-outcome", "requirement-satisfied")]
        require([r["name"] for r in events] == ["requirement-source", "requirement-source-outcome", "requirement-satisfied"],
                f"Missing or duplicate resolver evidence for {name}")
        start, outcome, satisfied = events
        require(start["before"] == outcome["before"] == 0 and start["requested"] == outcome["requested"] == count
                and start["path"] == outcome["path"] == [{"goal": name, "source": "doric-mine"}]
                and outcome["outcome"] == "complete" and outcome["remaining"] == satisfied["remaining"] == 0
                and outcome["acquired"] == outcome["after"] == satisfied["carried"] == count,
                f"Unresolved mining requirement for {name}")
        actions = [r for r in rows if r.get("kind") == "action" and r["name"] == "interactLoc"
                   and r["parameters"].get("optionIndex") == 1 and r.get("option", "Mine") == "Mine"
                   and r["outcome"] == "dispatched" and r["parameters"]["locId"] in rocks]
        require(actions and all(0 <= r["before"]["tick"] <= full["tick"] for r in actions),
                f"Missing matching mining dispatch for {name}")
        proofs[item] = {
            "source-doric-mine": dict(tick=actions[0]["before"]["tick"], path=start["path"],
                                      rockIds=sorted({r["parameters"]["locId"] for r in actions}),
                                      acquired=outcome["acquired"], remaining=satisfied["remaining"]),
            "required-items": dict(id=item, count=full["held"][item], tick=full["tick"]),
        }
    # Build the entire check set before the runner validates the selected I02 target.
    return {**proofs[case["supplyTarget"]["id"]], "all-mined": proofs}


def rewarded(state, bonus=None):
    bag = stock.counts(state["inventory"])
    expected = gems(bag) if bonus is None else bonus
    return (state.get("questJournal", {}).get("7336") == "complete" and state.get("questPoints") == 1
            and bag == {PICK: 1, COINS: 180, **expected})


def iron_loss_check(engine_log, rows, samples, kit_tick):
    """Match the one forced loss to the first iron dispatch and require a fresh attempt."""
    lost = [json.loads(line.removeprefix("IRON_LOSS ")) for line in engine_log.splitlines()
            if line.startswith("IRON_LOSS ")]
    require(len(lost) == 1 and lost[0]["target"] and lost[0]["depleted"], "Expected one active iron target loss")
    loss = lost[0]
    clicks = [row for row in rows if row.get("kind") == "action" and row.get("name") == "interactLoc"
              and row["outcome"] == "dispatched" and row["parameters"].get("optionIndex") == 1
              and row["parameters"].get("locId") in ITEMS[440][2]]
    require(len(clicks) >= 3, "Expected a retry and both iron ores after depletion")
    first = clicks[0]["parameters"]
    require((first["locId"], first["x"], first["z"]) == (loss["rock"], loss["x"], loss["z"]),
            "Depleted a different iron target")
    # Engine ticks and SDK ticks have different origins. Compare only client ticks here.
    start, retry = (row["before"]["tick"] for row in clicks[:2])
    gained = next((s["tick"] for s in samples if s["held"]["440"] > 0), None)
    require(gained is not None and start < retry < gained <= kit_tick and retry - start <= 150,
            "No timely iron retry before the first ore")
    return dict(loss=loss, firstTick=start, retryTick=retry, retryAfterTicks=retry - start,
                firstIronTick=gained, kitTick=kit_tick)


def exercise(game, case, initial):
    bag, worn, bank = stock.saved(game.directory / "initial.sav")
    require(bag == stock.counts(initial["inventory"]) == {PICK: 1} and not worn and not bank, "Expected only a pickaxe")
    levels = {s["name"]: s["baseLevel"] for s in initial["skills"] if s["name"] in LEVELS}
    require(levels == LEVELS and initial["questJournal"]["7336"] == "not-started" and initial["questPoints"] == 0,
            "Wrong mining fixture entry")
    task = game.start_script("control/tasks/quests/dorics-quest.ts")
    full = observe_kit(game, task)
    require(task.wait() == 0, "Doric controller failed, see task.log")
    # The journal can change a few frames before the Mining reward arrives.
    end = game.wait_for_state(lambda s: rewarded(s, full["gems"]) and mining_xp(s) > full["miningXp"])
    require(full["tick"] < end["tick"] and full["miningXp"] > mining_xp(initial), "No Mining gain before delivery")
    evidence = dict(quest="complete", questPointsGained=1, coins=180, oresConsumed=full["held"], gems=full["gems"],
                    gatheringXp=full["miningXp"] - mining_xp(initial), rewardXp=mining_xp(end) - full["miningXp"])
    rows = stock.events(game)
    checks = mining_checks(case, rows, full)
    if "iron-loss" in case["checks"]:
        samples = [json.loads(line) for line in (game.directory / "stock.jsonl").read_text().splitlines()]
        checks["iron-loss"] = iron_loss_check((game.directory / "engine.log").read_text(), rows, samples, full["tick"])
    return dict(outcome="pass", checks=checks,
                faults={"I02": dict(entryTick=initial["tick"], missing=NEEDED, bankEmpty=True)},
                handoffs=[dict(step=case["steps"][0], tick=end["tick"], evidence=evidence)])


def verify_reload(game, case, live, reloaded):
    require(rewarded(live) and rewarded(reloaded, gems(stock.counts(live["inventory"]))) and mining_xp(live) == mining_xp(reloaded),
            "Journal, points, coins, pickaxe or Mining XP changed across reload")
    saved = stock.check_reload(game, case, live, reloaded)
    require(not saved["bank"] and not saved["worn"], "Unexpected equipment or bank contents after delivery")
    return {"saved-checkpoint": dict(quest="complete", questPoints=reloaded["questPoints"], bag=saved["bag"],
                                     miningXp=mining_xp(reloaded), gems=gems(saved["bag"]), oresRemaining=0)}
