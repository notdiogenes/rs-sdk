"""Independent Deathmatch retention panel and held-out qualification for Clear Window."""

import argparse
import gzip
import json
import tempfile
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np

import v15_matched_referee as prev
from browser_qualifier import ROOT, bt, read, starts

SOURCE = ROOT / "v15-logout"
OUT = ROOT / "v15-logout-referee"
FIRST = 4_294_720_000
DESIGN = {
    p: [(c, s - prev.FIRST + FIRST, n) for c, s, n in blocks]
    for p, blocks in prev.DESIGN.items()
}
MONITOR = bt.blocks(FIRST + 128, 8, ("deathmatch30", "deathmatch22"))
CHECKPOINTS = tuple(f"step{i}" for i in range(9))


def compressed(rows):
    return gzip.compress(
        json.dumps(rows, separators=(",", ":"), allow_nan=False).encode(), mtime=0
    )


def games_at(models, venue, *args):
    games = []
    for kit in prev.KITS:
        batch, nets = prev.schedule(models, "standard", kit, venue, *args)
        games.extend(dict(g, kit=kit) for g in batch if g["candidate"] == "step8")
    return games, nets


def monitor_side(folder, models, venue, arm, panel=MONITOR):
    rows = []
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path, games = bt.batch(
            Path(tmp),
            "retention",
            panel,
            lambda *args: games_at(models, venue, *args),
            1,
        )
        with gzip.open(path) as src:
            for g, r in zip(games, map(json.loads, src), strict=True):
                row = prev.score("standard", g["kit"], venue, g, r)
                row.update(
                    arm=arm, trial="monitor", checkpoint=prev.digest(models["step8"])
                )
                rows.append(row)
    return rows


def monitor(folder):
    baseline, _ = prev.audit()
    folder.mkdir(parents=True, exist_ok=True)
    for arm in CHECKPOINTS:
        while not (SOURCE / "model.json").exists() or arm not in (
            bank := read(SOURCE / "model.json")
        ):
            time.sleep(2)
        if bank["step0"] != baseline["step8"]:
            raise ValueError("Wrong source")
        models = {"v14": baseline["v14"], "step0": bank["step0"], "step8": bank[arm]}
        with ThreadPoolExecutor(max_workers=2) as pool:
            rows = [
                r
                for b in pool.map(
                    lambda v, models=models, arm=arm: monitor_side(
                        folder, models, v, arm
                    ),
                    prev.VENUES,
                )
                for r in b
            ]
        (folder / (arm + ".gz")).write_bytes(compressed(rows))
        print(arm, len(rows), sum(r["win"] for r in rows), flush=True)


def check_seeds(seeds):
    prior = {
        r["seed"]
        for r in json.loads(
            gzip.decompress((prev.SOURCE / "starts.json.gz").read_bytes())
        )
    }
    monitor = set(starts({"retention": MONITOR}))
    held = set(starts(DESIGN))
    all_new = seeds | held | monitor
    if (
        len(seeds) != 128
        or len(held) != 128
        or len(monitor) != 16
        or len(all_new) != 272
        or prior & all_new
    ):
        raise ValueError("Incomplete or overlapping seeds")
    prev.check_seeds(all_new)
    return held


def audit():
    previous, _ = prev.audit()
    report = read(SOURCE / "training.json")
    bank = read(SOURCE / "model.json")
    blob = (SOURCE / "starts.json.gz").read_bytes()
    rows = json.loads(gzip.decompress(blob))
    if (
        prev.old.sha(blob) != report["sha256"]
        or prev.old.sha((SOURCE / "model.json").read_bytes()) != report["model"]
        or prev.old.sha((prev.SOURCE / "model.json").read_bytes()) != report["source"]
        or set(bank) != set(CHECKPOINTS)
        or bank["step0"] != previous["step8"]
        or any(
            len(w) != 1811
            or w[:290] != bank["step0"][:290]
            or w[-1] != 0.45
            or not np.isfinite(w).all()
            for w in bank.values()
        )
        or len(rows) != 4096
        or len(rows) != report["starts"]
    ):
        raise ValueError("Training provenance changed")
    check_seeds({r["seed"] for r in rows})
    for step in range(1, 9):
        batch = [r for r in rows if r["step"] == step]
        counts = Counter(r["rival"] for r in batch)
        if (
            counts != report["stages"][step - 1]["opponents"]
            or len(counts) != 8
            or set(counts.values()) != {64}
        ):
            raise ValueError("Unbalanced roster")
        for kit, venue in product(prev.KITS, prev.VENUES):
            block = [r for r in batch if r["kit"] == kit and r["venue"] == venue]
            expected = {
                d: 16 for d in prev.PROBES[kit] if d != (24 if kit == "fixed" else 14)
            }
            if len(block) != 128 or Counter(
                r["depth"] for r in block if r["cell"].startswith("escape")
            ) != {None: 16, **expected}:
                raise ValueError("Invalid depth budget")
    return {"v14": previous["v14"], **bank}, report["model"], rows


def retention(rows, bank, panel=MONITOR):
    buckets = {}
    expected = {
        (v, k, s, seat)
        for v, k, s, seat in product(
            prev.VENUES, prev.KITS, starts({"monitor": panel}), range(2)
        )
    }
    fixtures = {}
    for arm in CHECKPOINTS:
        subset = [r for r in rows if r["arm"] == arm]
        group = {}
        for r in subset:
            key = r["venue"], r["kit"], r["seed"], r["side"]
            spec = r["gear"], r["stream"], r["start"], r["cell"]
            if (
                r["checkpoint"] != prev.digest(bank[arm])
                or r["role"] != "deathmatch"
                or r["rival"] != "v14"
                or key in group
                or fixtures.setdefault(key[1:], spec) != spec
            ):
                raise ValueError("Retention fixture changed")
            group[key] = r
        if set(group) != expected:
            raise ValueError("Incomplete monitor")
        buckets[arm] = group
    if len(rows) != 1152:
        raise ValueError("Unexpected monitoring size")
    result = {}
    for arm, group in buckets.items():
        scores = {}
        for label in ("all", *prev.VENUES, *prev.KITS):
            keys = {k for k in group if label == "all" or label in k[:2]}
            before = {k for k in keys if buckets["step0"][k]["win"]}
            wins = {k for k in keys if group[k]["win"]}
            scores[label] = {
                "starts": len(keys),
                "wins": len(wins),
                "retained": len(before & wins),
                "lost": len(before - wins),
                "gained": len(wins - before),
                "timeouts": sum(group[k]["timeout"] for k in keys),
            }
        result[arm] = scores
    return result


def schedule(*args):
    games, nets = prev.schedule(*args)
    for game in games:
        m = game["mixed"]
        if m["verifyEscape"] and not m.get("pursuing"):
            m["logoutAudit"] = True
    return games, nets


def score(task, g, r):
    row = prev.score(*task, g, r)
    if g["mixed"].get("logoutAudit"):
        row["window"] = "".join(map(str, r["sample"]["logoutTrace"]))
        row["clearSeats"] = r["sample"].get("clearSeats", [])
    return row


def evaluate(folder, models, task):
    panel = task[0]
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path, games = bt.batch(
            Path(tmp),
            "-".join(task),
            DESIGN[panel],
            lambda *args: schedule(models, *task, *args),
            2,
        )
        with gzip.open(path) as f:
            rows = [
                score(task, g, r)
                for g, r in zip(games, map(json.loads, f), strict=True)
            ]
    print(task, len(rows), flush=True)
    return rows


def run(folder):
    models, digest_id, training = audit()
    tracking = [
        r
        for arm in CHECKPOINTS
        for r in json.loads(
            gzip.decompress((folder / "track" / (arm + ".gz")).read_bytes())
        )
    ]
    print(retention(tracking, models)["step8"], flush=True)

    def play(task):
        part = evaluate(folder, models, task)
        (folder / ("-".join(task) + ".json.gz")).write_bytes(compressed(part))
        return part

    with ThreadPoolExecutor(max_workers=2) as pool:
        rows = [r for block in pool.map(play, prev.tasks()) for r in block]
    publish(rows, tracking, models, digest_id, training)


def publish(rows, tracking, models, digest_id, training):
    from v15_logout_analysis import analyze

    report = {
        "starts": len(rows),
        "seeds": len(set(starts(DESIGN))),
        "trials": Counter(r["trial"] for r in rows),
        "model": digest_id,
        "sha256": prev.old.sha(compressed(rows)),
        "results": prev.summary(rows, DESIGN),
        "pooled": prev.pooled(rows),
    }
    monitor_report = {
        "model": digest_id,
        "sha256": prev.old.sha(compressed(tracking)),
        "seeds": 16,
        "starts": len(tracking),
        "updates": retention(tracking, models),
    }
    contrasts = analyze(training, rows)
    OUT.mkdir(exist_ok=True)
    for name, group in (("starts", rows), ("monitor", tracking)):
        (OUT / (name + ".json.gz")).write_bytes(compressed(group))
    for name, data in (
        ("qualification", report),
        ("retention", monitor_report),
        ("contrasts", contrasts),
    ):
        (OUT / (name + ".json")).write_text(
            json.dumps(data, indent=2, allow_nan=False) + "\n"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--monitor", action="store_true")
    args = parser.parse_args()
    folder = args.folder.resolve()
    if args.monitor:
        monitor(folder / "track")
    else:
        run(folder)
