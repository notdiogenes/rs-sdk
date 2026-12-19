"""Observe a single production furnace action in a disposable members world.

From a prepared repository root, run:
python3 control/bench/projects/falador-steel-cannonballs/probe.py cast
python3 control/bench/projects/falador-steel-cannonballs/probe.py steel

This is an exploratory probe, not a qualified bench cohort.
"""

import argparse
from collections import Counter
import json
from pathlib import Path
import secrets
import shutil
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
from local_game import LocalGame, digest
from suite import require, write

# One non-stackable item per slot. Use the minimum skill for each action.
RECIPES = {
    "steel": (30, [440, 453, 453], {2353: 1}),
    "cast": (35, [2353, 4], {2: 4, 4: 1}),
}


def snapshot(state):
    require(state and state.get("inGame") and state.get("player"), "No live player")
    player = state["player"]
    counts = Counter()
    for item in state["inventory"]:
        counts[item["id"]] += item["count"]
    smithing = next(s for s in state["skills"] if s["name"] == "Smithing")
    return {
        "tick": state["tick"],
        "tile": [player["worldX"], player["worldZ"], player["level"]],
        "smithing": smithing,
        "items": dict(counts),
        "messages": [m["text"] for m in state.get("gameMessages", []) if m["type"] == 0],
    }


def probe(game, action, completed_quest):
    level, supplies, expected = RECIPES[action]
    config = {
        "position": {"x": 2974, "z": 3368, "level": 0},
        "skills": {"Smithing": level},
        "inventory": [{"id": item, "count": 1} for item in supplies],
        # mcannon_complete in server/engine/test/fixtures/cannon-ownership.ts
        "varps": {0: 11} if completed_quest else {},
    }
    receipt = {"action": action, "seed": config, "outcome": "incomplete",
               "controller": digest(ROOT / "control/tasks/falador-steel-cannonballs.ts")}
    path = game.directory / "probe.json"
    write(path, receipt)
    try:
        with game.started(config) as initial:
            first = receipt["initial"] = snapshot(initial)
            receipt["version"] = game.version
            require(first["tile"] == [2974, 3368, 0], "Unexpected spawn")
            require(first["items"] == Counter(supplies), "Unexpected starting inventory")
            require(first["smithing"]["level"] == level, "Unexpected Smithing level")
            write(path, receipt)
            worker = game.start_script(HERE / "probe.ts", (action,))
            receipt["exit"] = worker.wait()
            live = receipt["live"] = snapshot(game.state())
            write(path, receipt)
            require(receipt["exit"] == 0, "Furnace action failed, inspect task.log and live messages")
            require(live["tick"] > first["tick"], "No advancing game tick")
            require(live["items"] == expected, f"Unexpected live inventory: {live['items']}")
            after = receipt["reloaded"] = snapshot(game.reload())
            receipt["saved"] = digest(game.directory / "checkpoint.sav")
            require(after["items"] == expected, f"Unexpected saved inventory: {after['items']}")
        receipt["outcome"] = "observed"
        print(json.dumps(receipt, indent=2))
    except Exception as error:
        receipt.update(outcome="failed", error=str(error))
        raise
    finally:
        write(path, receipt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=RECIPES)
    parser.add_argument("--engine", type=Path, default=ROOT)
    parser.add_argument("--bun", default="bun")
    parser.add_argument("--completed-quest", action="store_true",
                        help="Also seed Dwarf Cannon completion for a comparison run")
    args = parser.parse_args()
    engine = args.engine.resolve()
    bun = shutil.which(args.bun)
    require(bun, "Install the CI-pinned Bun version or pass --bun")
    require((engine / "server/engine/data/pack").is_dir(), "Use a packed engine checkout")
    directory = Path(tempfile.mkdtemp(prefix=f"falador-{args.action}-")).resolve()
    print(f"Local evidence: {directory / 'probe.json'}", flush=True)
    game = LocalGame(ROOT, engine, str(Path(bun).resolve()), directory, None, "fp" + secrets.token_hex(4))
    probe(game, args.action, args.completed_quest)


if __name__ == "__main__":
    main()
