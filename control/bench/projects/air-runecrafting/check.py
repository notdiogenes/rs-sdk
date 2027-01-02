"""Two stocked Air trips on a fresh disposable local world, with saved-bank proof."""
import argparse
import json
import secrets
from pathlib import Path
import sys
from time import monotonic

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
from local_game import LocalGame
from main import load_adapter
from suite import require

stock = load_adapter(ROOT / "control/bench/projects/falador-steel-cannonballs/support.py")
LEVELS = dict(Attack=99, Strength=99, Defence=99, Hitpoints=99, Runecraft=25)
BANK = (3012, 3355, 0)
ESSENCE, TALISMAN, AIR = 1436, 1438, 556
TASK = "control/tasks/craft-air-runes.ts"


def verify_position(state):
    require(stock.at(stock.tile(state), BANK, 4), "Not at Falador East Bank")


def xp(state):
    return next(s["experience"] for s in state["skills"] if s["name"] == "Runecraft")


def run(directory, bun, clock):
    directory.mkdir(parents=True, exist_ok=False)
    game = LocalGame(ROOT, ROOT, bun, directory, None, "sp" + secrets.token_hex(5)[:9])
    if clock == "lockstep":
        game.simulate(101, [], None)
    fixture = dict(skills=LEVELS, position=dict(zip(("x", "z", "level"), BANK)),
                   bank=[dict(id=ESSENCE, count=32), dict(id=TALISMAN, count=1)])
    start = monotonic()
    with game.started(fixture) as initial:
        verify_position(initial)
        require({s["name"]: s["baseLevel"] for s in initial["skills"] if s["name"] in LEVELS} == LEVELS,
                "Incorrect account baseline")
        require(game.start_script(TASK).wait() == 0, "Air controller failed; see task.log")
        live = game.wait_for_state(lambda s: not s["bank"]["isOpen"] and
                                   stock.counts(s["inventory"]) == {TALISMAN: 1} and
                                   xp(s) == xp(initial) + 4000)
        verify_position(live)
        rows = stock.events(game)
        batches = [r for r in rows if r["name"] == "runecraft-batch-confirmed"]
        require([(r["rune"], r["essenceUsed"], r["runesCrafted"], r["xpGained"]) for r in batches]
                == [("Air", 27, 81, 3375), ("Air", 5, 15, 625)], "Incorrect batches")
        require(any(r["name"] == "runecraft-essence-exhausted" and r["essence"] == r["bankEssence"] == 0
                    for r in rows), "No observed exhaustion proof")
        reloaded = game.reload()
        verify_position(reloaded)
        require(xp(reloaded) == xp(live), "XP did not survive reload")
        bag, _, bank = stock.saved(directory / "checkpoint.sav")
        require(bag == {TALISMAN: 1} and bank == {AIR: 96}, "Incorrect saved inventory or bank")
        evidence = dict(clock=clock, durationSeconds=round(monotonic()-start, 2), gameVersion=game.version,
                        startingXp=xp(initial), finalXp=xp(reloaded), batches=[{k:r[k] for k in
                        ("rune","essenceUsed","runesCrafted","xpGained")} for r in batches],
                        finalTile=stock.tile(reloaded), bank=dict(bank), inventory=dict(bag))
        (directory / "result.json").write_text(json.dumps(evidence, indent=2) + "\n")
        print(json.dumps(evidence), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--bun", default="bun")
    parser.add_argument("--clock", choices=["lockstep", "realtime"], required=True)
    args = parser.parse_args()
    run(args.directory.resolve(), args.bun, args.clock)
