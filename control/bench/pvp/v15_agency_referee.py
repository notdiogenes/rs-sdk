"""Frozen role-free evaluation and separate diagnostic replays. No trainer import."""

import argparse
import gzip
import hashlib
import json
from collections import defaultdict
from pathlib import Path

import v15_roles_referee as old
from browser_qualifier import ROOT, bt, read, starts

SOURCE = ROOT / "v15-agency"
OUT = ROOT / "v15-agency-referee"
FIRST = 4_294_840_000
N = 16
ARMS = ("v14", "step0", "step8")
PANELS = (
    "arena",
    "browser",
    "south",
    "contact",
    "openArena",
    "openBrowser",
    "legacyArena",
    "legacyBrowser",
    "repeatBrowser",
)


def design(panel):
    cells = old.CELLS
    if panel == "repeatBrowser":
        cells = cells[2:]
    if panel in ("south", "contact") or panel.startswith("legacy"):
        cells = cells[:2]
    return bt.blocks(FIRST + PANELS.index(panel) * N, N, cells)


def schedule(models, panel, cell, first, n):
    if panel in PANELS[:4]:
        arms = ARMS + ("liveEscape",) if panel == "south" else ARMS
        games, nets = old.schedule(models, panel, arms, cell, first, n)
        for g in games:
            # Leave the contact assistant on the Wilderness settings in both probes.
            m = g["mixed"]
            if g["candidate"] != "v14" and m.get("pursuing") and "fleet" in m:
                m["fleet"] = old.SUPPORT["escape"]
    else:
        venue = "arena" if panel.endswith("Arena") else "browser"
        games, nets = old.prior.schedule(
            models, venue, "v14", cell, first, n, arms=ARMS
        )
        for g in games:
            m = g["mixed"]
            m.pop("hunter", None)
            if m["verifyEscape"]:
                m.update(
                    autonomous=True, rival=m["policy"], rivalBackbone=m["backbone"]
                )
            if panel.startswith("open") or panel == "repeatBrowser":
                m.pop("rivalWeights")
                stream = (
                    4 * g["seed"] + 2 * int(venue == "browser") + g["side"]
                ) & 0xFFFFFFFF
                m.update(
                    opponent="v15",
                    rivalV15=models["step0"],
                    rivalExplore=stream ^ 0x55555555,
                )
                g["rival"] = "step0"
    for g in games:
        g["encounter"]["recordResources"] = True
    return games, nets


def sha(data):
    return hashlib.sha256(data).hexdigest()


def historical_seeds():
    prior = old.prior
    seen = prior.ref.historical_seeds()
    for mod in (
        prior,
        prior.sustain,
        prior.horizon,
        prior.joint,
        prior.retention,
        prior.joint.prior,
    ):
        seen.update(starts(mod.DESIGN))
        seen.update(read(mod.SOURCE / "training.json")["seeds"])
        if (mod.SOURCE / "depth.json.gz").exists():
            seen.update(
                r["seed"]
                for r in json.loads(
                    gzip.decompress((mod.SOURCE / "depth.json.gz").read_bytes())
                )
            )
    seen.update(starts(prior.ref.DESIGN))
    seen.update(read(prior.ref.MODEL.with_name("training.json"))["seeds"])
    seen.update(starts(prior.TRANSFER))
    for d in (old.OUT, old.SOURCE):
        seen.update(
            r["seed"]
            for r in json.loads(gzip.decompress((d / "starts.json.gz").read_bytes()))
        )
    return seen


def audit():
    held = set(starts({p: design(p) for p in PANELS}))
    train = read(SOURCE / "training.json")
    models = read(SOURCE / "model.json")
    blob = (SOURCE / "starts.json.gz").read_bytes()
    rows = json.loads(gzip.decompress(blob))
    used = {r["seed"] for r in rows}
    if (
        len(used) != 256
        or len(rows) != train["starts"]
        or len(rows) != 2048
        or sha(blob) != train["sha256"]
        or sha((SOURCE / "model.json").read_bytes()) != train["model"]
        or sha((old.SOURCE / "model.json").read_bytes()) != train["source"]
        or set(models) != {f"step{i}" for i in range(9)}
        or any(len(w) != 1811 or w[-1] != 0.45 for w in models.values())
    ):
        raise ValueError("Incomplete or changed training run")
    seen = historical_seeds()
    prior = old.prior
    if len(held) != 26 * N or (held & used) or ((held | used) & seen):
        raise ValueError("Seed overlap")
    return {"v14": prior.references()[0]["v14"], **models}, train["model"]


def simulate(folder, models, panel):
    return bt.batch(
        folder / panel,
        panel,
        design(panel),
        lambda *args: schedule(models, panel, *args),
        2,
    )


def score(g, r, panel):
    seat = g["side"]
    m = g["mixed"]
    sample = r["sample"]
    a = sample["full"]
    audit = a.get("v15", {})
    frames = sample["frames"]
    start, end = frames[0], frames[-1]
    kind = r["outcome"]
    clear = sample.get("clearSeats", [])
    if panel in PANELS[:4]:
        row = old.score(g, r)
    else:
        if any(
            m.get(k)
            for k in (
                "hunter",
                "pursuing",
                "southProbe",
                "curriculumDepth",
                "development",
            )
        ):
            raise ValueError("Role or development fixture in open play")
        if kind == "logout":
            if (
                clear not in ([0], [1], [0, 1])
                or sample["logoutProof"]["seat"] not in clear
            ):
                raise ValueError("Unconfirmed seat")
            # Reuse the established terminal validator with the actual logout seat.
            validation = dict(
                g, mixed=dict(m, pursuing=sample["logoutProof"]["seat"] != seat)
            )
        else:
            if clear:
                raise ValueError("Unexpected proof")
            validation = g
        row = old.score(validation, r)
        row["role"] = "wilderness" if m["verifyEscape"] else "deathmatch"
        for key in ("away", "runnerExit", "ownExit"):
            row.pop(key)
    ours = bool(
        kind == "exit"
        and end[1] < 3520
        or kind == "logout"
        and (seat in clear if clear else row["proof"]["seat"] == seat)
    )
    theirs = bool(
        kind == "exit"
        and end[3] < 3520
        or kind == "logout"
        and (1 - seat in clear if clear else row["proof"]["seat"] != seat)
    )
    die, kill = r["dead"][seat], r["dead"][1 - seat]
    result = (
        "double"
        if die and kill
        else "death"
        if die
        else "win"
        if kill
        else "mutual"
        if ours and theirs
        else "escape"
        if ours
        else "opponentEscape"
        if theirs
        else "timeout"
    )
    if (result == "timeout") != (kind == "timeout"):
        raise ValueError("Missing result")
    food, prayer = start[17] - end[17], start[20] - end[20]
    row.update(
        panel=panel,
        ending=result,
        dead=int(die),
        food=food,
        prayer=prayer,
        clear=clear,
        modes=audit.get("modes"),
        switches=audit.get("switches", 0),
        steps=audit.get("steps"),
        foeModes=sample.get("rivalFull", {}).get("v15", {}).get("modes"),
    )
    if panel not in PANELS[:4]:
        row["utility"] = 10 * row["win"]
    return row


def collect(folder, models, panel):
    p = folder / panel / str(design(panel)[0][1])
    games, nets = [], {}
    for cell, first, n in design(panel):
        part, network = schedule(models, panel, cell, first, n)
        for g in part:
            g["agents"] = [cell + "-" + a if a else a for a in g["agents"]]
        games.extend(part)
        nets.update({cell + "-" + k: v for k, v in network.items()})
    with gzip.open(p.with_suffix(".json.gz")) as spec:
        if json.loads(json.dumps({"games": games, "networks": nets})) != json.load(
            spec
        ):
            raise ValueError("Changed fixture")
    rows = []
    with gzip.open(p.with_suffix(".gz")) as stream:
        for g, r in zip(games, map(json.loads, stream), strict=True):
            if panel == "openBrowser" and not g["mixed"]["verifyEscape"]:
                # Quarantine this entire block, including unaffected arms and seats.
                if (r["seed"], r["side"], r["arm"]) != (
                    g["seed"],
                    g["side"],
                    g["candidate"],
                ):
                    raise ValueError("Changed rejected fixture")
                rows.append(
                    {
                        "panel": panel,
                        "role": "deathmatch",
                        "excluded": True,
                        "seed": r["seed"],
                        "arm": r["arm"],
                        "side": r["side"],
                        "result": r["outcome"],
                        "dead": r["dead"],
                        "ticks": r["ticks"],
                        "final": r["sample"]["frames"][-1][:4],
                    }
                )
                continue
            rows.append(score(g, r, panel))
    return rows


def summary(rows):
    groups = defaultdict(list)
    for r in rows:
        if not r.get("excluded"):
            groups[r["panel"] + "/" + r["role"]].append(r)
    report = {}
    for label, group in groups.items():
        report[label] = {}
        arms = ARMS + ("liveEscape",) if label.startswith("south") else ARMS
        for arm in arms:
            block = [r for r in group if r["arm"] == arm]
            if (
                len(block) != 4 * N
                or len({(r["seed"], r["side"]) for r in block}) != 4 * N
            ):
                raise ValueError("Incomplete panel")
            stats = {
                k: sum(r["ending"] == k for r in block)
                for k in (
                    "win",
                    "death",
                    "double",
                    "escape",
                    "mutual",
                    "opponentEscape",
                    "timeout",
                )
            }
            stats.update(
                {
                    k: sum(r[k] for r in block)
                    for k in (
                        "dead",
                        "cast",
                        "attack",
                        "noDecisions",
                        "switches",
                        "food",
                        "prayer",
                        "logout",
                    )
                }
            )
            stats["west30"] = sum(r["west"] for r in block if r["cell"] == "escape30")
            stats["score"] = sum(r["utility"] for r in block) / (10 * len(block))
            stats["starts"] = len(block)
            stats["switchingFights"] = sum(r["switches"] > 0 for r in block)
            if arm == "step8":
                stats["paired"] = old.prior.ref.paired(
                    group, measured=arm, references=("v14", "step0")
                )
            report[label][arm] = stats
    return report


def run(folder, reuse):
    models, digest = audit()
    rows = []
    for panel in PANELS:
        if not reuse:
            simulate(folder, models, panel)
        rows.extend(collect(folder, models, panel))
    rejected = [r for r in rows if r.get("excluded")]
    accepted = [r for r in rows if not r.get("excluded")]
    if (
        len(rejected) != 192
        or len(accepted) != 2752
        or len({r["seed"] for r in accepted}) != 384
    ):
        raise ValueError((len(rows), len(accepted), len({r["seed"] for r in accepted})))
    blob = gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    report = {
        "starts": len(accepted),
        "ticks": sum(r["ticks"] for r in accepted),
        "seeds": 384,
        "model": digest,
        "sha256": sha(blob),
        "excluded": len(rejected),
        "invalid": [r for r in rejected if r["result"] == "exit"],
        "panels": summary(rows),
    }
    OUT.mkdir(exist_ok=True)
    (OUT / "starts.json.gz").write_bytes(blob)
    (OUT / "qualification.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--reuse", action="store_true")
    args = parser.parse_args()
    run(args.folder.resolve(), args.reuse)
