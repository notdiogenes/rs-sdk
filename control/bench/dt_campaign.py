"""Shared assertions for the seven Desert Treasure prerequisite bench projects."""
from collections import Counter
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE / 'script-project'))
from suite import require

spec = spec_from_file_location("dt_save_support", HERE / 'projects/falador-steel-cannonballs/support.py')
stock = module_from_spec(spec)
spec.loader.exec_module(stock)

MELEE = dict.fromkeys(("Attack", "Strength", "Defence", "Hitpoints"), 99)
counts, events, tile, saved = stock.counts, stock.events, stock.tile, stock.saved


def items(*ids):
    return [dict(id=i, count=1) if isinstance(i, int) else dict(id=i[0], count=i[1]) for i in ids]


def fixture(x, z, inventory, bank, skills=None, varps=None, level=0, equipment=None):
    return dict(position=dict(x=x, z=z, level=level), skills={**MELEE, **(skills or {})},
                inventory=inventory, bank=bank, varps=varps or {}, equipment=equipment or [])


def check_entry(game, config, initial, journal, expected_journal, expected_points):
    require(initial["inGame"] and not initial["player"]["isDead"], "No living player at entry")
    require(initial["player"]["hp"] == 99, "Expected unreduced entry health")
    levels = {s["name"]: s["baseLevel"] for s in initial["skills"]}
    require(all(levels[k] == v for k, v in MELEE.items()), "Wrong base melee or Hitpoints")
    require(all(levels[k] == v for k, v in config["skills"].items()), "Wrong fixture skill")
    require(initial["questJournal"][str(journal)] == expected_journal, "Wrong initial journal")
    require(initial["questPoints"] == expected_points, "Wrong initial points")
    require(tile(initial) == [config["position"][k] for k in ("x", "z", "level")], "Wrong entry tile")
    for key, observed in zip(("inventory", "equipment", "bank"), saved(game.directory / 'initial.sav')):
        expected = counts(config.get(key, []))
        require(observed == expected, f"Wrong saved {key} at entry")
        if key != "bank":
            require(counts(initial[key]) == expected, f"Wrong observed {key} at entry")


def checked_completion(state, journal, points, rewards=None, landing=None):
    require(state["inGame"] and not state["player"]["isDead"] and state["player"]["hp"] > 0,
            "Controller left a dead or disconnected player")
    require(state["questJournal"][str(journal)] == "complete" and state["questPoints"] == points,
            "Missing completed journal or unexpected quest points")
    require(not state["dialog"]["isOpen"] and not state["modalOpen"], "Outstanding dialogue or modal")
    if rewards:
        require(all(counts(state["inventory"])[int(item)] == qty for item, qty in rewards.items()),
                "Unexpected reward inventory")
    if landing is not None:
        require(tile(state) == list(landing), "Unexpected completion tile or plane")


def finish(game, script, initial, journal, points, rewards=None, landing=None):
    """Run the ordinary entry to observed completion. No scheduled runtime limit."""
    env = {game.scope["env"]: game.scope["stop"]} if game.scope else None
    task = game.start_script(script, env=env)
    require(task.wait() == 0, "Controller failed, see task.log")
    final = game.wait_for_state(lambda s: s["questJournal"][str(journal)] == "complete")
    checked_completion(final, journal, initial["questPoints"] + points, rewards, landing)
    rows = events(game)
    require(rows, "Missing controller audit events")
    return final, rows


def reload_check(live, reloaded, journal, rewards=None, landing=None):
    checked_completion(reloaded, journal, live["questPoints"], rewards, landing)
    require(tile(live) == tile(reloaded), "Saved tile differs from the live handoff")
    for key in ("inventory", "equipment"):
        require(counts(live[key]) == counts(reloaded[key]), key + " changed after reload")
    require(live["questJournal"] == reloaded["questJournal"], "Journal changed on reload")
    require({s["name"]:s["experience"] for s in live["skills"]} ==
            {s["name"]:s["experience"] for s in reloaded["skills"]}, "Experience changed on reload")
    return dict(quest="complete", points=reloaded["questPoints"], tile=tile(reloaded),
                inventory=counts(reloaded["inventory"]), equipment=counts(reloaded["equipment"]))
