"""Independent, fixed-schedule Stride successor qualification."""

import argparse
import gzip
import hashlib
import json
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

import numpy as np

import distill_referee as previous
import stride_referee as prior
from distill_referee import (
    arena_schedule,
    browser_schedule,
    runner_gate,
    save_json,
    stage,
    trace_failure,
    verify_traces,
)
from stride_referee import ROOT, arena, bt, digest, read, shared

OUT = ROOT / "stride-next-referee"
MODEL = ROOT / "stride-next/model.json"
RELEASE = prior.Release(
    MODEL,
    OUT,
    4_140_000_000,
    "fa322079b23d08e24f029d26d555cd7e74c8a177f8eb4a2d9784ca6a76c419f3",
    "5a809f8eb6b09401769e2ca79d8a409a6d64eb67fdcaa838976e5147f1722539",
)
DEVELOPMENT = range(4_145_000_000, 4_150_000_000)


def audit_release(release, development, earlier):
    prior.audit(release)
    used = set()
    for trial in earlier:
        used.update(trial.seeds)
        used.update(read(trial.model.with_name("training.json"))["seeds"])
    if used.intersection(release.seeds) or any(s in development for s in release.seeds):
        raise ValueError("Holdout overlaps development or an earlier Stride run")


def audit():
    audit_release(RELEASE, DEVELOPMENT, (prior.FIRST, prior.SECOND, previous.RELEASE))


def historical_failures():
    timeouts = read(previous.STUDY.out / "timeouts.json")
    return previous.historical_timeouts().union(r["seed"] for r in timeouts)


def verify_development(training, release, development, exceptions):
    files, seeds = {}, set()
    for path in sorted(release.model.parent.glob("*.json.gz")):
        with gzip.open(path) as stream:
            rows = json.load(stream)
        seeds.update(r["seed"] for r in rows)
        files[path.name] = {
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "starts": len(rows),
        }
    if (
        not seeds
        or sorted(seeds) != training["seeds"]
        or files != training["files"]
        or any(s not in exceptions and s not in development for s in seeds)
        or seeds.intersection(release.seeds)
    ):
        raise ValueError("Stale training evidence or unregistered development seeds")


def load_candidate(release, development, exceptions, parent):
    parents, ids = parent.frozen()
    candidate = read(release.model)
    training = read(release.model.with_name("training.json"))
    verify_development(training, release, development, exceptions)
    sha = hashlib.sha256(release.model.read_bytes()).hexdigest()
    w = np.asarray(candidate["weights"])
    if (
        sha != release.sha256
        or sha != training["sha256"]
        or training["selected"] != candidate["selected"]
        or ids["v14"] != training["parent"]
        or candidate["schema"] != "stride-distilled-v1"
        or w.shape != (6368,)
        or not np.isfinite(w).all()
        or candidate["weights"][:230] != parents["v14"]["weights"][:230]
    ):
        raise ValueError("Changed controller, lineage or fixed v14 prefix")
    previous.validate_tree(candidate)
    return {"v14": candidate, "reversal": None}, dict(ids, v14=sha, parent=ids["v14"])


def frozen():
    return load_candidate(RELEASE, DEVELOPMENT, historical_failures(), previous)


def duel_inputs(first):
    return prior.duel_inputs(first, RELEASE)


STUDY = shared.Study(
    RELEASE.browser, frozen, duel_inputs, OUT / "browser", prior.browser.movement
)


@dataclass(frozen=True)
class Protocol:
    release: prior.Release
    study: shared.Study
    parent_sha: str
    packet_flag: str

    def __post_init__(self):
        if (
            self.study.out != self.release.out / "browser"
            or self.study.design != self.release.browser
            or digest([self.release.browser, self.release.arena]) != self.release.plan
        ):
            raise ValueError("Mismatched schedule or receipt directory")


DEFAULT = Protocol(RELEASE, STUDY, previous.RELEASE.sha256, "STRIDE_NEXT")


def terminal(row):
    if row["result"] == "ko":
        return "mutual" if row["mutual"] else ("win" if row["win"] else "loss")
    if row["result"] == "exit":
        if row["ownExit"] and row["rivalExit"]:
            return "bothExit"
        return "ownExit" if row["ownExit"] else "rivalExit"
    return row["result"]


def paired_endings(rows):
    """Explain the paired Escape score difference on the same seeds and seats."""
    pairs = {}
    for r in rows:
        pair = pairs.setdefault((r["seed"], r["side"]), {})
        if r["arm"] in pair:
            raise ValueError("Duplicate paired ending")
        pair[r["arm"]] = r
    counts = Counter()
    for pair in pairs.values():
        if set(pair) != {"stride", "v14"}:
            raise ValueError("Missing paired ending")
        old, new = pair["v14"], pair["stride"]
        counts[(terminal(old), terminal(new), new["utility"] - old["utility"])] += 1
    return [
        {"v14": a, "candidate": b, "scoreChange": d / 10, "starts": n}
        for (a, b, d), n in sorted(counts.items())
    ]


def wilderness(folder, models, protocol=DEFAULT):
    rows, kits, traces = [], {}, []
    for panel, cell, first, n, value in shared.panels(protocol.release.browser):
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


def duels(folder, protocol=DEFAULT):
    rows, kits, traces = [], {}, []
    for first in shared.duel_batches(protocol.release.browser):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            root = Path(tmp)
            shared.duel(root, first, protocol.study)
            expected = protocol.study.fixtures(first)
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


def arena_panel(folder, models, protocol=DEFAULT):
    rows, traces = [], []
    for panel, blocks in protocol.release.arena.items():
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


def split_arena(rows, protocol=DEFAULT):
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
    prior.validate(baseline, protocol.release)
    prior.validate(teacher, protocol.release)
    return baseline, teacher


def arena_report(rows, protocol=DEFAULT):
    base, teacher = split_arena(rows, protocol)
    panels, probes, levels = {}, {}, {}
    for name, blocks in protocol.release.arena.items():
        group = [r for r in base if r["panel"] == name]
        for cell, _, _ in blocks:
            for rival in prior.rivals(name, cell):
                subset = [r for r in group if r["cell"] == cell and r["rival"] == rival]
                info = prior.breakdown(subset)
                if name == "arena" and cell.startswith("escape"):
                    info["pairedEndings"] = paired_endings(subset)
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
        "candidate": protocol.release.model.parent.name,
        "schema": "stride-distilled-v1",
        "parentSHA256": protocol.parent_sha,
        "browserFixtureArm": "v14",
        "wildernessOrder": "Two equal contiguous workers. Stable Reversal prefix in each.",
        "crossoverSHA256": digest(read(previous.OUT / "crossover.json")),
        "arenaArm": "stride",
        "parentArms": ["v14", "revised"],
        "sha256": {
            "stride": protocol.release.sha256,
            "v14": arena.prior.MODEL_SHA256,
            "revised": prior.SECOND.sha256,
        },
        "aligned": aligned,
        "runnerRetained": retention,
        "qualified": aligned["qualified"] and retention,
        "promote": aligned["promote"] and retention,
        "blocks": protocol.release.arena,
        "planSHA256": protocol.release.plan,
        "panels": panels,
        "probes": probes,
        "levels": levels,
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "seeds": len(prior.starts(protocol.release.arena)),
        "safety": 50,
        "draws": arena.DRAWS,
        "tail": arena.TAIL,
        "retentionMargin": -0.05,
        "recordsSHA256": digest(rows),
    }


def publish_arena(rows, traces, protocol=DEFAULT):
    receipt = arena_report(rows, protocol)
    protocol.release.out.mkdir(exist_ok=True)
    (protocol.release.out / "arena.json.gz").write_bytes(
        gzip.compress(
            json.dumps(rows, separators=(",", ":"), allow_nan=False).encode(), mtime=0
        )
    )
    save_json(protocol.release.out / "qualification.json", receipt)
    save_json(protocol.release.out / "timeouts.json", traces)
    print(
        "Arena", receipt["aligned"], "retention", receipt["runnerRetained"], flush=True
    )


def publish_browser(data, packets, protocol=DEFAULT):
    client, matched = data
    rows = client[0] + matched[0]
    kits = {**client[1], **matched[1]}
    log = packets.read_text()
    evidence = shared.base.packet_evidence(log)
    if "(pass) Archived unified v14" not in log:
        raise ValueError(f"Expected full {protocol.packet_flag} packet suite")
    artifacts = shared.artifacts(rows, kits, evidence, protocol.study)
    protocol.study.out.mkdir(parents=True, exist_ok=True)
    for name, content in artifacts.items():
        (protocol.study.out / name).write_bytes(content)
    save_json(protocol.study.out / "timeouts.json", client[2] + matched[2])
    print("Browser", read(protocol.study.out / "study.json")["gates"], flush=True)


def simulate(folder, packets, protocol=DEFAULT):
    models, ids = protocol.study.freeze()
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
        duel = pool.submit(stage, duels, folder, protocol)
        wild = pool.submit(stage, wilderness, folder, models, protocol)
        ring = pool.submit(stage, arena_panel, folder, roster, protocol)
        publish_arena(*ring.result(), protocol=protocol)
        publish_browser((duel.result(), wild.result()), packets, protocol)
    if protocol.study.freeze()[1] != ids:
        raise ValueError("Checkpoint changed during qualification")


def verify(protocol=DEFAULT):
    with gzip.open(protocol.release.out / "arena.json.gz") as stream:
        rows = json.load(stream)
    receipt = arena_report(rows, protocol)
    if digest(receipt) != digest(read(protocol.release.out / "qualification.json")):
        raise ValueError("Incorrect Arena receipt")
    verify_traces(rows, protocol.release.out / "timeouts.json")
    client = shared.verify(protocol.study)
    with gzip.open(protocol.study.out / "starts.jsonl.gz") as stream:
        verify_traces(map(json.loads, stream), protocol.study.out / "timeouts.json")
    return {
        "aligned": receipt["aligned"],
        "runnerRetained": receipt["runnerRetained"],
        "browser": client["gates"],
        "qualified": client["passed"] and receipt["qualified"],
        "promote": client["passed"] and receipt["promote"],
    }


def main(protocol=DEFAULT):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--packets", type=Path)
    args = parser.parse_args()
    if args.run:
        if not args.packets:
            parser.error("Supply a fresh STRIDE_NEXT=1 packet test log")
        simulate(args.run.resolve(), args.packets, protocol)
    print(json.dumps(verify(protocol), indent=2))


if __name__ == "__main__":
    audit()
    main()
