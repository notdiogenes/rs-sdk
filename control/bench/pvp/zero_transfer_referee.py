"""Independent release-panel evaluation of Project Zero transfer experiments."""

import argparse
import gzip
import json
import math
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from itertools import product
from pathlib import Path

import numpy as np

import project_zero as z
import team_study as teams
import timed_v12 as release
import zero_budget_referee as budget
import zero_specialist_referee as previous
import zero_stage_referee as stage
from zero_prayer_referee import seeds
from zero_stage_referee import N, bt, common, ix, read, ref

BASE = z.BASE.parent / "zero-transfer"
DESIGN = [bt.blocks(3_710_000_000 + 500 * b, 16) for b in range(2)]
MODES = ("escape", "deathmatch")
RIVALS = ("timed", "frozen", "interceptor")
RIVAL_HASHES = {
    "timed": "5547c688faf522716aa13a30aa8dc1ed76f4b97f090f259a7b0c6f065aba6e5f",
    "frozen": "2fa65ef1ae0d4ae409c494b07e0bb87f420004462bfe3df38cf0c72a596a1b15",
    "interceptor": "00c658ce8e0f91a1d016307b16edd221c772a1eda9cc91b1c48ac2e8e5f4a4c2",
}
LEARNED = ("plain", "control", "subgoal", "credit")
GROUPS = {
    name: tuple(f"{name}{i}" for i in range(N)) if name in LEARNED else (name,)
    for name in ("timed", "plain", "contrast", "red", "blue", *LEARNED[1:])
}
STAGES = {
    "controls": ("timed", *GROUPS["plain"]),
    **{k: v for k, v in GROUPS.items() if k not in ("timed", "plain")},
}
ARMS = tuple(a for group in STAGES.values() for a in group)
PAIRS = (
    ("timed", "contrast"),
    ("timed", "red"),
    ("timed", "blue"),
    ("plain", "control"),
    ("control", "subgoal"),
    ("control", "credit"),
)
DRAWS = 50_000
COMPARISONS = 3 * len(PAIRS)
TAIL = 0.05 / (2 * COMPARISONS)


@dataclass(frozen=True)
class Study:
    design: list
    stages: dict
    groups: dict
    pairs: tuple
    policies: tuple
    gates: tuple
    check_split: Callable
    check_development: Callable
    freeze_stage: Callable
    verify: Callable
    quantity: str

    @property
    def arms(self):
        return tuple(a for group in self.stages.values() for a in group)

    @property
    def comparisons(self):
        return 3 * len(self.pairs)

    @property
    def tail(self):
        return 0.05 / (2 * self.comparisons)


def verify(base):
    import zero_transfer

    return zero_transfer.verify(base)


def plan():
    return Study(
        DESIGN,
        STAGES,
        GROUPS,
        PAIRS,
        ("timed", "red", "blue"),
        ("contrast",),
        check_split,
        check_development,
        freeze_stage,
        verify,
        "Escape score, Deathmatch wins and combined win percentage points for six contrasts.",
    )


def check_split(design):
    held = seeds(design)
    if (
        len(held) != 128
        or held & seeds(previous.DESIGN)
        or any(3_720_000_000 <= s < 3_750_000_000 for s in held)
    ):
        raise ValueError("Repeated transfer seed or development overlap")
    # The previous audit expects 32 per stratum. Audit the enclosing 32-seed
    # windows here, but only the first 16 enter the new design.
    enclosing = [[(cell, first, 32) for cell, first, _ in group] for group in design]
    if not held <= previous.check_split(enclosing):
        raise ValueError("Invalid transfer design")
    for branch in previous.BRANCHES:
        previous.population.check_training(held, previous.BASE / branch)
    return held


def check_development(held, base):
    # The discovery observations replay the previous Plain panel, already
    # excluded by check_split. Audit the new development ledgers independently.
    used = {p["row"]["seed"] for p in read(base / "contrast" / "probes.json.gz")}
    for i in range(4):
        used.update(r["seed"] for r in read(base / "league" / f"round-{i}.json.gz"))
    for arm, i in product(LEARNED[1:], range(N)):
        chunks = read(base / "learning" / arm / f"extensions-{i}.json.gz")
        used.update(r["seed"] for chunk in chunks for r in chunk["rows"])
    if held & used:
        raise ValueError("Transfer holdout reused in development")


def freeze_stage(name, base):
    if name not in STAGES:
        raise ValueError("Unknown transfer stage")
    if {
        k: z.digest(v) for k, v in zip(RIVALS, (z.TIMED, release.MODELS, teams.V10), strict=True)
    } != RIVAL_HASHES:
        raise ValueError("Frozen opponent policy changed")
    if name == "controls":
        plain, _ = previous.freeze_stage("plain", previous.BASE)
        models = {"timed": z.TIMED, **plain}
    elif name in LEARNED:
        nets = read(base / "learning" / (name + ".json.gz"))
        models = dict(zip(STAGES[name], nets, strict=True))
    elif name == "contrast":
        models = {name: read(base / "contrast" / "gate.json")}
    else:
        models = {name: read(base / "league" / (name + ".json"))}
    return validate(models, plan())


def validate(models, study):
    for arm, net in models.items():
        if arm in study.gates:
            if len(net.get("weights", ())) != 53 or not all(map(math.isfinite, net["weights"])):
                raise ValueError("Invalid gate weights")
        elif arm in study.policies:
            if set(net) != set(MODES) or any(not p["pressure"].get("ice") for p in net.values()):
                raise ValueError("Expected both Ancient modes")
        elif (
            set(net) != {"version", "weights"}
            or net["version"] != "zero-1"
            or len(net["weights"]) != 2085
            or not all(-100 < w < 100 for w in net["weights"])
        ):
            raise ValueError("Invalid inference actor")
    return models, {k: z.digest(v) for k, v in models.items()}


def schedule(models, plain0, cell, first, count, study=None):
    study = study or plan()
    mode = cell[:-2]
    plans = {a: (net if a in study.policies else z.TIMED)[mode] for a, net in models.items()}
    rivals = {"timed": z.TIMED[mode], "frozen": release.MODELS[mode], "interceptor": teams.V10}
    games, nets = teams.games_for(
        cell, first, count, plans, {k: {"rivalPolicy": v} for k, v in rivals.items()}
    )
    for arm, net in models.items():
        if arm in study.gates:
            nets["zero-plain0"] = plain0
        elif arm not in study.policies:
            nets["zero-" + arm] = net
    kit = dict(ix.GOONDELF, deep=True, deathmatch=mode == "deathmatch", studyLevel=int(cell[-2:]))
    for g in games:
        i, arm, rival = g["side"], g["candidate"], g["rival"]
        enc = g["encounter"]
        if (
            g["safety"] != 50
            or g["gear"] != [kit, kit]
            or kit["spare"] != 2415
            or g["mobile"][0] != g["mobile"][1]
            or nets[arm] != nets["released"]
            or enc["successor"] != plans[arm]
            or enc["rivalPolicy"] != rivals[rival]
            or not enc["recordResources"]
            or bool(rivals[rival]["pressure"].get("ice")) != (rival != "interceptor")
        ):
            raise ValueError("Release fixture changed")
        g["gear"] = [
            dict(k, spare=4675) if side == i or rival != "interceptor" else k
            for side, k in enumerate(g["gear"])
        ]
        if arm in study.gates:
            g["zero"] = {"actor": cell + "-zero-plain0", "contrast": {"weights": models[arm]["weights"]}}
        elif arm not in study.policies:
            g["zero"] = {"actor": cell + "-zero-" + arm}
    return games, nets


def standard_ledger(raw):
    # A Standard rival has no Ancient timer in the recorder. Do not impute
    # freezes from accurate rolls. -1 marks these two unavailable fields.
    side = 1 - raw["side"]
    attacks = [r for r in raw["rolls"] if r["side"] == side]
    if any(r["style"] in ("blitz", "barrage") for r in attacks):
        raise ValueError("Ancient attack by the Standard rival")
    magic = [r for r in attacks if r["style"] != "melee"]
    return {
        "oppCasts": len(magic),
        "oppAccurate": sum(r["accurate"] for r in magic),
        "oppHolds": -1,
        "oppHeld": -1,
        "oppProtected": sum(r["protected"] for r in magic),
        "oppMelee": len(attacks) - len(magic),
        "oppLanded": sum(r.get("damage", 0) > 0 for r in attacks),
        "oppSheltered": sum(r["protected"] for r in attacks if r["style"] == "melee"),
        "oppDamage": sum(v for _, v in raw["landed"][side]),
    }


def collect(path, games, block, study=None):
    study = study or plan()
    rows = ref.collect(path, games, block)
    with gzip.open(path) as src:
        for r, raw in zip(rows, map(json.loads, src), strict=True):
            if r["rival"] == "interceptor":
                r.update(standard_ledger(raw))
            swap = raw["sample"].get("contrast")
            if (swap is not None) != (r["arm"] in study.gates):
                raise ValueError("Missing or unexpected gate record")
            r["swapped"] = -1 if swap is None else swap["swapped"]
    return rows


def fixtures(arms, study=None):
    study = study or plan()
    for b, group in enumerate(study.design):
        for cell, first, n in group:
            for seed, arm, side, rival in product(range(first, first + n), arms, (0, 1), RIVALS):
                yield b, cell, seed, arm, side, rival


def key(r):
    return tuple(r[k] for k in ("block", "cell", "seed", "arm", "side", "rival"))


def check(rows, arms, study=None, timed_aliases=()):
    study = study or plan()
    previous_row = None
    mirror = {}
    timed = {}
    for r, identity in zip(rows, fixtures(arms, study), strict=True):
        _, cell, seed, arm, side, rival = identity
        standard = rival == "interceptor"
        if (
            key(r) != identity
            or not 0 < r["ticks"] <= 3000
            or r["steps"] != (0 if arm in study.policies else r["ticks"])
            or not -1 <= r["swapped"] < r["ticks"]
            or (arm not in study.gates and r["swapped"] != -1)
            or r["result"] not in ("ko", "exit", "draw", "timeout")
            or any(r[k] not in (0, 1) for k in ("win", "dead", "mutual"))
            or r["win"] + r["dead"] != int(r["result"] == "ko")
            or r["mutual"] > r["dead"]
            or r["utility"] != 5 * r["win"] + 4 * int(cell.startswith("escape") and not r["dead"])
            or not 0 <= r["covered"] <= r["ticks"]
            or r["taken"] != r["oppDamage"]
            or not 0 <= r["lateDealt"] <= r["damage"]
            or not 0 <= r["lateTaken"] <= r["taken"]
            or not 0 <= r["holds"] <= r["accurate"] <= r["casts"]
            or not 0 <= r["oppAccurate"] <= r["oppCasts"]
            or (standard and (r["oppHolds"], r["oppHeld"]) != (-1, -1))
            or (not standard and not 0 <= r["oppHolds"] <= r["oppAccurate"])
            or not 0 <= r["meals"] <= 2
            or not 0 <= r["enemyMeals"] <= 2
            or r["stock"] != r["endHP"] - r["rivalHP"] + 20 * (r["enemyMeals"] - r["meals"])
        ):
            raise ValueError(("Invalid transfer start", identity))
        if cell.startswith("escape") and rival == "frozen" and dict(r, rival="timed") != previous_row:
            raise ValueError("Escape v11 and v12 should be identical")
        if arm == "timed":
            timed[seed, side, rival] = r
        if (arm, cell[:-2]) in timed_aliases and dict(r, arm="timed") != timed[seed, side, rival]:
            raise ValueError("An identical controller diverged from Timed")
        if (
            arm in study.gates
            and "timed" in arms
            and r["swapped"] == -1
            and dict(r, arm="timed", steps=0) != timed[seed, side, rival]
        ):
            raise ValueError("An unchanged packet sequence diverged from Timed")
        previous_row = r
        if arm == "timed" and rival == "timed":
            if side == 0:
                mirror[seed] = r
            else:
                other = mirror.pop(seed)
                if any(
                    r[k] != other[v]
                    for k, v in (
                        ("ticks", "ticks"),
                        ("result", "result"),
                        ("endHP", "rivalHP"),
                        ("damage", "taken"),
                        ("meals", "enemyMeals"),
                    )
                ):
                    raise ValueError("Asymmetric Timed mirror")
    if mirror:
        raise ValueError("Incomplete mirror")


def simulate(folder, jobs, base, name, study=None):
    study = study or plan()
    study.check_split(study.design)
    models, hashes = study.freeze_stage(name, base)
    plain0 = freeze_stage("controls", BASE)[0]["plain0"] if any(a in study.gates for a in models) else None
    path = folder / name
    path.mkdir(parents=True, exist_ok=True)
    budget.seal(path / "frozen.json", (json.dumps(hashes, indent=2) + "\n").encode())
    receipt, archive = path / "starts.sha256", path / "starts.csv.gz"
    if not (archive.exists() and receipt.exists()):
        rows = []
        for b, spec in enumerate(study.design):
            args = bt.batch(
                path / str(b), name, spec, lambda *a: schedule(models, plain0, *a, study=study), jobs
            )
            rows.extend(collect(*args, b, study))
            print(name, "completed block", b, flush=True)
        if study.freeze_stage(name, base)[1] != hashes:
            raise ValueError("Actor changed during evaluation")
        check(rows, study.stages[name], study)
        data = common.csv_bytes(rows)
        budget.seal(archive, gzip.compress(data, mtime=0))
        budget.seal(receipt, ref.digest(data).encode())
    rows = common.read(path)
    check(rows, study.stages[name], study)
    budget.seal(receipt, ref.digest(common.csv_bytes(rows)).encode())
    print(name, len(rows), "starts", sum(r["ticks"] for r in rows), "ticks", flush=True)


def family(rows, study=None):
    """Draw each seed once for both seats, all three releases and all paired learners."""
    study = study or plan()
    groups = tuple(study.groups)
    idx = {arm: j for j, arms in enumerate(study.groups.values()) for arm in arms}
    clusters = defaultdict(dict)
    seen = set()
    for r in rows:
        k = key(r)
        if k in seen:
            raise ValueError("Repeated seed-cluster member")
        seen.add(k)
        group = clusters[r["cell"], r["block"]]
        item = group.setdefault(r["seed"], np.zeros((len(groups), 2), dtype=np.int64))
        item[idx[r["arm"]]] += (r["utility"], r["win"])
    if seen != set(fixtures(study.arms, study)):
        raise ValueError("Incomplete paired release panel")

    def contrasts(cell, metric, totals, n, scale):
        for a, b in study.pairs:
            if len(study.groups[a]) != len(study.groups[b]):
                raise ValueError("Unmatched replicas")
            starts = n * len(RIVALS) * 2 * len(study.groups[a])
            delta = (totals[:, groups.index(b)] - totals[:, groups.index(a)]) * scale / starts
            lo, hi = np.quantile(delta[1:], [study.tail, 1 - study.tail])
            yield {
                "cell": cell,
                "metric": metric,
                "candidate": b,
                "reference": a,
                "seeds": n,
                "startsPerStage": starts,
                "change": round(float(delta[0]), 7),
                "low": round(float(lo), 7),
                "high": round(float(hi), 7),
            }

    rng = np.random.default_rng(235)
    wins = np.zeros((DRAWS + 1, len(groups)), dtype=np.int64)
    for mode in MODES:
        draws = np.zeros((DRAWS + 1, len(groups), 2), dtype=np.int64)
        count = 0
        for (cell, _), group in sorted(clusters.items()):
            if not cell.startswith(mode):
                continue
            values = np.stack([group[s] for s in sorted(group)])
            draws[0] += values.sum(axis=0)
            for start in range(1, DRAWS + 1, 1000):
                chunk = draws[start : start + 1000]
                indices = rng.integers(len(group), size=(len(chunk), len(group)))
                chunk += values[indices].sum(axis=1)
            count += len(group)
        yield from contrasts(mode, "score", draws[:, :, 0], count, 0.2)
        wins += draws[:, :, 1]
    yield from contrasts("normalized", "winPP", wins, len(seeds(study.design)), 100)


def paired(group, baseline, normalized):
    # Rival label and initialization are matching keys, never sampling units.
    def tag(r):
        member = r["arm"][-1] if r["arm"][-1].isdigit() else "-"
        score = r["utility"]
        if normalized and r["cell"].startswith("escape"):
            score /= 1.8
        return dict(r, side=(r["rival"], member, r["side"]), utility=score)

    a, b = [tag(r) for r in group], [tag(r) for r in baseline]
    return {
        "startsPerStage": len(a),
        "seeds": len({r["seed"] for r in a}),
        "baselineWins": sum(r["win"] for r in b),
        "candidateWins": sum(r["win"] for r in a),
        "baselineScore": round(sum(r["utility"] for r in b) / (5 * len(b)), 6),
        "candidateScore": round(sum(r["utility"] for r in a) / (5 * len(a)), 6),
        **ref.compare(a, b),
    }


def panels(rows):
    # Equal release weights in the primary panel. Escape's v11 and v12 policies
    # coincide, so show the two distinct policies once each as a sensitivity.
    cells = ("escape", "deathmatch", "normalized", *ix.CELLS)
    for block in ("both", 0, 1):
        pool = [
            dict(r, cell=f"{r['cell']}-{r['block']}") for r in rows if block == "both" or block == r["block"]
        ]
        for rival in ("all", *RIVALS, "distinct") if block == "both" else ("all",):
            section = (
                pool
                if rival == "all"
                else [
                    r
                    for r in pool
                    if (r["rival"] != "frozen" if rival == "distinct" else r["rival"] == rival)
                ]
            )
            for cell in ("escape",) if rival == "distinct" else cells:
                by_actor = defaultdict(list)
                for r in section:
                    if cell == "normalized" or r["cell"].startswith(cell):
                        by_actor[r["arm"]].append(r)
                yield {"block": block, "cell": cell, "rival": rival}, by_actor


def tables(rows, study=None):
    study = study or plan()
    scores, changes = [], []
    for label, actors in panels(rows):
        normalized = label["cell"] == "normalized"
        groups = {}
        for name, arms in study.groups.items():
            groups[name, "all"] = [r for arm in arms for r in actors[arm]]
            if len(arms) > 1:
                for i, arm in enumerate(arms):
                    groups[name, i] = actors[arm]
        if not normalized:
            for (name, i), part in groups.items():
                scores.append(
                    dict(
                        **label,
                        stage=name,
                        replica=i,
                        swaps=sum(r["swapped"] >= 0 for r in part),
                        **stage.score(part),
                    )
                )
        for a, b in study.pairs:
            for i in ("all", *range(N)) if len(study.groups[a]) > 1 else ("all",):
                stats = paired(groups[b, i], groups[a, i], normalized)
                changes.append(dict(**label, candidate=b, reference=a, replica=i, **stats))
    estimates = {
        (r["cell"], r["candidate"], r["reference"]): r
        for r in changes
        if r["block"] == "both" and r["rival"] == "all" and r["replica"] == "all"
    }
    adjusted = list(family(rows, study))
    for r in adjusted:
        other = estimates[r["cell"], r["candidate"], r["reference"]]
        metric = "scoreChange" if r["metric"] == "score" else "winPP"
        if abs(r["change"] - other[metric]) > 0.000051:
            raise ValueError("Adjusted and pointwise estimates disagree")
    return {"scores": scores, "paired": changes, "family": adjusted}


def report(base=BASE, folder=None, study=None):
    study = study or plan()

    study.check_development(study.check_split(study.design), base)
    hashes = {}
    index = {}
    aliases = set()
    for name, arms in study.stages.items():
        models, frozen = study.freeze_stage(name, base)
        aliases.update(
            (arm, mode)
            for arm in arms
            if arm in study.policies and arm != "timed"
            for mode in MODES
            if models[arm][mode] == z.TIMED[mode]
        )
        hashes.update(frozen)
        if folder:
            path = folder / name
            if read(path / "frozen.json") != frozen:
                raise ValueError("Actor changed after play")
            part = common.read(path)
            check(part, arms, study)
            ix.write_or_check(path / "starts.sha256", ref.digest(common.csv_bytes(part)).encode(), False)
            for r in part:
                index[key(r)] = r
    if hashes != study.verify(base)["actors"]:
        raise ValueError("Training manifest disagrees with evaluated actors")
    dest = base / "referee"
    rows = [index[k] for k in fixtures(study.arms, study)] if folder else common.read(dest)
    check(rows, study.arms, study, aliases)
    results = tables(rows, study)
    data = common.csv_bytes(rows)
    lower = {(r["reference"], r["candidate"], r["cell"]): r["low"] for r in results["family"]}
    multiple = len({b for _, b in study.pairs}) != len(study.pairs)
    passed = [
        {"candidate": b, "reference": a} if multiple else b
        for a, b in study.pairs
        if all(lower[a, b, m] > 0 for m in MODES)
    ]
    summary = {
        "safety": 50,
        "opponents": RIVAL_HASHES,
        "actors": hashes,
        "groups": study.groups,
        "blocks": study.design,
        "seeds": len(seeds(study.design)),
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "timeouts": sum(r["result"] == "timeout" for r in rows),
        "startsSHA256": ref.digest(data),
        "equipment": "Ancient staff 4675 except Interceptor v10, Standard spellbook with staff 2415.",
        "missing": "Interceptor oppHolds and oppHeld are unavailable (-1). swapped is -1 without an exchange.",
        "panel": "Equal release weights. Escape v11 and v12 are identical. Distinct is a descriptive Escape sensitivity using Timed and Interceptor equally.",
        "intervals": "Pointwise 95%, 5000 seed draws within block, level and mode. Keep all rivals, both seats and all fixed replicas of each seed together.",
        "normalized": "Equal mode weights. Escape score divided by 1.8. Combined winPP uses raw wins in both modes.",
        "family": {
            "quantity": study.quantity,
            "method": "95% familywise Bonferroni percentile intervals, paired seeds resampled within block, level and mode.",
            "draws": DRAWS,
            "comparisons": study.comparisons,
            "quantiles": [study.tail, 1 - study.tail],
            "bothModeLowerBoundsPositive": passed,
        },
    }
    write = bool(folder and not dest.exists())
    if write:
        dest.mkdir(parents=True)
        (dest / "starts.csv.gz").write_bytes(gzip.compress(data, mtime=0))
    elif gzip.decompress((dest / "starts.csv.gz").read_bytes()) != data:
        raise ValueError("Archived records changed")
    for name, table in results.items():
        ix.write_or_check(dest / (name + ".csv"), common.csv_bytes(table), write)
    ix.write_or_check(dest / "study.json", (json.dumps(summary, indent=2) + "\n").encode(), write)
    for row in results["family"]:
        print(row, flush=True)
    return summary


def main(study=None, base=BASE, description=__doc__):
    study = study or plan()
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--models", type=Path, default=base)
    parser.add_argument(
        "--run", type=Path, help="Scratch folder for staged or complete simulation. Omit to verify."
    )
    parser.add_argument("--stage", choices=study.stages, help="Play one group and defer joint scoring.")
    parser.add_argument("--jobs", type=int, choices=range(1, 6), default=1)
    args = parser.parse_args()
    if args.stage and not args.run:
        parser.error("--stage requires --run")
    base = args.models.resolve()
    folder = args.run.resolve() if args.run else None
    if folder:
        for name in (args.stage,) if args.stage else study.stages:
            simulate(folder, args.jobs, base, name, study)
    if not args.stage:
        report(base, folder, study)


if __name__ == "__main__":
    main()
