"""Held-out three-role panels. Independent fixture builder and terminal scoring."""

import argparse
import gzip
import hashlib
import json
from collections import defaultdict
from pathlib import Path

import v15_parallel_referee as prior
from browser_qualifier import ROOT, SUPPORT, bt, read, starts

SOURCE = ROOT / "v15-roles"
OUT = ROOT / "v15-roles-referee"
FIRST = 4_294_860_000
N = 16
ARMS = ("v14",) + tuple(f"step{i}" for i in range(9))
SOUTH = ("v14", "step0", "step8", "liveEscape")
CELLS = ("escape30", "escape22", "deathmatch30", "deathmatch22")


def design(venue):
    return bt.blocks(
        FIRST + N * ("arena", "browser", "south", "contact").index(venue),
        N,
        CELLS[:2] if venue in ("south", "contact") else CELLS,
    )


def schedule(models, venue, arms, cell, first, n):
    south = venue in ("south", "contact")
    surface = {"south": "arena", "contact": "browser"}.get(venue, venue)
    candidates = tuple(a for a in arms if a != "liveEscape")
    games, nets = prior.schedule(
        models, surface, "v14", cell, first, n, arms=candidates
    )
    result = []
    for g in games:
        if not south:
            result.append(g)
        if not cell.startswith("escape"):
            continue
        m = g["mixed"]
        flip = dict(
            m,
            hunter=False,
            pursuing=True,
            policy=m["rival"],
            rival=m["policy"],
            backbone=m["rivalBackbone"],
            rivalBackbone=m["backbone"],
        )
        if surface == "browser":
            flip["fleet"] = SUPPORT["deathmatch"]
        if south:
            flip["southProbe"] = "immediate" if venue == "south" else "short"
            if g["candidate"] == "v14" and "liveEscape" in arms:
                nets["liveEscape"] = nets["v14"]
                result.append(
                    dict(
                        g,
                        candidate="liveEscape",
                        agents=["liveEscape" if a == "v14" else a for a in g["agents"]],
                        mixed=dict(m, southProbe="immediate", hunter=False),
                    )
                )
        result.append(dict(g, mixed=flip))
    return result, nets


def simulate(folder, venue, arms, models, jobs=2):
    return bt.batch(
        folder / venue / arms[0],
        venue,
        design(venue),
        lambda *args: schedule(models, venue, arms, *args),
        jobs,
    )


def models():
    m, _ = prior.references()
    bank = read(SOURCE / "model.json")
    return {"v14": m["v14"], **bank}


def audit():
    held = set(starts({k: design(k) for k in ("arena", "browser", "south", "contact")}))
    used = {
        r["seed"]
        for r in json.loads(gzip.decompress((SOURCE / "starts.json.gz").read_bytes()))
    }
    old = prior.ref.historical_seeds()
    for mod in (
        prior,
        prior.sustain,
        prior.horizon,
        prior.joint,
        prior.retention,
        prior.joint.prior,
    ):
        old.update(starts(mod.DESIGN))
        old.update(read(mod.SOURCE / "training.json")["seeds"])
        if (mod.SOURCE / "depth.json.gz").exists():
            old.update(
                r["seed"]
                for r in json.loads(
                    gzip.decompress((mod.SOURCE / "depth.json.gz").read_bytes())
                )
            )
    old.update(starts(prior.ref.DESIGN))
    old.update(read(prior.ref.MODEL.with_name("training.json"))["seeds"])
    if len(held) != 12 * N or held.intersection(old | used) or used.intersection(old):
        raise ValueError("Overlapping seeds")
    return len(held)


def score(g, r, *, timeout_ticks=3000):
    m = g["mixed"]
    role = (
        "pursuit"
        if m.get("pursuing") or m.get("southProbe")
        else ("escape" if m["verifyEscape"] else "deathmatch")
    )
    seat = g["side"]
    if (r["seed"], r["side"], r["arm"], r["rival"]) != (
        g["seed"],
        seat,
        g["candidate"],
        g["rival"],
    ):
        raise ValueError("Mismatched simulation")
    a = r["sample"]["full"]
    frames = r["sample"]["frames"]
    start = frames[0]
    end = frames[-1]
    win = int(r["dead"][1 - seat] and not r["dead"][seat])
    runner = 1 - seat if role == "pursuit" else seat
    result = r["outcome"]
    proof = r["sample"].get("logoutProof")
    if result == "logout" and proof != {
        "seat": runner,
        "accepted": True,
        "clearTicks": 11,
        "combatLocked": True,
    }:
        raise ValueError("Logout not verified")
    if (
        result not in ("ko", "exit", "timeout", "logout")
        or (result == "ko") != any(r["dead"])
        or (result == "timeout" and r["ticks"] != timeout_ticks)
        or (result == "exit" and min(end[1], end[3]) >= 3520)
    ):
        raise ValueError("Wrong ending")
    if (
        a["targetErrors"]
        or a.get("unconfirmed")
        or (role == "deathmatch" and result in ("logout", "exit"))
    ):
        raise ValueError("Invalid action or terminal")
    away = int(
        result == "logout"
        or (result == "exit" and end[3 if role == "pursuit" else 1] < 3520)
    )
    survived = int(not r["dead"][seat] and result != "timeout")
    utility = 5 * (survived + away) if role == "escape" else 10 * win
    early = frames[min(12, len(frames) - 1)]
    return {
        "arm": r["arm"],
        "side": seat,
        "seed": r["seed"],
        "role": role,
        "cell": m["backbone"].split("-")[0],
        "rival": r["rival"],
        "result": result,
        "win": win,
        "away": away,
        "utility": utility,
        "timeout": int(result == "timeout"),
        "logout": int(result == "logout"),
        "runnerExit": int(away and result == "exit"),
        "ownExit": int(result == "exit" and end[1] < 3520),
        "west": int(start[0] - early[0] > 8),
        "dx": early[0] - start[0],
        "dz": early[1] - start[1],
        "contact": a["contact"],
        "ticks": r["ticks"],
        "noOrders": int(not a["orders"]),
        "noDecisions": int(not a.get("v15", {}).get("steps", a["orders"])),
        "attack": a["attack"],
        "cast": a["cast"],
        "walk": a["walk"],
        "digest": a["actionDigest"],
        "proof": proof,
    }


def groups():
    for venue in ("arena", "browser"):
        for i in range(0, len(ARMS), 2):
            yield venue, ARMS[i : i + 2]
    yield "south", SOUTH
    yield "contact", SOUTH[:3]


def collect(folder, venue, arms, model):
    p = folder / venue / arms[0] / str(design(venue)[0][1])
    spec = json.loads(gzip.decompress(p.with_suffix(".json.gz").read_bytes()))
    expected = []
    nets = {}
    for cell, first, n in design(venue):
        games, network = schedule(model, venue, arms, cell, first, n)
        for g in games:
            g["agents"] = [cell + "-" + a if a else a for a in g["agents"]]
        expected.extend(games)
        nets.update({cell + "-" + k: v for k, v in network.items()})
    if json.loads(json.dumps({"games": expected, "networks": nets})) != spec:
        raise ValueError("Changed fixture")
    with gzip.open(p.with_suffix(".gz")) as stream:
        return [
            dict(score(g, r), venue=venue)
            for g, r in zip(expected, map(json.loads, stream), strict=True)
        ]


def summary(rows):
    panels = defaultdict(list)
    for r in rows:
        panels[r["venue"] + "/" + r["role"]].append(r)
    if len(panels) != 8:
        raise ValueError("Missing panel")
    report = {}
    for panel, group in panels.items():
        arms = (
            SOUTH
            if panel.startswith("south")
            else SOUTH[:3]
            if panel.startswith("contact")
            else ARMS
        )
        report[panel] = {}
        base = {
            (r["seed"], r["side"]) for r in group if r["arm"] == "step0" and r["win"]
        }
        for arm in arms:
            block = [r for r in group if r["arm"] == arm]
            if (
                len(block) != 4 * N
                or len({(r["seed"], r["side"]) for r in block}) != 4 * N
            ):
                raise ValueError("Wrong count")
            result = {
                key: sum(r[key] for r in block)
                for key in (
                    "win",
                    "utility",
                    "timeout",
                    "runnerExit",
                    "ownExit",
                    "logout",
                    "away",
                    "west",
                    "noOrders",
                    "attack",
                    "cast",
                    "walk",
                )
            }
            result["retained"] = sum(
                r["win"] for r in block if (r["seed"], r["side"]) in base
            )
            result["score"] = result["utility"] / (10 * len(block))
            if arm != "v14":
                result["paired"] = prior.ref.paired(
                    group,
                    measured=arm,
                    references=("v14",) if arm == "step0" else ("step0", "v14"),
                )
            report[panel][arm] = result
    return report


def evaluate(folder, output, run):
    m = models()
    seeds = audit()
    bank = read(SOURCE / "training.json")
    if hashlib.sha256((SOURCE / "model.json").read_bytes()).hexdigest() != bank[
        "model"
    ] or set(m) != set(ARMS):
        raise ValueError("Wrong models")
    if folder:
        rows = []
        for venue, arms in groups():
            if run:
                simulate(folder, venue, arms, m)
            rows.extend(collect(folder, venue, arms, m))
        output.mkdir(exist_ok=True, parents=True)
        (output / "starts.json.gz").write_bytes(
            gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
        )
    raw = (output / "starts.json.gz").read_bytes()
    rows = json.loads(gzip.decompress(raw))
    if len(rows) != 4288 or {r["seed"] for r in rows} != set(
        starts({k: design(k) for k in ("arena", "browser", "south", "contact")})
    ):
        raise ValueError("Wrong schedule")
    result = {
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "seeds": seeds,
        "model": bank["model"],
        "sha256": hashlib.sha256(raw).hexdigest(),
        "panels": summary(rows),
    }
    path = output / "qualification.json"
    if folder:
        path.write_text(json.dumps(result, indent=2) + "\n")
    if read(path) != result:
        raise ValueError("Wrong receipt")
    print(result["starts"], seeds)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    inputs = parser.add_mutually_exclusive_group()
    inputs.add_argument("--run", type=Path)
    inputs.add_argument("--collect", type=Path)
    parser.add_argument("--output", type=Path, default=OUT)
    args = parser.parse_args()
    evaluate(args.run or args.collect, args.output, bool(args.run))
