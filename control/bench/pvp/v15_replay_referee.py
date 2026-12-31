"""Frozen checkpoints only. No trainer or policy selection in the Referee."""

import argparse
import gzip
import json
import tempfile
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import v15_logout_referee as prior
from browser_qualifier import ROOT, bt, read, starts
from v15_logout_analysis import analyze

prev = prior.prev
OUT = ROOT / "v15-replay-referee"
FIRST = 4_294_690_000
DESIGN = {
    p: [(c, s - prior.FIRST + FIRST, n) for c, s, n in blocks]
    for p, blocks in prior.DESIGN.items()
}
MONITOR = bt.blocks(FIRST + 128, 8, ("deathmatch30", "deathmatch22"))
ARMS = ("contrast", "uniform")
SOURCES = {arm: ROOT / ("v15-replay-" + arm) for arm in ARMS}


def unpack(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def monitor(folder):
    parent, _, _ = prior.audit()
    folder.mkdir(exist_ok=True, parents=True)
    for ck in prior.CHECKPOINTS:
        for arm in ARMS if ck != "step0" else ARMS[:1]:
            path = SOURCES[arm] / "model.json"
            while not path.exists() or ck not in (bank := read(path)):
                time.sleep(2)
            if bank["step0"] != parent["step8"]:
                raise ValueError("Different parent")
            models = {"v14": parent["v14"], "step0": bank["step0"], "step8": bank[ck]}
            with ThreadPoolExecutor(max_workers=2) as pool:
                rows = [
                    r
                    for b in pool.map(
                        lambda v, m=models, c=ck: prior.monitor_side(
                            folder, m, v, c, MONITOR
                        ),
                        prev.VENUES,
                    )
                    for r in b
                ]
            (folder / f"{arm}-{ck}.gz").write_bytes(prior.compressed(rows))
            print("score", arm, ck, len(rows), sum(r["win"] for r in rows), flush=True)


def check_seeds(fresh):
    held = set(starts(DESIGN))
    monitor = set(starts({"monitor": MONITOR}))
    combined = held | monitor | fresh
    previous = {
        r["seed"]
        for root in (prior.SOURCE, prev.SOURCE)
        for r in unpack(root / "starts.json.gz")
    }
    previous.update(starts(prior.DESIGN))
    previous.update(starts({"monitor": prior.MONITOR}))
    if (
        len(held) != 128
        or len(monitor) != 16
        or len(fresh) != 112
        or len(combined) != 256
        or combined & previous
    ):
        raise ValueError("Seed overlap or incomplete coverage")
    prev.check_seeds(combined)
    return held


def opening(r):
    return tuple(r[k] for k in ("seed", "side", "venue", "cell", "kit", "rival"))


def audit_training(rows, archive, stream_mask=0xA52FB981):
    fresh = set()
    replayed = set()
    for step in range(1, 9):
        block = [r for r in rows if r["step"] == step]
        if len(block) != 512 or sum("archive" in r for r in block) != 64:
            raise ValueError("Training budget changed")
        counts = Counter(
            (r["kit"], r["venue"], r["cell"]) for r in block if "archive" in r
        )
        if len(counts) != 8 or set(counts.values()) != {8}:
            raise ValueError("Unbalanced replay")
        for i in range(0, len(block), 8):
            group = block[i : i + 8]
            if [r["branch"] for r in group] != list(range(8)) or len(
                {opening(r) for r in group}
            ) != 1:
                raise ValueError("Branch identity changed")
            head = group[0]
            if "archive" in head:
                key = (head["archive"], head["origin"], opening(head))
                if key in replayed:
                    raise ValueError("Duplicate replay")
                replayed.add(key)
                for r in group:
                    source = archive[(*key, r["branch"])]
                    original = prev.mid.stream(r["seed"], r["side"], r["branch"])
                    if (
                        r["path"][0] != source["path"][0]
                        or r["stream"] != original ^ stream_mask
                        or r["depth"] is not None
                        or r["archive"] != key[0]
                        or r["origin"] != key[1]
                    ):
                        raise ValueError("Replay changed opening")
            else:
                fresh.add(head["seed"])
    check_seeds(fresh)
    return fresh


def audit():
    parent, _, prior_rows = prior.audit()
    archive = {
        (label, r["step"], opening(r), r["branch"]): r
        for label, rows in (
            ("logout", prior_rows),
            ("matched", unpack(prev.SOURCE / "starts.json.gz")),
        )
        for r in rows
        if r["depth"] is None
    }
    banks = {}
    histories = {}
    fresh = {}
    for arm, root in SOURCES.items():
        report = read(root / "training.json")
        bank = read(root / "model.json")
        rows = unpack(root / "starts.json.gz")
        if (
            prev.old.sha((root / "starts.json.gz").read_bytes()) != report["sha256"]
            or prev.old.sha((root / "model.json").read_bytes()) != report["model"]
            or prev.old.sha((prior.SOURCE / "model.json").read_bytes())
            != report["source"]
            or set(bank) != set(prior.CHECKPOINTS)
            or bank["step0"] != parent["step8"]
            or any(
                len(w) != 1811
                or w[:290] != bank["step0"][:290]
                or w[-1] != 0.45
                or not np.isfinite(w).all()
                for w in bank.values()
            )
            or len(rows) != 4096
            or report["starts"] != 4096
        ):
            raise ValueError("Training provenance changed")
        fresh[arm] = audit_training(rows, archive)
        histories[arm] = rows
        banks[arm] = bank
    if fresh["contrast"] != fresh["uniform"]:
        raise ValueError("Different fresh seeds")
    return parent["v14"], banks, histories


def schedule(models, *args, control="uniform"):
    games, nets = prior.schedule(models, *args)
    # Keep the established parent and v14 controls. Duplicate only the final
    # checkpoint fixture, sharing its action stream with the uniform control.
    nets[control] = nets["step8"]
    extra = []
    for g in games:
        if g["candidate"] == "step8":
            if g["mixed"]["v15"] != models["step8"]:
                raise ValueError("Unexpected learner")
            extra.append(
                dict(
                    g,
                    candidate=control,
                    agents=[control if a == "step8" else a for a in g["agents"]],
                    mixed=dict(g["mixed"], v15=models[control]),
                )
            )
    return games + extra, nets


def evaluate(folder, models, task, design=DESIGN, control="uniform"):
    blocks = design[task[0]]
    parts = [blocks[:2], blocks[2:]] if task[0] == "standard" else [blocks]
    return [r for part in parts for r in simulate(folder, models, task, part, control)]


def simulate(folder, models, task, part, control):

    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path, games = bt.batch(
            Path(tmp),
            "-".join(task),
            part,
            lambda *args: schedule(models, *task, *args, control=control),
            2,
        )
        with gzip.open(path) as f:
            rows = [
                prior.score(task, g, r)
                for g, r in zip(games, map(json.loads, f), strict=True)
            ]
    print(task, len(rows), flush=True)
    return rows


def qualify(folder):
    v14, banks, _ = audit()
    models = {
        "v14": v14,
        "step0": banks["contrast"]["step0"],
        "step8": banks["contrast"]["step8"],
        "uniform": banks["uniform"]["step8"],
    }
    folder.mkdir(exist_ok=True, parents=True)

    def play(task):
        part = evaluate(folder, models, task)
        dest = folder / ("-".join(task) + ".json.gz")
        dest.write_bytes(prior.compressed(part))

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(play, prev.tasks()))


def subset(rows, reference, candidate):
    names = {"v14": "v14", reference: "step0", candidate: "step8"}
    return [dict(r, arm=names[r["arm"]]) for r in rows if r["arm"] in names]


def coverage(rows):
    groups = [rows[i : i + 8] for i in range(0, len(rows), 8) if "archive" in rows[i]]
    solo = [
        r
        for g in groups
        for r in g
        if r["terminal"] == "logout" and r["ending"] == "escape"
    ]
    historical = {
        (label, r["step"], opening(r))
        for label, root in (("logout", prior.SOURCE), ("matched", prev.SOURCE))
        for r in unpack(root / "starts.json.gz")
        if r["depth"] is None and r["ending"] == "escape" and r["terminal"] == "logout"
    }

    def key(r):
        return r["archive"], r["origin"], opening(r)

    selected = {key(g[0]) for g in groups}
    achieved = {key(r) for r in solo}
    return {
        "historicalSoloOpenings": len(selected & historical),
        "repeatedSoloOpenings": len(achieved & historical),
        "newSoloOpenings": len(achieved - historical),
        "openings": len(groups),
        "seeds": len({g[0]["seed"] for g in groups}),
        "solo": len(solo),
        "soloSeeds": len({r["seed"] for r in solo}),
        "soloOpponents": Counter(
            (r["archive"] + "-" if r["rival"].startswith("step") else "") + r["rival"]
            for r in solo
        ),
        "soloVsDeath": sum(
            any(r["terminal"] == "logout" and r["ending"] == "escape" for r in g)
            and any(r["ending"] in ("death", "double") for r in g)
            for g in groups
        ),
        "outcomes": Counter(r["ending"] for g in groups for r in g),
    }


def monitors(folder, banks):
    rows = {}
    scores = {}
    for arm in ARMS:
        rows[arm] = [
            r
            for ck in prior.CHECKPOINTS
            for r in unpack(folder / f"{'contrast' if ck == 'step0' else arm}-{ck}.gz")
        ]
        scores[arm] = prior.retention(rows[arm], banks[arm], MONITOR)
    return rows, scores


def publish(folder):
    _, banks, histories = audit()
    tracking, scores = monitors(folder / "track", banks)
    rows = [
        r
        for task in prev.tasks()
        for r in unpack(folder / "ref" / ("-".join(task) + ".json.gz"))
    ]
    if len(rows) != 7168:
        raise ValueError("Missing final rows")
    digest = {
        arm: read(root / "training.json")["model"] for arm, root in SOURCES.items()
    }
    summary = {}
    contrasts = {}
    for arm, name in zip(ARMS, ("step8", "uniform"), strict=True):
        part = subset(rows, "step0", name)
        prev.validate(part, DESIGN)
        summary[arm] = prev.pooled(part)
        contrasts[arm] = analyze(histories[arm], part)
    paired = subset(rows, "uniform", "step8")
    details = prev.summary(paired, DESIGN)
    report = {
        "models": digest,
        "starts": len(rows),
        "seeds": len(set(starts(DESIGN))),
        "trials": Counter(r["trial"] for r in rows),
        "sha256": prev.old.sha(prior.compressed(rows)),
        "training": {k: coverage(v) for k, v in histories.items()},
        "againstParent": summary,
        "contrastAgainstUniform": prev.pooled(paired),
        "panels": details,
    }
    retention = {
        "models": digest,
        "seeds": 16,
        "starts": 2176,
        "updates": scores,
        "sha256": prev.old.sha(prior.compressed(tracking)),
    }
    OUT.mkdir(exist_ok=True)
    for name, data in (("monitor", tracking), ("starts", rows)):
        (OUT / (name + ".json.gz")).write_bytes(prior.compressed(data))
    for name, data in (
        ("qualification", report),
        ("retention", retention),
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
        qualify(folder / "ref")
        publish(folder)
