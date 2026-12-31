"""Frozen distillation holdout and crossover audit for browser and Arena."""

import argparse
import gzip
import hashlib
import json
import tempfile
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np

import stride_referee as prior
from stride_referee import ROOT, arena, bt, digest, read, shared

OUT = ROOT / "distill-referee"
MODEL = ROOT / "distill/model.json"
RELEASE = prior.Release(
    MODEL,
    OUT,
    4_150_000_000,
    "baf6d90f798e0f7ae9bbeb9964c7ae5a0e5ab074adefe2c747532e2afd90e9d1",
    "10d0fef6a2fd1a99efec143705083b66776f78c0800597610178d4af9e26ece6",
)
DEVELOPMENT = range(4_155_000_000, 4_160_000_000)


def audit():
    prior.audit(RELEASE)
    previous = set()
    for study in prior.FIRST, prior.SECOND:
        previous.update(study.seeds)
        previous.update(prior.development_seeds(study)[0])
    if previous.intersection(RELEASE.seeds) or any(
        s in DEVELOPMENT for s in RELEASE.seeds
    ):
        raise ValueError("Overlap with Stride or distillation development")


def control_first(games):
    """Sort each worker separately. Both arms must load the same map extent."""
    n = len(games) // 2
    order = []
    for i in (0, n):
        block = list(range(i, i + n))
        order.extend(sorted(block, key=lambda j: games[j]["candidate"] != "reversal"))
    if sorted(order) != list(range(len(games))):
        raise ValueError("Unequal worker partitions")
    return order


def crossover():
    """Replay the anomalous 63rd start from the archived Stride worker."""
    models, _ = prior.frozen(prior.SECOND)
    rows = []
    for ordered, candidate, control in product((False, True), (50, 75), (50, 75)):
        fixtures, nets = shared.schedule(
            models, candidate, "escape22", 4_160_102_000, 64
        )
        for game in fixtures:
            if game["candidate"] == "reversal":
                game["safety"] = game["mixed"]["safety"] = control
        if ordered:
            fixtures = [fixtures[i] for i in control_first(fixtures)]
        # Only replay the first worker up to the measured control. Retain at
        # least one candidate in this worker so the engine loads the same map.
        first = fixtures[:128]
        target = next(
            i
            for i, g in enumerate(first)
            if (g["seed"], g["side"], g["candidate"]) == (4160102015, 0, "reversal")
        )
        chunk = first[: max(target + 1, 65)]
        with tempfile.TemporaryDirectory() as root:
            path, _ = bt.batch(
                Path(root),
                "escape",
                [("escape22", 4160102000, 32)],
                lambda *_, chunk=chunk, nets=nets: (chunk, nets),
                1,
            )
            with gzip.open(path) as source:
                data = list(map(json.loads, source))
        obs = data[target]
        rows.append(
            {
                "controlFirst": ordered,
                "candidateSafety": candidate,
                "controlSafety": control,
                "priorStarts": target,
                "priorTicks": sum(r["ticks"] for r in data[:target]),
                "actionDigest": obs["sample"]["full"]["actionDigest"],
                "result": obs["outcome"],
                "ticks": obs["ticks"],
            }
        )
    OUT.mkdir(exist_ok=True)
    evidence = {
        "seed": 4160102015,
        "side": 0,
        "sha256": prior.SECOND.sha256,
        "rows": rows,
    }
    (OUT / "crossover.json").write_text(json.dumps(evidence, indent=2) + "\n")
    print(json.dumps(evidence, indent=2))


def historical_timeouts():
    seeds = {4_173_002_108}
    for study in prior.FIRST, prior.SECOND:
        for row in read(study.study.out / "timeouts.json"):
            seeds.add(row["seed"])
    return seeds


def validate_tree(model):
    """Check the bounded, contiguous pre-order tree consumed by routeScores."""
    nodes = model["nodes"]
    weights = model["weights"][230:]
    if not 1 <= nodes <= 1023 or any(weights[nodes * 6 :]):
        raise ValueError("Invalid tree extent or padding")

    def visit(i, depth):
        if i >= nodes or depth > 20:
            raise ValueError("Invalid tree depth or child")
        feature, value, right, *scores = weights[i * 6 : i * 6 + 6]
        if feature == -1:
            # Leaves store signed lookahead, preference slope and three scores.
            if abs(right) > abs(value) or abs(right) + abs(value) > 2:
                raise ValueError("Invalid lookahead or slope")
            return i + 1
        if feature not in range(28) or any(scores) or visit(i + 1, depth + 1) != right:
            raise ValueError("Invalid tree branch")
        return visit(int(right), depth + 1)

    if visit(0, 0) != nodes:
        raise ValueError("Unreachable tree rows")


def frozen():
    _, hashes = prior.frozen(prior.SECOND)
    model = read(MODEL)
    training = read(MODEL.with_name("training.json"))
    sha = hashlib.sha256(MODEL.read_bytes()).hexdigest()
    w = np.asarray(model["weights"])
    files, seeds = {}, set()
    for path in sorted(MODEL.parent.glob("*.json.gz")):
        with gzip.open(path) as src:
            rows = json.load(src)
        seeds.update(r["seed"] for r in rows)
        files[path.name] = {
            "starts": len(rows),
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
    if (
        not seeds
        or seeds.intersection(RELEASE.seeds)
        or any(s not in DEVELOPMENT and s not in historical_timeouts() for s in seeds)
        or sorted(seeds) != training["seeds"]
        or files != training["files"]
        or sha != RELEASE.sha256
        or training["sha256"] != sha
        or training["selected"] != model["selected"]
        or set(training["parents"]) != {hashes["incumbent"], prior.SECOND.sha256}
        or model["schema"] != "stride-distilled-v1"
        or w.shape != (6368,)
        or not np.isfinite(w).all()
        or model["weights"][:230] != read(prior.browser.MODEL)["weights"]
    ):
        raise ValueError("Incorrect distillation checkpoint, lineage or seed ledger")
    validate_tree(model)
    return {"v14": model, "reversal": None}, dict(
        hashes, v14=sha, revised=prior.SECOND.sha256
    )


def duel_inputs(first):
    return prior.duel_inputs(first, RELEASE)


STUDY = shared.Study(
    RELEASE.browser, frozen, duel_inputs, OUT / "browser", prior.browser.movement
)


def browser_schedule(models, value, cell, first, n):
    games, nets = shared.schedule(models, value, cell, first, n)
    if cell.startswith("escape"):
        for g in games:
            g["mixed"]["logoutAudit"] = True
    return [games[i] for i in control_first(games)], nets


def arena_schedule(models, panel, cell, first, n):
    games, nets = prior.schedule(models, panel, cell, first, n)
    for g in games:
        if cell.startswith("escape"):
            g["mixed"]["logoutAudit"] = True
    if panel == "arena":
        return games, nets
    # Run the previous Stride on exactly the same probe, without changing its
    # objective or introducing any contact override.
    nets["revised"] = nets["stride"]
    result = []
    for g in games:
        result.append(g)
        if g["candidate"] == "stride":
            result.append(
                dict(
                    g,
                    candidate="revised",
                    agents=["revised" if a == "stride" else a for a in g["agents"]],
                    mixed=dict(g["mixed"], weights=models["revised"]["weights"]),
                )
            )
    return result, nets


def trace_failure(row, obs):
    sample = obs["sample"]
    frames = sample["frames"]
    result = {
        k: row[k]
        for k in (
            "panel",
            "cell",
            "arm",
            "seed",
            "side",
            "rival",
            "ticks",
            "actionDigest",
        )
    }
    result.update(
        safety=row.get("safety", 50),
        lastRoll=max((x["tick"] for x in obs["rolls"]), default=-1),
        end=frames[-1][:4],
        distinctLast100=len({tuple(f[:4]) for f in frames[-100:]}),
        lost=row.get("lost", 0),
        expired=row.get("expired", 0),
    )
    if row["cell"].startswith("escape"):
        seat = (
            1 - row["side"] if row["panel"] in ("short", "immediate") else row["side"]
        )
        changes = []
        clear = best = 0
        observed = False
        for t, bits in enumerate(sample["logoutTrace"]):
            locked = bool(bits & (1 << seat))
            separated = bool(bits & 4)
            if not changes or changes[-1][1:] != [locked, separated]:
                changes.append([t, locked, separated])
            observed |= locked
            clear = clear + 1 if observed and not locked and separated else 0
            best = max(best, clear)
        if best >= 11:
            raise ValueError("Timeout after an accepted logout window")
        result.update(maxClearTicks=best, tickLockedSeparated=changes)
    return result


def wilderness(folder, models):
    rows, kits, traces = [], {}, []
    for panel, cell, first, n, value in shared.panels(RELEASE.browser):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            path, games = bt.batch(
                Path(tmp),
                panel,
                [(cell, first, n)],
                lambda *args, v=value: browser_schedule(models, v, *args),
                2,
            )
            records = shared.prior.collect(path, games, "browser", kits)
            with gzip.open(path) as src:
                for r, obs in zip(records, map(json.loads, src), strict=True):
                    if r["cell"] != cell or r["rival"] != "reversal":
                        raise ValueError("Wrong Wilderness opponent or venue")
                    frames = obs["sample"]["frames"]
                    r.update(prior.browser.movement(frames))
                    r.update(
                        opening=frames[0][:4],
                        endX=frames[-1][0],
                        rivalX=frames[-1][2],
                        lastRoll=max((x["tick"] for x in obs["rolls"]), default=-1),
                        distinctLast100=len({tuple(f[:4]) for f in frames[-100:]}),
                    )
                    row = shared.base.normalized(
                        dict(r, safety=value), panel, cell, kits
                    )
                    rows.append(row)
                    if row["result"] == "timeout":
                        traces.append(trace_failure(row, obs))
                        print(
                            "Timeout",
                            cell,
                            row["seed"],
                            row["side"],
                            value,
                            row["arm"],
                            flush=True,
                        )
    return rows, kits, traces


def duels(folder):
    rows, kits, traces = [], {}, []
    for first in shared.duel_batches(RELEASE.browser):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            root = Path(tmp)
            shared.duel(root, first, STUDY)
            expected = duel_inputs(first)
            if read(root / f"{first}.json") != expected:
                raise ValueError("Changed Duel inputs")
            with (root / f"{first}.jsonl").open() as stream:
                for g, r in zip(expected, map(json.loads, stream), strict=True):
                    if any(r[k] != g[k] for k in ("arm", "seed", "side")) or (
                        r["arm"] == "v14" and r["policySafety"] != 50
                    ):
                        raise ValueError("Wrong Duel start or safety")
                    row = shared.base.normalized(
                        dict(r, safety=50), prior.DUEL, prior.DUEL, kits
                    )
                    rows.append(row)
                    if row["result"] == "timeout":
                        traces.append(row)
    return rows, kits, traces


def arena_panel(folder, models):
    rows, traces = [], []
    for panel, blocks in RELEASE.arena.items():
        for block in blocks:
            with tempfile.TemporaryDirectory(dir=folder) as tmp:
                path, games = bt.batch(
                    Path(tmp),
                    panel,
                    [block],
                    lambda *args, p=panel: arena_schedule(models, p, *args),
                    2,
                )
                group = list(prior.collect(path, games, panel))
                if any(r["result"] == "timeout" for r in group):
                    with gzip.open(path) as stream:
                        for r, obs in zip(group, map(json.loads, stream), strict=True):
                            if r["result"] == "timeout":
                                traces.append(trace_failure(r, obs))
                rows.extend(group)
    return rows, traces


def split_arena(rows):
    baseline, teacher = [], []
    for r in rows:
        if r["arm"] not in ("v14", "stride", "revised"):
            raise ValueError("Unexpected Arena arm")
        if r["arm"] == "revised":
            if r["panel"] == "arena":
                raise ValueError("Unexpected teacher outside runner probes")
            teacher.append(dict(r, arm="stride"))
        else:
            baseline.append(r)
            if r["arm"] == "v14" or r["panel"] == "arena":
                teacher.append(r)
    prior.validate(baseline, RELEASE)
    prior.validate(teacher, RELEASE)
    return baseline, teacher


def runner_gate(probes):
    return all(
        p["retention"]["low"] >= -0.05
        and not p["revised"]["timeouts"]
        and not p["revised"]["targetErrors"]
        for p in probes.values()
    )


def arena_report(rows):
    base, teacher = split_arena(rows)
    panels, probes, levels = {}, {}, {}
    for name, blocks in RELEASE.arena.items():
        group = [r for r in base if r["panel"] == name]
        for cell, _, _ in blocks:
            for rival in prior.rivals(name, cell):
                subset = [r for r in group if r["cell"] == cell and r["rival"] == rival]
                info = prior.breakdown(subset)
                if name != "arena":
                    old = [
                        r for r in teacher if r["panel"] == name and r["cell"] == cell
                    ]
                    info["revised"] = prior.breakdown(old)["stride"]
                levels[cell + "/" + rival] = info
        if name != "arena":
            old = [r for r in teacher if r["panel"] == name]
            paired = [r for r in rows if r["panel"] == name and r["arm"] != "v14"]
            probes[name] = dict(
                prior.breakdown(group),
                revised=prior.breakdown(old)["stride"],
                retention=prior.interval(paired),
            )
            continue
        for mode in arena.MODES:
            subset = [r for r in group if r["cell"].startswith(mode)]
            panels[mode] = dict(prior.breakdown(subset), field=prior.interval(subset))
            if mode == "escape":
                panels[mode]["byRival"] = {
                    op: prior.interval([r for r in subset if r["rival"] == op])
                    for op in ("v14", "hunter")
                }
    aligned = prior.gates(panels, probes)
    retention = runner_gate(probes)
    return {
        "candidate": "stride-distilled-v1",
        "browserFixtureArm": "v14",
        "wildernessOrder": "Two equal contiguous workers. Stable Reversal prefix in each.",
        "crossoverSHA256": digest(read(OUT / "crossover.json")),
        "arenaArm": "stride",
        "parentArms": ["v14", "revised"],
        "sha256": {
            "stride": RELEASE.sha256,
            "v14": arena.prior.MODEL_SHA256,
            "revised": prior.SECOND.sha256,
        },
        "aligned": aligned,
        "runnerRetained": retention,
        "qualified": aligned["qualified"] and retention,
        "promote": aligned["promote"] and retention,
        "blocks": RELEASE.arena,
        "planSHA256": RELEASE.plan,
        "panels": panels,
        "probes": probes,
        "levels": levels,
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "seeds": len(prior.starts(RELEASE.arena)),
        "safety": 50,
        "draws": arena.DRAWS,
        "tail": arena.TAIL,
        "retentionMargin": -0.05,
        "recordsSHA256": digest(rows),
    }


def save_json(path, data):
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")


def publish_arena(rows, traces):
    receipt = arena_report(rows)
    OUT.mkdir(exist_ok=True)
    (OUT / "arena.json.gz").write_bytes(
        gzip.compress(
            json.dumps(rows, separators=(",", ":"), allow_nan=False).encode(), mtime=0
        )
    )
    save_json(OUT / "qualification.json", receipt)
    save_json(OUT / "timeouts.json", traces)
    print(
        "Arena", receipt["aligned"], "retention", receipt["runnerRetained"], flush=True
    )


def publish_browser(data, packets):
    client, matched = data
    rows = client[0] + matched[0]
    kits = {**client[1], **matched[1]}
    log = packets.read_text()
    evidence = shared.base.packet_evidence(log)
    if "(pass) Archived unified v14" not in log:
        raise ValueError("Expected full packet suite")
    artifacts = shared.artifacts(rows, kits, evidence, STUDY)
    STUDY.out.mkdir(parents=True, exist_ok=True)
    for name, content in artifacts.items():
        (STUDY.out / name).write_bytes(content)
    save_json(STUDY.out / "timeouts.json", client[2] + matched[2])
    print("Browser", read(STUDY.out / "study.json")["gates"], flush=True)


def stage(func, folder, *args):
    """Keep compact intermediate ledgers until all packet and venue checks finish."""
    result = func(folder, *args)
    with gzip.open(
        folder / (func.__name__ + ".json.gz"), "wt", compresslevel=1
    ) as stream:
        json.dump(result, stream, allow_nan=False)
    print("Collected", func.__name__, len(result[0]), flush=True)
    return result


def simulate(folder, packets):
    models, ids = frozen()
    folder.mkdir(parents=True, exist_ok=False)
    save_json(folder / "freeze.json", ids)
    roster = {
        "v14": read(prior.browser.MODEL),
        "stride": models["v14"],
        "revised": read(prior.SECOND.model),
    }
    print("Frozen", ids, flush=True)
    # One Duel, two Wilderness and two Arena workers.
    with ThreadPoolExecutor(max_workers=3) as pool:
        duel = pool.submit(stage, duels, folder)
        wild = pool.submit(stage, wilderness, folder, models)
        ring = pool.submit(stage, arena_panel, folder, roster)
        publish_arena(*ring.result())
        publish_browser((duel.result(), wild.result()), packets)
    if frozen()[1] != ids:
        raise ValueError("Checkpoint changed during qualification")


def verify_traces(rows, path):
    actual = read(path)
    keys = ("panel", "cell", "seed", "side", "arm", "safety", "ticks")

    def key(r):
        return tuple(r.get(k, 50) for k in keys)

    expected = [key(r) for r in rows if r["result"] == "timeout"]
    if sorted(map(key, actual)) != sorted(expected) or any(
        r.get("maxClearTicks", 0) >= 11 for r in actual
    ):
        raise ValueError("Missing or inconsistent timeout trace")


def verify():
    with gzip.open(OUT / "arena.json.gz") as stream:
        rows = json.load(stream)
    receipt = arena_report(rows)
    if digest(receipt) != digest(read(OUT / "qualification.json")):
        raise ValueError("Incorrect Arena receipt")
    verify_traces(rows, OUT / "timeouts.json")
    client = shared.verify(STUDY)
    with gzip.open(STUDY.out / "starts.jsonl.gz") as stream:
        verify_traces(map(json.loads, stream), STUDY.out / "timeouts.json")
    return {
        "aligned": receipt["aligned"],
        "runnerRetained": receipt["runnerRetained"],
        "browser": client["gates"],
        "qualified": client["passed"] and receipt["qualified"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--packets", type=Path)
    parser.add_argument("--crossover", action="store_true")
    args = parser.parse_args()
    if args.crossover:
        crossover()
    else:
        audit()
        if args.run:
            if not args.packets:
                parser.error("Supply the fresh DISTILL=1 client packet suite log")
            simulate(args.run.resolve(), args.packets)
        print(json.dumps(verify(), indent=2))
