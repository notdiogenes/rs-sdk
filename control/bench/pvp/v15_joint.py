"""Four joint-policy studies, starting from the frozen Expanding Starts checkpoint."""

import argparse
import gzip
import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

import v15_four as prev

ROOT = prev.q.ROOT / "v15-joint"
STUDIES = ("sampling", "distance", "balance", "branches")
FIRST = 4_240_000_000
SOURCE = prev.OUT / "model.json"
if (
    hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    != "96951a4ed105891a2a58cf3bdaddb610d4786547d3e3978d9c808d59b50f2a14"
):
    raise ValueError("Changed starting weights")
FROZEN = json.loads(SOURCE.read_text())["curriculum"]["weights"]
INITIAL = np.array(FROZEN[290:-1]).reshape(15, 56)
assert prev.pack(INITIAL) == FROZEN


def initial(study):
    if study == "sampling":
        return {f"t{t}": prev.pack(INITIAL, t / 100) for t in (0, 15, 40, 75)}
    names = {
        "balance": ["plain", "pc"],
        "branches": ["reference", "branch"],
        "distance": ["learner"],
    }
    return {k: FROZEN for k in names[study]}


def design(cell, first, n, arms, study, stage):
    # At full distance use the exact standard spawn. Earlier stages retain a
    # random near-to-far mix while adding the standard lane at each level.
    games, nets = prev.design(
        cell,
        first,
        n,
        arms,
        "contrast" if study == "branches" else "curriculum",
        stage,
        0,
    )
    for g in games:
        m = g["mixed"]
        if not stage or not cell.startswith("escape"):
            continue
        seed = g["seed"]
        maximum = 169 if cell.endswith("22") else 233
        if stage == 4 or (seed - first) % 4 == stage - 1:
            m.pop("curriculumDepth", None)
        else:
            radius = min(maximum, (63, 127, 233)[stage - 1])
            m["curriculumDepth"] = int(np.random.default_rng(seed).integers(radius + 1))
    return games, nets


def batch(folder, study, stage, arms):
    folder = folder / study
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{stage}.json.gz"
    first = FIRST + (STUDIES.index(study) * 1_000_000 + stage * 10000 if stage else 0)
    n = 18 if not stage else (24 if study == "distance" else 12)
    signature = [study, stage, arms, n, first]
    if path.exists():
        with gzip.open(path) as f:
            spec, rows = json.load(f)
        if spec != signature:
            raise ValueError("Changed study")
        return rows
    target = folder / str(stage)
    src, games = prev.q.bt.batch(
        target,
        study,
        prev.q.bt.blocks(first, n, prev.CELLS),
        lambda *a: design(*a, arms, study, stage),
        1,
    )
    rows = prev.wild_results(src, games)
    if not stage:
        rows.extend(prev.duel_results(target / "duel", first, arms))
    prev.tag(rows, study, stage)
    path.write_bytes(
        gzip.compress(
            json.dumps([signature, rows], separators=(",", ":")).encode(),
            compresslevel=1,
            mtime=0,
        )
    )
    print(
        study,
        stage,
        len(rows),
        sum(r["away"] for r in rows),
        prev.summary(rows),
        flush=True,
    )
    return rows


def project(a, b, enable):
    """Project only opposing components, symmetrically, within each output row."""
    x, y = a.copy(), b.copy()
    dots = (a * b).sum(axis=1)
    norm_a = (a * a).sum(axis=1)
    norm_b = (b * b).sum(axis=1)
    if enable:
        conflict = np.minimum(dots, 0)
        x -= (conflict / np.maximum(norm_b, 1e-15))[:, None] * b
        y -= (conflict / np.maximum(norm_a, 1e-15))[:, None] * a

    def cosine(u, v):
        return float(np.vdot(u, v) / max(1e-15, np.linalg.norm(u) * np.linalg.norm(v)))

    return (x + y) / 2, {
        "cosine": cosine(a, b),
        "conflicts": int((dots < 0).sum()),
        "postCosine": cosine(x, y),
    }


def arm_summary(rows):
    data = prev.summary(rows)
    escapes = [r for r in rows if r["cell"].startswith("escape")]
    data.update(
        away=sum(r["away"] for r in escapes),
        escapeStarts=len(escapes),
        standardStarts=sum(r["depth"] is None for r in escapes),
        standardAway=sum(r["away"] for r in escapes if r["depth"] is None),
        choices={
            k: sum(r["audit"]["counts"][k] for r in rows)
            for k in ("attack", "cast", "eat", "walk", "wait")
        },
    )
    return data


def contrast(rows, w):
    # Branch after a verified shared prefix. Compare the complete suffixes.
    # Report successful disengagements separately, preserving all terminal scores.
    examples, info = prev.lessons(rows, True)
    pairs = {}
    for r in rows:
        if r["cell"].startswith("escape"):
            key = tuple(r[k] for k in ("cell", "venue", "seed", "side", "rival"))
            pairs.setdefault(key, []).append(r)
    info.update(
        oneAway=sum(a["away"] != b["away"] for a, b in pairs.values()),
        bothAway=sum(a["away"] and b["away"] for a, b in pairs.values()),
    )
    return prev.gradient(examples, w), info


def optimize(folder, study):
    arms = initial(study)
    stages = []
    records = []
    candidates = {}
    for stage in range(1, 5):
        rows = batch(folder, study, stage, arms)
        stats = {}
        for key in list(arms):
            if key == "branch":
                continue
            w = np.array(arms[key][290:-1]).reshape(15, 56)
            selected = (
                rows if study == "branches" else [r for r in rows if r["arm"] == key]
            )
            info = arm_summary(selected)
            if study == "branches":
                grad, extra = contrast(selected, w)
                info.update(extra)
            elif study == "balance":
                grad, extra = project(
                    *(
                        prev.gradient(
                            prev.lessons(
                                [r for r in selected if r["cell"].startswith(mode)],
                                False,
                            )[0],
                            w,
                        )
                        for mode in ("escape", "deathmatch")
                    ),
                    key == "pc",
                )
                info.update(extra)
            else:
                grad = prev.gradient(prev.lessons(selected, False)[0], w)
            if not np.isfinite(grad).all():
                raise ValueError("Nonfinite update")
            actor = (w + 0.22 * grad).round(7)
            arms[key] = prev.pack(actor)
            if study == "branches":
                arms["branch"] = arms[key]
            if stage % 2 == 0:
                candidates[(key if study == "balance" else "step") + str(stage)] = (
                    prev.pack(actor, 0.15)
                )
            info["updateNorm"] = float(np.linalg.norm(actor - w))
            stats[key] = info
        records.extend(prev.strip(rows))
        stages.append(stats)
        print("update", study, stage, stats, flush=True)
    return candidates, records, stages


def select(study, candidates, rows):
    report = prev.select(study, candidates, rows)
    eligible = [
        name
        for name, w in candidates.items()
        if w[-1] > 0 and not name.startswith("plain")
    ]
    report["winner"] = max(eligible, key=report["validation"].get)
    for name in candidates:
        group = [r for r in rows if r["arm"] == name]
        report["metrics"][name] = arm_summary(group)
    return report


def run(folder, study):
    if study == "sampling":
        candidates, records, stages = initial(study), [], []
    else:
        candidates, records, stages = optimize(folder, study)
    validation = batch(folder, study, 0, candidates)
    result = select(study, candidates, validation)
    result["stages"] = stages
    records.extend(prev.strip(validation))
    print("selected", study, result["winner"], result["validation"], flush=True)
    return candidates, records, result


def save(results, output):
    output.mkdir(parents=True, exist_ok=True)
    bank = {s: c for s, (c, _, _) in zip(STUDIES, results, strict=True)}
    studies = {s: r for s, (_, _, r) in zip(STUDIES, results, strict=True)}
    model = {s: {"weights": bank[s][studies[s]["winner"]]} for s in STUDIES}
    rows = [row for _, records, _ in results for row in records]
    seeds = sorted({r["seed"] for r in rows})
    blob = gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    (output / "starts.json.gz").write_bytes(blob)
    for name, data in [
        ("candidates", bank),
        ("model", model),
        (
            "training",
            {
                "studies": studies,
                "seeds": seeds,
                "starts": len(rows),
                "sha256": hashlib.sha256(blob).hexdigest(),
            },
        ),
    ]:
        (output / (name + ".json")).write_text(
            json.dumps(data, indent=2, allow_nan=False) + "\n"
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--jobs", type=int, choices=range(1, 5), default=4)
    p.add_argument("--output", type=Path, default=ROOT)
    args = p.parse_args()
    with ProcessPoolExecutor(args.jobs) as pool:
        jobs = [pool.submit(run, args.folder.resolve(), s) for s in STUDIES]
        save([j.result() for j in jobs], args.output)
