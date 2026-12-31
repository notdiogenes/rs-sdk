"""Convert private in-game duel exports to observation/action sequences for offline training."""
import argparse
from collections import Counter
import json
from pathlib import Path
import tempfile

REWARDS = {"victory": 1, "resigned": 1, "death": -1}


def samples(match):
    summary, frames = match["summary"], match["frames"]
    if summary["schema"] != 1 or summary["ticks"] != len(frames):
        raise ValueError("Incompatible duel or frame count")
    if not summary["valid"] or summary["gaps"] or summary["truncated"]:
        return
    if summary["result"] not in REWARDS or len(frames) < 2:
        raise ValueError("Missing result or observations")
    first = frames[0]
    for tick, frame in enumerate(frames):
        if (frame["tick"] != tick or frame["rules"] != summary["rules"]
                or any(frame[side]["slot"] != first[side]["slot"] for side in ("self", "foe"))
                or frame["self"]["slot"] == frame["foe"]["slot"]):
            raise ValueError("Discontinuous duel")
        for side in ("self", "foe"):
            if not all(type(frame[side][key]) is int for key in ("slot", "x", "z")):
                raise ValueError("Missing position")
        if not all(isinstance(frame["self"][k], list) for k in ("pack", "worn", "active")):
            raise ValueError("Missing player state")
        if any(o["result"] not in ("sent", "blocked", "skipped", "proposed") for o in frame["orders"]):
            raise ValueError("Invalid dispatch")
        done = tick == len(frames) - 1
        yield {"fight": summary["id"], "tick": tick, "elapsedMs": frame["elapsed"],
               "mode": frame["mode"], "model": frame["model"], "revision": summary["revision"],
               "observation": {k: frame[k] for k in ("self", "foe", "rules", "blocked", "npc", "safety")},
               "requests": [o["action"] for o in frame["orders"] if o["result"] == "sent"],
               "manual": frame["manual"], "dispatch": frame["orders"],
               "done": done, "reward": REWARDS[summary["result"]] if done else 0}


def build(exports, output):
    seen, counts = set(), Counter()
    with tempfile.TemporaryFile(mode="w+", encoding="utf8") as scratch:
        for path in exports:
            with path.open(encoding="utf8") as source:
                for line in source:
                    match = json.loads(line)
                    summary = match["summary"]
                    if summary.get("source") != "in-game-duel" or summary["id"] in seen:
                        continue
                    seen.add(summary["id"])
                    for row in samples(match):
                        scratch.write(json.dumps(row, separators=(",", ":"), allow_nan=False) + "\n")
                        counts["frames"] += 1
                        if row["done"]:
                            counts["wins" if row["reward"] > 0 else "losses"] += 1
        if not counts["frames"]:
            raise ValueError("No eligible in-game duels")
        scratch.seek(0)
        with output.open("x", encoding="utf8") as dest:
            for line in scratch:
                dest.write(line)
    return dict(counts)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("exports", type=Path, nargs="+")
    args = parser.parse_args()
    print(json.dumps(build(args.exports, args.output)))
