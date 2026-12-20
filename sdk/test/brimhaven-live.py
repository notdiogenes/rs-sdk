"""Actual local transport matrix at the normal 400 ms bench tick rate.

Run after installing dependencies and packing the local engine:
  python sdk/test/brimhaven-live.py --engine . --output /path/to/new/results
No gameplay deadline is imposed; an actual SDK outcome is required.
"""
import argparse
import json
from pathlib import Path
import secrets
import shutil
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
from local_game import LocalGame

def tile(x, z, level=0):
    return dict(x=x, z=z, level=level)

ARDOUGNE = tile(2683, 3272)
BRIMHAVEN = tile(2772, 3234)
ADMISSION = tile(2745, 3152)
DUNGEON = tile(2713, 9564)
CASES = {
    # position, initial coins, saved varps, destination, expected outcome, final coins, reason
    "ferry-normal": (ARDOUGNE, 30, {}, BRIMHAVEN, True, 0, None),
    "ferry-dragon-active": (ARDOUGNE, 30, {"176": 2}, BRIMHAVEN, True, 0, None),
    "ferry-return-customs": (tile(2772, 3232), 30, {}, tile(2683, 3271), True, 0, None),
    "fresh-admission": (ADMISSION, 875, {}, DUNGEON, True, 0, None),
    "prepaid-no-coins": (ADMISSION, 0, {"393": 1}, DUNGEON, True, 0, None),
    "prepaid-full-wallet": (ADMISSION, 875, {"393": 1}, DUNGEON, True, 875, None),
    "unpaid-insufficient": (ADMISSION, 5, {}, DUNGEON, False, 5, "insufficient_transport_funds"),
    "combined-funded": (ARDOUGNE, 905, {}, DUNGEON, True, 0, None),
    "combined-underfunded": (ARDOUGNE, 875, {}, DUNGEON, False, 875, "insufficient_transport_funds"),
}

def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--engine", type=Path, default=ROOT)
    cli.add_argument("--output", type=Path, required=True)
    cli.add_argument("--bun", default=shutil.which("bun"))
    cli.add_argument("--case", choices=CASES, action="append")
    args = cli.parse_args()
    if not args.bun:
        cli.error("Bun is not installed; prepare the local game runtime first.")
    engine = args.engine.resolve()
    if not (engine / "server/engine/src/app.ts").is_file():
        cli.error("The local engine checkout is incomplete.")
    args.output.mkdir(parents=True, exist_ok=False)
    failed = []
    for name in args.case or list(CASES):
        start, coins, varps, dest, success, final_coins, reason = CASES[name]
        out = args.output / name
        out.mkdir()
        config = dict(position=start, coins=coins, varps=varps, skills={"hitpoints": 60, "defence": 60})
        expected = dict(destination=dest, success=success, coins=final_coins, reason=reason)
        game = LocalGame(ROOT, engine, args.bun, out, None, "br" + secrets.token_hex(3))
        with game.started(config):
            process = game.start_script("sdk/test/brimhaven-live.ts", env={
                "RS_BRIMHAVEN_CASE": name, "RS_BRIMHAVEN_EXPECT": json.dumps(expected),
            })
            code = process.wait()
            if code:
                failed.append(name)
            print(name, "PASS" if not code else "FAIL", flush=True)
    if failed:
        raise SystemExit("Actual game checks failed: " + ", ".join(failed))

if __name__ == "__main__":
    main()
