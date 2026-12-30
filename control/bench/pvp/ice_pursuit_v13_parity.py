"""Local paired replay check for v13 Ice Pursuit. No fitting or selection."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace

import arena
import build_ice_pursuit_v13 as builder
import ice_pursuit_v13 as ice_pursuit
import zero_transfer_referee as ref

DESIGN = ref.bt.blocks(3_785_000_000, 16)
ARMS = ("reference", "ice_pursuit")
REPORT = arena.HERE / "ice-pursuit-v13-parity.json"


def schedule(cell, first, count):
    dm = cell.startswith("deathmatch")
    kit, bot = arena.fleet_match("blue", 50, True, dm, cell.endswith("22"))
    actor = arena.round_policy(bot["policy"], dm)
    original = builder.reference(dm)
    if actor != original:
        raise ValueError(f"Fighter changed in {cell}")
    inputs = {a: {cell[:-2]: p["adaptive"]} for a, p in zip(ARMS, (original, actor))}
    games, nets = ref.schedule(inputs, None, cell, first, count, SimpleNamespace(policies=ARMS, gates=()))
    for g in games:
        side = g["side"]
        start = dict(kit[side], deep=True, deathmatch=dm, studyLevel=int(cell[-2:]))
        if start.pop("midReplay") != cell.endswith("22") or start != g["gear"][side]:
            raise ValueError("Loadout changed")
        mobile = dict(actor)
        network = mobile.pop("network")
        mobile.pop("adaptive")
        if mobile != g["mobile"][side] or network != nets[g["agents"][side]]:
            raise ValueError("Release fixture changed")
        if g["candidate"] == "ice_pursuit":
            g["mobile"] = list(g["mobile"])
            g["mobile"][side] = mobile
            nets[g["agents"][side]] = network
    return games, nets


def replay(folder, jobs):
    # Some recorded timers subtract the world tick even when unset. Start
    # identical fresh worlds and keep the same fight order for each policy.
    games = []
    chunks = []
    for arm in ARMS:

        def one_arm(cell, first, count, name=arm):
            chunk, nets = schedule(cell, first, count)
            return [g for g in chunk if g["candidate"] == name], nets

        path, chunk = ref.bt.batch(folder / arm, arm, DESIGN, one_arm, jobs)
        games.extend(chunk)
        chunks.append(path.read_bytes())
    joined = folder / "paired.gz"
    joined.write_bytes(b"".join(chunks))
    return collect(joined, games)


def collect(path, games):
    records = {a: {} for a in ARMS}
    totals = {
        c: {"firstSeed": s, "seeds": n, "pairs": 0, "ticks": 0, "frames": 0, "rolls": 0} for c, s, n in DESIGN
    }
    with gzip.open(path) as src:
        for game, raw in zip(games, map(json.loads, src), strict=True):
            arm = raw.pop("arm")
            gear = game["gear"][0]
            cell = ("deathmatch" if gear["deathmatch"] else "escape") + str(gear["studyLevel"])
            key = (cell, raw["seed"], raw["side"], raw["rival"])
            if (
                arm != game["candidate"]
                or key != (cell, game["seed"], game["side"], game["rival"])
                or key in records[arm]
            ):
                raise ValueError("Duplicate or mismatched fight")
            if raw["outcome"] not in ("ko", "exit", "draw") or not raw["sample"]["frames"]:
                raise ValueError("Incomplete fight")
            records[arm][key] = ref.z.digest(raw)
            if arm == "ice_pursuit":
                row = totals[cell]
                row["pairs"] += 1
                row["ticks"] += raw["ticks"]
                row["frames"] += len(raw["sample"]["frames"])
                row["rolls"] += len(raw["rolls"])
    expected = {
        (c, seed, side, r)
        for c, s, n in DESIGN
        for seed in range(s, s + n)
        for side in (0, 1)
        for r in ref.RIVALS
    }
    if records["reference"].keys() != expected or records["reference"] != records["ice_pursuit"]:
        raise ValueError("Missing fixtures or divergent trajectories")
    return {
        "modelSHA256": hashlib.sha256(ice_pursuit.MODEL.read_bytes()).hexdigest(),
        "rivals": ref.RIVALS,
        "cells": totals,
        "fights": len(games),
        "identicalPairs": len(expected),
        "trajectoriesSHA256": ref.z.digest(sorted(records["ice_pursuit"].items())),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scratch", type=Path)
    parser.add_argument("--jobs", type=int, default=4)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    result = replay(args.scratch, args.jobs)
    report = json.dumps(result, indent=2) + "\n"
    if args.write:
        REPORT.write_text(report)
    elif REPORT.read_text() != report:
        raise ValueError("Parity receipt changed")
    print(report, end="")
