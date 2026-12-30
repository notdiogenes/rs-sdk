"""Four local v15 studies. Development outcomes only, no tactical targets."""

import argparse
import gzip
import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from v15_sequence_duel import OPPONENTS, SEQUENCE
from v15_sequence_duel import run as duel
from v15_sequence_train import probs, summary
from v15_train import CELLS, build, q, score

OUT = q.ROOT / "v15-four"
STUDIES = ("inference", "contrast", "curriculum", "diversity")
W = 56
BASE = np.pad(np.array(SEQUENCE[290:]).reshape(15, 48), ((0, 0), (0, 8)))
assert (
    hashlib.sha256((q.ROOT / "v15-sequence/model.json").read_bytes()).hexdigest()
    == "6bb0440d27dd3278e7aa56b634b9ba0a33800b131d7621d0c86080bf9c28ddfe"
)


def pack(w, temp=0):
    return SEQUENCE[:290] + w.round(7).ravel().tolist() + [temp]


def fork_at(seed):
    return 6 * (1 + seed % 4)


def design(cell, first, n, arms, study, stage, radius):
    games, nets = [], {}
    escape = cell.startswith("escape")
    for v, venue in enumerate(("arena", "browser")):
        chunk, net = build(
            cell, first, n, arms, venue, ("hunter" if escape else "v14",)
        )
        nets.update(net)
        for g in chunk:
            m = g["mixed"]
            seed = g["seed"]
            rival = tuple(OPPONENTS)[(seed - first + v + stage) % 3]
            g["rival"] = rival
            if rival != "v14":
                del m["rivalWeights"]
                m.update(opponent="v15", rivalV15=OPPONENTS[rival])
            explore = (4 * seed + 2 * v + g["side"]) & 0xFFFFFFFF
            if stage:
                m["development"] = True
                if study in ("contrast", "curriculum"):
                    m["explore"] = explore
                if study == "contrast" and g["candidate"] == "branch":
                    m["fork"] = {"at": fork_at(seed), "seed": explore ^ 0x1EAC7603}
                if study == "curriculum" and escape:
                    m["curriculumDepth"] = int(
                        np.random.default_rng(seed).integers(radius + 1)
                    )
            if m["v15"][-1] > 0:
                m["explore"] = explore
            games.append(g)
    return games, nets


def simulate(folder, study, stage, arms, n, radius=0):
    first = (
        4_260_000_000 + (STUDIES.index(study) * 1000000 if stage else 0) + stage * 10000
    )
    folder = folder / str(stage)
    path, games = q.bt.batch(
        folder,
        study,
        q.bt.blocks(first, n, CELLS),
        lambda *a: design(*a, arms, study, stage, radius),
        1,
    )
    rows = wild_results(path, games)
    if not stage:
        rows += duel_results(folder / "duel", first, arms)
    return tag(rows, study, stage)


def tag(rows, study, stage):
    for r in rows:
        r.update(study=study, stage=stage, phase="train" if stage else "validation")
    return rows


def wild_results(path, games):
    rows = []
    with gzip.open(path) as f:
        for g, r in zip(games, map(json.loads, f), strict=True):
            m = g["mixed"]
            if (g["seed"], g["side"], g["candidate"], g["rival"]) != (
                r["seed"],
                r["side"],
                r["arm"],
                r["rival"],
            ):
                raise ValueError("Wrong start")
            a = r["sample"]["full"]
            if a["targetErrors"] or a.get("unconfirmed"):
                raise ValueError("Dispatch failure")
            win, alive, away, reward = score(r, m["verifyEscape"], 50)
            rows.append(
                {
                    "seed": g["seed"],
                    "side": g["side"],
                    "rival": g["rival"],
                    "arm": g["candidate"],
                    "cell": m["backbone"].split("-")[0],
                    "venue": "browser" if "fleet" in m else "arena",
                    "depth": m.get("curriculumDepth"),
                    "reward": reward,
                    "win": win,
                    "alive": alive,
                    "away": away,
                    "timeout": int(r["outcome"] == "timeout"),
                    "audit": a["v15"],
                }
            )
    return rows


def duel_results(folder, first, arms):
    rows = []
    for i, rival in enumerate(OPPONENTS):
        for r in duel(folder, first + 5000 + 8 * i, 8, arms, False, rival, settle=True):
            rows.append(
                {
                    "seed": r["seed"],
                    "side": r["side"],
                    "rival": rival,
                    "arm": r["arm"],
                    "cell": "duel",
                    "venue": "duel",
                    "reward": r["win"],
                    "win": r["win"],
                    "alive": int(not r["dead"] and not r["timeout"]),
                    "away": 0,
                    "timeout": r["timeout"],
                    "delayedMutual": r["delayedMutual"],
                    "audit": r["v15"],
                }
            )
    return rows


def batch(folder, study, stage, arms, n, radius=0):
    path = folder / f"{stage}.json.gz"
    spec = [study, stage, arms, n, radius] + ([] if stage else ["settled"])
    folder.mkdir(parents=True, exist_ok=True)
    if path.exists():
        with gzip.open(path) as f:
            prior, rows = json.load(f)
        if prior != spec:
            raise ValueError("Stale specifications")
        return rows
    rows = simulate(folder, study, stage, arms, n, radius)
    path.write_bytes(
        gzip.compress(
            json.dumps([spec, rows], separators=(",", ":")).encode(),
            compresslevel=1,
            mtime=0,
        )
    )
    print(
        study, stage, len(rows), sum(r["away"] for r in rows), summary(rows), flush=True
    )
    return rows


def initial(study):
    if study == "inference":
        return {f"t{i}": pack(BASE, i / 100) for i in (0, 15, 40, 100)}
    if study == "contrast":
        return {arm: pack(BASE) for arm in ("reference", "branch")}
    if study == "curriculum":
        return {"learner": pack(BASE)}
    rng = np.random.default_rng(1531)
    return {f"g1p{i}": pack(BASE + perturb(rng, i)) for i in range(8)}


def perturb(rng, i):
    # A range of scales, identical prior for all seven action families.
    noise = rng.standard_normal(BASE.shape)
    return noise * (0, 0.07, 0.13, 0.2, 0.3, 0.45, 0.65, 0.9)[i]


def start(folder, study):
    return batch(
        folder / study,
        study,
        int(study != "inference"),
        initial(study),
        {"inference": 18, "contrast": 12, "curriculum": 24, "diversity": 3}[study],
        1 if study == "curriculum" else 0,
    )


def lessons(rows, contrast):
    examples = []
    if contrast:
        groups = {}
        for r in rows:
            key = tuple(r[k] for k in ("cell", "venue", "seed", "side", "rival"))
            groups.setdefault(key, {})[r["arm"]] = r
        if 2 * len(groups) != len(rows):
            raise ValueError("Incomplete pairs")
        informative = reached = 0
        for pair in groups.values():
            a, b = (pair[k] for k in ("reference", "branch"))
            at = fork_at(a["seed"])
            x, y = (r["audit"].get("trace", []) for r in (a, b))
            if x[:at] != y[:at] or (len(x) > at) != (len(y) > at):
                raise ValueError("Mismatched replay prefix")
            if len(x) <= at:
                if a["reward"] != b["reward"]:
                    raise ValueError("Unbranched replay changed")
                continue
            if x[at][3:47] != y[at][3:47] or x[at][51:59] != y[at][51:59]:
                raise ValueError("Different fork observations")
            reached += 1
            d = a["reward"] - b["reward"]
            if d:
                informative += 1
                examples.extend(((x[at:], d), (y[at:], -d)))
        return examples, {
            "pairs": len(groups),
            "branched": reached,
            "different": informative,
        }
    # Leave-one-out control for each objective, location and opening distribution.
    for cell in CELLS:
        for venue in ("arena", "browser"):
            group = [r for r in rows if r["cell"] == cell and r["venue"] == venue]
            total = sum(r["reward"] for r in group)
            for r in group:
                advantage = r["reward"] - (total - r["reward"]) / (len(group) - 1)
                examples.append((r["audit"].get("trace", []), advantage))
    return examples, {}


def gradient(examples, w):
    # Terminal return weights the joint log probability of a complete suffix.
    # Normalize per suffix to avoid giving a long timeout thousands of votes.
    grad = np.zeros_like(w)
    for tr, adv in examples:
        if not tr or not adv:
            continue
        raw = np.array([z[:66] for z in tr])
        x = raw[:, 3:59]
        idx = np.arange(len(tr))
        y = raw[:, 0].astype(int)
        if np.any(raw[idx, 59 + y] <= -999):
            raise ValueError("Masked choice")
        g = -probs(raw[:, 59:66])
        g[idx, y] += 1
        scale = adv / len(tr)
        grad[:7] += scale * g.T @ x
        plans = raw[:, 1] >= 0
        xp = x[plans].copy()
        xp[:, 44:48] = 0
        gp = -probs(xp @ w[7:11].T)
        gp[np.arange(len(xp)), raw[plans, 1].astype(int)] += 1
        grad[7:11] += scale * gp.T @ xp
        for k in np.flatnonzero(raw[:, 2] >= 0):
            moves = np.array(tr[k][66:]).reshape(-1, 5)
            p = probs(moves[:, 0][None, :])[0]
            diff = moves[int(raw[k, 2]), 1:] - p @ moves[:, 1:]
            grad[11:] += scale * np.outer(diff, x[k])
    for lo, hi in ((0, 7), (7, 11), (11, 15)):
        block = grad[lo:hi]
        block /= max(1e-9, np.linalg.norm(block))
    return grad


def strip(rows):
    for r in rows:
        trace = r["audit"].pop("trace", None)
        if trace is not None and len(trace) != r["audit"]["steps"]:
            raise ValueError("Trace length")
    return rows


def optimize(folder, study):
    rng = np.random.default_rng(1532)
    weights = BASE.copy()
    radius = 1
    archive = {}
    arms = initial(study)
    records = []
    stages = []
    candidates = {}
    for stage in range(1, 7):
        if stage == 1:
            rows = start(folder, study)
        else:
            rows = batch(
                folder / study,
                study,
                stage,
                arms,
                {"contrast": 12, "curriculum": 24, "diversity": 3}[study],
                radius if study == "curriculum" else 0,
            )
        info = summary(rows)
        info["away"] = sum(r["away"] for r in rows if r["cell"].startswith("escape"))
        if study == "diversity":
            data = {}
            for arm, vector in arms.items():
                sample = [r for r in rows if r["arm"] == arm]
                quality = summary(sample)["fitness"]
                # Equal-width bins of every primary action type. A bin holds
                # the strongest policy so far, with no preferred behavior.
                counts = np.array(
                    [list(r["audit"]["counts"].values()) for r in sample]
                ).sum(axis=0)
                key = tuple(np.floor(8 * counts / max(1, counts.sum())).astype(int))
                actor = np.array(vector[290:-1]).reshape(15, W)
                if key not in archive or quality > archive[key][0]:
                    archive[key] = (quality, arm, actor)
                data[arm] = {
                    "fitness": quality,
                    "counts": counts.tolist(),
                    "bin": list(map(int, key)),
                }
            elite = sorted(archive.values(), key=lambda a: -a[0])
            info.update(population=data, archive=[e[1] for e in elite])
            # Consolidate the top distinct policies into one vector in the
            # common Sequence coordinate system.
            weights = np.mean([e[2] for e in elite[:3]], axis=0)
            arms = {f"g{stage + 1}p0": pack(weights)}
            for i in range(1, 8):
                parent = elite[int(rng.integers(len(elite)))][2]
                child = parent + 0.25 * (elite[0][2] - parent) + perturb(rng, i) * 0.5
                arms[f"g{stage + 1}p{i}"] = pack(child)
        else:
            examples, details = lessons(rows, study == "contrast")
            info.update(details)
            change = gradient(examples, weights)
            weights = (weights + 0.40 * change).round(7)
            info["updateNorm"] = float(np.linalg.norm(0.40 * change))
            arms = {k: pack(weights) for k in arms}
            if study == "curriculum":
                info["radius"] = radius
                if info["away"] >= len(rows) * 0.05:
                    radius = min(233, 2 * radius + 1)
        if stage % 2 == 0:
            candidates["step" + str(stage)] = pack(weights)
        stages.append(info)
        records.extend(strip(rows))
        print(study, stage, "updated", str(info)[:480], flush=True)
    return candidates, records, stages


def select(study, candidates, rows):
    metrics = {}
    openings = None
    for name in candidates:
        group = [r for r in rows if r["arm"] == name]
        keys = {
            (r["venue"], r["cell"], r["seed"], r["side"], r["rival"]) for r in group
        }
        if (
            len(keys) != len(group)
            or len(group) != 336
            or (openings is not None and keys != openings)
        ):
            raise ValueError("Unpaired validation")
        openings = keys
        metrics[name] = summary(group)
        metrics[name]["away"] = sum(
            r["away"] for r in group if r["cell"].startswith("escape")
        )
    fitness = {k: v["fitness"] for k, v in metrics.items()}
    # Greedy Sequence is an independent control in the Referee benchmark.
    choices = [k for k in candidates if study != "inference" or k != "t0"]
    winner = max(choices, key=fitness.get)
    return {"winner": winner, "validation": fitness, "metrics": metrics}


def study_run(folder, study):
    if study == "inference":
        candidates, records, stages = initial(study), [], []
        rows = start(folder, study)
    else:
        candidates, records, stages = optimize(folder, study)
        rows = batch(folder / study, study, 0, candidates, 18)
    result = select(study, candidates, rows)
    result["stages"] = stages
    records.extend(strip(rows))
    print(study, result["winner"], result["validation"], flush=True)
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
    p.add_argument("--jobs", type=int, default=4, choices=range(1, 5))
    p.add_argument("--output", type=Path, default=OUT)
    args = p.parse_args()
    with ProcessPoolExecutor(args.jobs) as pool:
        tasks = [pool.submit(study_run, args.folder.resolve(), s) for s in STUDIES]
        save([t.result() for t in tasks], args.output)
