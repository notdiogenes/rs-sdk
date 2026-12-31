"""Replay historical openings with the current policy and fresh learner streams."""

import argparse
import gzip
import hashlib
import json
import random
import tempfile
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

import v15_logout as last

prev = last.previous
base = prev.base
SOURCE = last.OUT / "model.json"
FIRST = 4_192_000_000
STEPS = 8
ARMS = ("uniform", "contrast")
ARCHIVES = {"matched": prev.OUT, "logout": last.OUT}


def output(arm):
    return last.OUT.with_name("v15-replay-" + arm)


def initialize():
    bank = last.initialize()
    bank["step0"] = json.loads(SOURCE.read_bytes())["step8"]
    return bank


def layout(step):
    return [(c, s - last.FIRST + FIRST, n) for c, s, n in last.layout(step)]


def priority(group):
    # Only terminal outcomes in the archive determine replay priority.
    outcomes = {r["ending"] for r in group}
    death = bool(outcomes & {"death", "double"})
    solo = any(r["ending"] == "escape" and r["terminal"] == "logout" for r in group)
    return (
        int(solo and death),
        int(solo),
        int("escape" in outcomes and death),
        int("mutual" in outcomes and death),
        int("win" in outcomes and death),
        len(outcomes),
    )


@lru_cache
def plan(arm):
    if arm not in ARMS:
        raise ValueError(arm)
    groups = defaultdict(list)
    for label, root in ARCHIVES.items():
        for r in json.loads(gzip.decompress((root / "starts.json.gz").read_bytes())):
            if r["cell"].startswith("escape") and r["depth"] is None:
                groups[
                    (label, r["step"], r["seed"], r["side"], r["cell"], r["kit"])
                ].append(r)
    strata = defaultdict(list)
    rng = random.Random(235)
    for key, rows in groups.items():
        if len(rows) != 16:
            raise ValueError("Missing archived branches")
        scores = [priority([r for r in rows if r["venue"] == v]) for v in base.VENUES]
        strata[key[-2:]].append((max(scores), rng.random(), key))
    picks = defaultdict(list)
    for pool in strata.values():
        if len(pool) != 16:
            raise ValueError("Missing archive stratum")
        chosen = sorted(
            pool,
            key=lambda item: item[0:2] if arm == "contrast" else item[1],
            reverse=True,
        )[:8]
        rng.shuffle(chosen)
        for step, (_, _, key) in enumerate(chosen, 1):
            picks[step].append(key)
    return picks


def archive_games(key, weights):
    label, step, seed, seat, cell, kit = key
    bank = last.initialize() if label == "logout" else prev.initialize()
    bank.update(json.loads((ARCHIVES[label] / "model.json").read_bytes()))
    _, first, n = next(
        item
        for item in (last if label == "logout" else prev).layout(step)
        if item[0] == cell
    )
    games, _ = last.design(cell, first, n, bank, step)
    selected = []
    for g in games:
        if (g["seed"], g["side"]) != (seed, seat):
            continue
        m = g["mixed"]
        if "curriculumDepth" in m or prev.condition(seed, step, True) != (kit, None):
            raise ValueError("Wrong replay depth")
        m["v15"] = weights
        m["explore"] ^= 0xA52FB981
        g["archive"] = label
        g["origin"] = step
        g["kit"] = kit
        selected.append(g)
    if len(selected) != 16:
        raise ValueError("Incomplete paired replay")
    return selected


def design(cell, first, n, bank, step, arm):
    chunk, nets = last.design(cell, first, n, bank, step)
    games = []
    for g in chunk:
        m = g["mixed"]
        if m["verifyEscape"] and "curriculumDepth" not in m:
            continue
        g["kit"] = prev.condition(g["seed"], step, m["verifyEscape"])[0]
        games.append(g)
    for key in plan(arm)[step]:
        if key[4] == cell:
            games.extend(archive_games(key, bank[f"step{step - 1}"]))
    return games, nets


def simulate(folder, step, bank, arm):
    return prev.v.q.bt.batch(
        folder, arm, layout(step), lambda *args: design(*args, bank, step, arm), 2
    )


def update(step, bank, path, games):
    rows = prev.pop.collect(path, games, [prev.stream(0, 0, i) for i in range(8)])
    for row, g in zip(rows, games, strict=True):
        row["kit"] = g["kit"]
    weights, stats = base.apply_credit(
        bank[f"step{step - 1}"], rows, prev.advantages(rows)
    )
    stats.pop("different")
    stats["opponents"] = Counter(r["rival"] for r in rows)
    base.h.base.strip(rows)
    with gzip.open(path) as f:
        for row, g, raw in zip(rows, games, map(json.loads, f), strict=True):
            if "archive" in g:
                row.update(
                    archive=g["archive"],
                    origin=g["origin"],
                    stream=g["mixed"]["explore"],
                )
            if g["mixed"]["verifyEscape"]:
                sample = raw["sample"]
                row.update(
                    window="".join(map(str, sample["logoutTrace"])),
                    clearSeats=sample.get("clearSeats", []),
                    proof=sample.get("logoutProof"),
                )
    return weights, stats, rows


def train(folder, arm):
    dest = output(arm)
    bank = initialize()
    stages = []
    records = []
    folder.mkdir(exist_ok=True, parents=True)
    for step in range(1, STEPS + 1):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            weights, stats, rows = update(
                step, bank, *simulate(Path(tmp), step, bank, arm)
            )
        bank[f"step{step}"] = weights
        stages.append(stats)
        records.extend(dict(r, step=step) for r in rows)
        print(step, stats, flush=True)
        checkpoints = {k: w for k, w in bank.items() if k.startswith("step")}
        dest.mkdir(parents=True, exist_ok=True)
        payload = gzip.compress(
            json.dumps(records, separators=(",", ":")).encode(), mtime=0
        )
        model = base.h.prior.encode(checkpoints)
        report = {
            "stages": stages,
            "starts": len(records),
            "source": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            "model": hashlib.sha256(model).hexdigest(),
            "sha256": hashlib.sha256(payload).hexdigest(),
        }
        for file, data in [
            ("starts.json.gz", payload),
            ("training.json", base.h.prior.encode(report)),
            ("model.json", model),
        ]:
            tmp = dest / (file + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(dest / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("arm", choices=ARMS)
    args = parser.parse_args()
    train(args.folder.resolve(), args.arm)
