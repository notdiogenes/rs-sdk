"""Evaluate locked v15 variants on shared v14 fixtures, independent of training."""

import argparse
import gzip
import json
import tempfile
from collections import Counter, defaultdict
from itertools import combinations, product
from pathlib import Path

import numpy as np

import v15_curiosity_referee as previous
from browser_qualifier import ROOT, bt, read, starts

prior = previous.prior
prev = previous.prev
replay = previous.replay
unpack = previous.unpack
OUT = ROOT / "v15-trio-referee"
WIDTH = {"capacity": 112, "observations": 96, "credit": 80}
ARMS = tuple(WIDTH)
PARENT = previous.SOURCES["curiosity"]
SOURCES = {k: ROOT / f"v15-trio-{k}" for k in ARMS}
FIRST = 4_294_600_000
TRAIN = 4_183_000_000
CELLS = prev.old.old.CELLS
DESIGN = {
    "standard": bt.blocks(FIRST, 16, CELLS),
    "depth": bt.blocks(FIRST + 32, 8, CELLS[:2]),
}
# Spare Deathmatch seeds are used in numeric order only for boundary exits.
QUALIFY = dict(
    DESIGN, standard=DESIGN["standard"][:2] + bt.blocks(FIRST + 2000, 18, CELLS[2:])
)
RESERVE = bt.blocks(FIRST + 128, 6, CELLS[2:])
MONITOR_N = 4
MASK = 0xA52FB981 ^ 0x31415926 ^ 0x7D91257B ^ 0x195AC71D


def schedule(v14, weights, task, *args):
    w = next(iter(weights.values()))
    models = {"v14": v14, "step0": w, "step8": w}
    batch, nets = prior.schedule(models, *task, *args)
    games = []
    for g in batch:
        if g["candidate"] == "v14" and "v14" in weights:
            games.append(g)
        if g["candidate"] != "step8":
            continue
        for name, model in weights.items():
            if name == "v14":
                continue
            nets[name] = nets["step8"]
            games.append(
                dict(
                    g,
                    candidate=name,
                    agents=[name if a == "step8" else a for a in g["agents"]],
                    mixed=dict(g["mixed"], v15=model),
                )
            )
    return games, nets


def simulate(folder, v14, weights, tasks, blocks, workers):
    folder.mkdir(exist_ok=True, parents=True)
    hashes = {name: prev.digest(w) for name, w in weights.items()}

    def plan(*args):
        games = []
        nets = None
        for task in tasks:
            batch, models = schedule(v14, weights, task, *args)
            if nets is not None and nets != models:
                raise ValueError("Incompatible venue")
            nets = models
            games.extend(dict(g, task=list(task)) for g in batch)
        return games, nets

    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path, games = bt.batch(Path(tmp), "trio", blocks, plan, workers)
        with gzip.open(path) as src:
            for g, r in zip(games, map(json.loads, src), strict=True):
                row = previous.inspect(g["task"], g, r)
                row.update(checkpoint=hashes[g["candidate"]])
                yield row


def qualify(folder, v14, weights, group, workers):
    for panel, kit, venue in product(QUALIFY, prev.KITS, prev.VENUES):
        task = panel, kit, venue
        dest = folder / ("-".join((group, *task)) + ".gz")
        if dest.exists():
            continue
        rows = []
        blocks = QUALIFY[panel]
        for i in range(0, len(blocks), 2):
            rows.extend(
                simulate(folder, v14, weights, [task], blocks[i : i + 2], workers)
            )
        dest.write_bytes(prior.compressed(rows))
        print(
            group,
            task,
            len(rows),
            [r["seed"] for r in rows if r.get("invalid")],
            flush=True,
        )


def monitor(folder, v14, weights, ck, workers):
    dest = folder / f"{ck}.gz"
    if dest.exists():
        return
    rows = []
    for venue in prev.VENUES:
        tasks = [("standard", kit, venue) for kit in prev.KITS]
        for r in simulate(folder, v14, weights, tasks, RESERVE, workers):
            rows.append(dict(r, trial="monitor", study=r["arm"], arm=ck))
    dest.write_bytes(prior.compressed(rows))
    print(ck, len(rows), [r["seed"] for r in rows if r.get("invalid")], flush=True)


def initial(parent, width):
    matrix = np.asarray(parent[290:-2]).reshape(19, 80)
    expanded = np.pad(matrix, ((0, 0), (0, width - 80)))
    return parent[:290] + expanded.ravel().tolist() + parent[-2:]


def check_seeds(fresh):
    held = set(starts(QUALIFY))
    tracked = set(starts({"monitor": RESERVE}))
    combined = fresh | held | tracked
    if (
        len(fresh) != 112
        or len(held) != 84
        or len(tracked) != 12
        or len(combined) != 208
    ):
        raise ValueError("Seed overlap or incomplete coverage")
    hierarchy = previous.hierarchy
    seen = set(hierarchy.REPLACEMENTS) | set(range(4186023004, 4186023008))
    seen.update(range(4183043004, 4183043008))
    seen.update(range(4183053004, 4183053008))
    for study in (previous, hierarchy, replay, prior):
        seen.update(starts(getattr(study, "QUALIFY", study.DESIGN)))
        seen.update(starts({"monitor": getattr(study, "RESERVE", study.MONITOR)}))
    for root in (
        *previous.SOURCES.values(),
        hierarchy.SOURCE,
        *replay.SOURCES.values(),
        prior.SOURCE,
        prev.SOURCE,
    ):
        seen.update(r["seed"] for r in unpack(root / "starts.json.gz"))
    if combined & seen:
        raise ValueError("Prior split reused")
    prev.check_seeds(combined)


def expected(r):
    """Undo Curiosity’s step 2 replacement and apply the new step 4 and 5 replacements."""
    if "archive" in r:
        return r
    offset = {2: -8, 4: 8, 5: 8}.get(r["step"], 0) if r["cell"] == "deathmatch22" else 0
    return dict(r, seed=r["seed"] - 4_186_000_000 + TRAIN + offset)


def identity(r):
    return (
        r["step"],
        replay.opening(r),
        r["branch"],
        r.get("archive"),
        r.get("origin"),
        r["depth"],
    )


def stages(rows, report):
    inherited = read(PARENT / "training.json")["goals"]
    visits = np.asarray(inherited["visits"])
    if len(report["stages"]) != 8:
        raise ValueError("Wrong update count")
    for step, stage in enumerate(report["stages"], 1):
        batch = [r for r in rows if r["step"] == step]
        regions = np.bincount(
            [i for r in batch for i in r.get("regions", [])], minlength=len(visits)
        )
        if (
            Counter(r["rival"] for r in batch) != stage["opponents"]
            or Counter(r["ending"] for r in batch) != stage["outcomes"]
            or regions.tolist() != stage["regions"]
            or any(
                r["cell"].startswith("deathmatch")
                and r["terminal"] in ("exit", "logout")
                for r in batch
            )
        ):
            raise ValueError("Training stage mismatch")
        visits += regions
    if report["goals"] != dict(inherited, visits=visits.tolist()):
        raise ValueError("Transition partition changed")


def audit():
    v14, parents, past = previous.audit()
    parent = parents["curiosity"]["step8"]
    expected_records = [expected(r) for r in past["curiosity"]]
    fresh = {r["seed"] for r in expected_records if "archive" not in r}
    check_seeds(fresh)
    archive = {
        (label, r["step"], replay.opening(r), r["branch"]): r
        for label, root in (("logout", prior.SOURCE), ("matched", prev.SOURCE))
        for r in unpack(root / "starts.json.gz")
        if r["depth"] is None
    }
    banks, reports = {}, {}
    first = None
    for arm, root in SOURCES.items():
        bank = read(root / "model.json")
        report = read(root / "training.json")
        rows = unpack(root / "starts.json.gz")
        if (
            prev.old.sha((root / "starts.json.gz").read_bytes()) != report["sha256"]
            or prev.old.sha((root / "model.json").read_bytes()) != report["model"]
            or prev.old.sha((PARENT / "model.json").read_bytes()) != report["source"]
            or report["arm"] != arm
            or set(bank) != set(prior.CHECKPOINTS)
            or bank["step0"] != initial(parent, WIDTH[arm])
            or any(
                len(w) != 292 + WIDTH[arm] * 19
                or w[:290] != parent[:290]
                or w[-2:] != [24, 0.45]
                or not np.isfinite(w).all()
                for w in bank.values()
            )
            or len(rows) != 4096
            or report["starts"] != 4096
            or replay.audit_training(rows, archive, MASK) != fresh
        ):
            raise ValueError("Training provenance changed")
        stages(rows, report)
        if first is None:
            first = rows
        for r, s, b in zip(rows, expected_records, first, strict=True):
            if identity(r) != identity(s) or r["path"][0] != b["path"][0]:
                raise ValueError("Schedule mismatch")
            if r["step"] == 1 and (r["path"], r["reward"]) != (b["path"], b["reward"]):
                raise ValueError("Different initial behavior")
        reports[arm] = report
        banks[arm] = bank
    return v14, parent, banks, reports


def verify(r, cell, digest, fixtures):
    if r["checkpoint"] != digest:
        raise ValueError("Wrong policy")
    if r.get("invalid"):
        if (
            not cell.startswith("deathmatch")
            or r["result"] != "exit"
            or min(r["final"][1::2]) >= 3520
        ):
            raise ValueError("Invalid quarantine")
        return
    key = r["kit"], r["seed"], r["side"], r["role"], r.get("depth")
    spec = r["gear"], r["start"]
    stream = None if r["arm"] == "v14" else prev.mid.stream(r["seed"], r["side"], 0)
    gear = prev.anchor("v14") if r["kit"] == "fixed" else prev.outfit(r["seed"])
    if (
        r["gear"] != prev.digest(gear)
        or r["rival"] != "v14"
        or r["cell"] != cell
        or fixtures.setdefault(key, spec) != spec
        or r["stream"] != stream
    ):
        raise ValueError("Unmatched fixture")


def retention(raw, parent, banks):
    expected_keys = {}
    for ck in prior.CHECKPOINTS:
        weights = (
            {"curiosity": parent}
            if ck == "step0"
            else {arm: banks[arm][ck] for arm in ARMS}
        )
        for arm, weight in weights.items():
            digest = prev.digest(weight)
            for cell, start, n in RESERVE:
                for fixture in product(
                    prev.KITS, prev.VENUES, range(start, start + n), range(2)
                ):
                    expected_keys[(ck, arm, *fixture)] = cell, digest
    fixtures = {}
    for r in raw:
        key = tuple(r[k] for k in ("arm", "study", "kit", "venue", "seed", "side"))
        if (
            key not in expected_keys
            or r["trial"] != "monitor"
            or r.get("role", "deathmatch") != "deathmatch"
        ):
            raise ValueError("Unexpected monitor")
        cell, digest = expected_keys.pop(key)
        verify(r, cell, digest, fixtures)
    if expected_keys:
        raise ValueError("Missing monitor")
    rows, schedule, invalid = previous.select(
        raw, RESERVE, MONITOR_N, 8 * (1 + len(ARMS) * 8)
    )
    scores = {}
    for arm in ARMS:
        scores[arm] = {}
        for ck in prior.CHECKPOINTS:
            group = {
                (r["kit"], r["venue"], r["seed"], r["side"]): r
                for r in rows
                if r["arm"] == ck and r["study"] in ("curiosity", arm)
            }
            if ck == "step0":
                before = group
            scores[arm][ck] = {}
            for label in ("all", *prev.KITS, *prev.VENUES):
                keys = {k for k in group if label == "all" or label in k[:2]}
                won = {k for k in keys if group[k]["win"]}
                ref = {k for k in keys if before[k]["win"]}
                scores[arm][ck][label] = {
                    "starts": len(keys),
                    "wins": len(won),
                    "retained": len(ref & won),
                    "lost": len(ref - won),
                    "gained": len(won - ref),
                    "timeouts": sum(group[k]["timeout"] for k in keys),
                }
    return rows, {
        "updates": scores,
        "schedule": schedule,
        "invalid": invalid,
        "seeds": len(schedule),
        "starts": len(rows),
    }


def validate(raw, weights):
    hashes = {k: prev.digest(w) for k, w in weights.items()}
    remaining = {}
    for trial, blocks in QUALIFY.items():
        for cell, start, n in blocks:
            roles = (
                ("deathmatch",)
                if cell.startswith("deathmatch")
                else (("escape", "pursuit") if trial == "standard" else ("escape",))
            )
            names = tuple(k for k in weights if trial == "standard" or k != "v14")
            for kit in prev.KITS:
                depths = prev.PROBES[kit] if trial == "depth" else (None,)
                for fixture in product(
                    names, range(start, start + n), range(2), prev.VENUES, roles, depths
                ):
                    remaining[(trial, kit, *fixture)] = cell
    fixtures = {}
    for r in raw:
        key = (
            r.get("trial", "standard"),
            r["kit"],
            r["arm"],
            r["seed"],
            r["side"],
            r["venue"],
            r.get("role", "deathmatch"),
            r.get("depth"),
        )
        if key not in remaining:
            raise ValueError("Unexpected qualification fixture")
        verify(r, remaining.pop(key), hashes[r["arm"]], fixtures)
    if remaining:
        raise ValueError("Missing fixture")
    dm = [r for r in raw if r.get("role", "deathmatch") == "deathmatch"]
    rows, schedule, invalid = previous.select(
        dm, QUALIFY["standard"][2:], 16, 8 * len(weights)
    )
    rows.extend(r for r in raw if r.get("role", "deathmatch") != "deathmatch")
    design = dict(DESIGN, standard=DESIGN["standard"][:2] + schedule)
    return rows, design, invalid


def panel(r):
    if r["trial"] == "standard":
        return r["role"]
    return (
        "untrainedDistances"
        if r["depth"] == (24 if r["kit"] == "fixed" else 14)
        else "trainingDistances"
    )


def compare(rows):
    """Resample entire seeds within each level, pairing all policies and venues."""
    result = {}
    for label in (
        "escape",
        "pursuit",
        "deathmatch",
        "trainingDistances",
        "untrainedDistances",
    ):
        block = [r for r in rows if panel(r) == label]
        fields = ("win", "dead", "timeout") + (
            () if label == "deathmatch" else ("away", "logout", "ownExit")
        )
        names = tuple(
            k for k in ("v14", "curiosity", *ARMS) if any(r["arm"] == k for r in block)
        )
        totals = {}
        clusters = defaultdict(list)
        for name in names:
            group = [r for r in block if r["arm"] == name]
            totals[name] = {}
            for split in ("all", *prev.KITS, *prev.VENUES):
                part = [r for r in group if split in ("all", r["kit"], r["venue"])]
                totals[name][split] = dict(
                    starts=len(part), **{k: sum(r[k] for r in part) for k in fields}
                )
            for r in group:
                clusters[r["cell"], r["seed"], name].append([r[k] for k in fields])
        rng = np.random.default_rng(235)
        strata = []
        for cell in sorted({r["cell"] for r in block}):
            seeds = sorted({r["seed"] for r in block if r["cell"] == cell})
            means = np.asarray(
                [
                    [np.mean(clusters[cell, s, name], axis=0) for name in names]
                    for s in seeds
                ]
            )
            counts = rng.multinomial(
                len(seeds), np.full(len(seeds), 1 / len(seeds)), size=10000
            )
            strata.append(
                (counts @ means.reshape(len(seeds), -1)).reshape(
                    -1, len(names), len(fields)
                )
                / len(seeds)
            )
        draws = np.mean(strata, axis=0)
        intervals = {}
        for i, j in combinations(range(len(names)), 2):
            ci = np.quantile(
                draws[:, j] - draws[:, i], [0.025, 0.975], axis=0
            ).T.tolist()
            intervals[f"{names[j]} - {names[i]}"] = dict(zip(fields, ci, strict=True))
        result[label] = {
            "totals": totals,
            "interval95": intervals,
            "seeds": sum(1 for c, s, name in clusters if name == names[0]),
        }
    return result


def report(folder, v14, parent, banks, reports):
    raw = [
        r
        for group in ("controls", "variants")
        for task in product(QUALIFY, prev.KITS, prev.VENUES)
        for r in unpack(folder / ("-".join((group, *task)) + ".gz"))
    ]
    weights = {
        "v14": v14,
        "curiosity": parent,
        **{arm: bank["step8"] for arm, bank in banks.items()},
    }
    rows, design, invalid = validate(raw, weights)
    raw_monitor = [r for ck in prior.CHECKPOINTS for r in unpack(folder / f"{ck}.gz")]
    monitored, tracking = retention(raw_monitor, parent, banks)
    held = set(starts(design))
    sampled = set(starts({"monitor": tracking["schedule"]}))
    omitted = {
        "qualification": [r for r in raw if r["seed"] not in held],
        "monitor": [r for r in raw_monitor if r["seed"] not in sampled],
    }
    digests = {k: r["model"] for k, r in reports.items()}
    checkpoints = {name: prev.digest(w) for name, w in weights.items()}
    output = {
        "models": digests,
        "parentSource": reports["credit"]["source"],
        "training": {
            a: {"starts": r["starts"], "sha256": r["sha256"]}
            for a, r in reports.items()
        },
        "comparison": {
            "rival": "v14",
            "interval": "Paired percentile bootstrap of seeds within each level, 10000 draws",
            "away": "Runner exited or logged out, including when the evaluated policy was pursuing",
            "depth": "Curiosity and its three continuations only",
        },
        "checkpoints": checkpoints,
        "starts": len(rows),
        "seeds": len(held),
        "design": design,
        "invalid": invalid,
        "trials": Counter(r["trial"] for r in rows),
        "results": compare(rows),
    }
    tracking.update(models=digests, parent=checkpoints["curiosity"])
    OUT.mkdir(exist_ok=True)
    for name, data, summary in (
        ("monitor", monitored, tracking),
        ("starts", rows, output),
        ("unscored", omitted, output),
    ):
        blob = prior.compressed(data)
        (OUT / f"{name}.json.gz").write_bytes(blob)
        summary["unscoredSha256" if name == "unscored" else "sha256"] = prev.old.sha(
            blob
        )
    for name, data in (("qualification", output), ("retention", tracking)):
        (OUT / f"{name}.json").write_text(
            json.dumps(data, indent=2, allow_nan=False) + "\n"
        )


def run(folder, workers, phase):
    if phase == "controls":
        v14, previous_banks, _ = previous.audit()
        parent = previous_banks["curiosity"]["step8"]
    else:
        v14, parent, banks, reports = audit()
    if phase in ("all", "controls"):
        qualify(folder, v14, {"v14": v14, "curiosity": parent}, "controls", workers)
    if phase in ("all", "variants"):
        qualify(
            folder, v14, {k: b["step8"] for k, b in banks.items()}, "variants", workers
        )
    if phase in ("all", "monitor"):
        monitor(folder, v14, {"curiosity": parent}, "step0", workers)
        for ck in prior.CHECKPOINTS[1:]:
            monitor(
                folder, v14, {arm: bank[ck] for arm, bank in banks.items()}, ck, workers
            )
    if phase in ("all", "report"):
        report(folder, v14, parent, banks, reports)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--workers", type=int, choices=(1, 2, 3, 4), default=2)
    parser.add_argument(
        "--phase",
        choices=("all", "controls", "monitor", "variants", "report"),
        default="all",
    )
    args = parser.parse_args()
    run(args.folder.resolve(), args.workers, args.phase)
