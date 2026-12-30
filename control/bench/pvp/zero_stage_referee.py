"""Paired trials of five fixed imitation checkpoints at two stages against Timed v12."""

import argparse
import gzip
import json
from itertools import product
from pathlib import Path

import zero_referee as ref
from zero_referee import bt, common, ice, ix

BASE = ref.BASE.parent / "zero-followup"
N = 5
# Pilot checkpoint selection already used 3,600,000,000–3,600,000,063.
HOLDOUTS = {"after": 3_700_000_000, "scaled": 3_800_000_000, "long": 3_600_010_000}


def blocks(candidate="after"):
    start = HOLDOUTS[candidate]
    return [bt.blocks(start + 500 * b, 32) for b in range(2)]


def read(path):
    data = path.read_bytes()
    return json.loads(gzip.decompress(data) if path.suffix == ".gz" else data)


def freeze(base, stages):
    if ref.digest(ref.V12.read_bytes()) != ref.V12_HASH:
        raise ValueError("Timed v12 changed")
    archive = read(ref.BASE / "training.json.gz")
    actors = [r for r in archive if r["summary"]["method"] == "imitation"]
    if [r["summary"]["init"] for r in actors] != list(range(45000, 45000 + N)):
        raise ValueError("Pilot replicas changed")
    held = {
        s
        for candidate in HOLDOUTS
        for group in blocks(candidate)
        for _, first, n in group
        for s in range(first, first + n)
    }
    prior = {r["seed"] for run in archive for r in run["rows"]}
    prior.update(r["seed"] for r in read(ref.BASE / "validation.json.gz"))
    prior.update(s for _, _, s, _, _ in ref.fixtures())
    pilot = read(ref.BASE / "throughput.json")
    for trial in [pilot["single"], *pilot["parallel"]]:
        prior.update(range(trial["first"], trial["first"] + trial["count"] // 2))
    scale_starts = (3_900_000_000 + i * 1_000_000 for i in range(N))
    if (
        held.intersection(prior)
        or len(held) != 256 * len(HOLDOUTS)
        or any(first <= s < first + 500_000 for first in scale_starts for s in held)
    ):
        raise ValueError("Seed reuse")
    models = {}
    for stage in stages:
        weights = [r["checkpoint"] for r in actors] if stage == "after" else read(base / (stage + ".json.gz"))
        if len(weights) != N:
            raise ValueError("Need all five frozen replicas")
        models.update({f"{stage}{i}": w for i, w in enumerate(weights)})
    hashes = {
        k: ref.digest(json.dumps(v, sort_keys=True, separators=(",", ":")).encode())
        for k, v in models.items()
    }
    if len(set(hashes.values())) != len(hashes):
        raise ValueError("Duplicate weights in the paired evaluation")
    # The primary run precedes the continuation manifest. When present, bind
    # every replica to its original initialization and the training receipt.
    if (base / "training.json").exists():
        replicas = read(base / "training.json")["replicas"]
        if len(replicas) != N or any(
            rec["init"] != 45000 + i or rec[stage] != hashes[f"{stage}{i}"]
            for i, rec in enumerate(replicas)
            for stage in stages
        ):
            raise ValueError("Checkpoint order or weight mismatch")
    if "scaled" in stages:
        chunks = read(base / "extensions.json.gz")
        if any(r["seed"] in held for run in chunks for batch in run for r in batch["rows"]):
            raise ValueError("Holdout overlaps the continuation")
    return models, {"timed": ref.V12_HASH, **hashes}


def schedule(cell, first, count, models):
    # Take a single pair of reference fixtures. Each side of each start uses
    # the same v12 gear, network and spellbook. Only the measured actor changes.
    template, nets = ref.schedule(cell, first, 1, dict.fromkeys(ref.CHALLENGERS))
    seats = [g for g in template if g["candidate"] == "mirror"]
    nets = {k: nets[k] for k in ("mirror", "released")}
    nets.update({"zero-" + name: net for name, net in models.items()})
    games = []
    for seed, arm, seat in product(range(first, first + count), ("mirror", *models), seats):
        game = dict(seat, seed=seed, candidate=arm)
        if arm != "mirror":
            game["zero"] = {"actor": cell + "-zero-" + arm}
        games.append(game)
    return games, nets


def fixtures(design, names):
    for b, group in enumerate(design):
        for cell, first, count in group:
            for seed, arm, side in product(range(first, first + count), ("mirror", *names), (0, 1)):
                yield b, cell, seed, arm, side


def check(rows, design, names):
    mirrors = {}
    for r, key in zip(rows, fixtures(design, names), strict=True):
        _, cell, _, arm, _ = key
        if (
            tuple(r[k] for k in ("block", "cell", "seed", "arm", "side")) != key
            or r["rival"] != "timed"
            or r["steps"] != (0 if arm == "mirror" else r["ticks"])
            or not 0 < r["ticks"] <= 3000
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
            or not 0 <= r["oppHolds"] <= r["oppAccurate"] <= r["oppCasts"]
            or not 0 <= r["meals"] <= 2
            or not 0 <= r["enemyMeals"] <= 2
            or r["stock"] != r["endHP"] - r["rivalHP"] + 20 * (r["enemyMeals"] - r["meals"])
        ):
            raise ValueError(("Invalid Referee record", key))
        if arm == "mirror":
            # When both seats use Timed, switching the measured side must
            # reproduce the identical fight from the other perspective.
            if not r["side"]:
                mirrors[r["seed"]] = r
            else:
                other = mirrors.pop(r["seed"])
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
                    raise ValueError(("Asymmetric Timed mirror", key))
    if mirrors:
        raise ValueError("Incomplete Timed mirror")


def paired(group, baseline, normalized=False):
    # The original Referee matches a pair by (seed, side). Extend side to
    # (replica, side) for matching only. Keep the seed as the sampling unit.
    def tag(rows):
        for r in rows:
            utility = r["utility"]
            if normalized and r["cell"].startswith("escape"):
                utility /= 1.8
            yield dict(r, side=(r["arm"][-1], r["side"]), utility=utility)

    a, b = list(tag(group)), list(tag(baseline))
    if {(r["seed"], r["side"]) for r in a} != {(r["seed"], r["side"]) for r in b}:
        raise ValueError("Mismatched replicas")
    return dict(
        startsPerStage=len(a),
        seeds=len({r["seed"] for r in a}),
        baselineWins=sum(r["win"] for r in b),
        candidateWins=sum(r["win"] for r in a),
        baselineScore=round(sum(r["utility"] for r in b) / (5 * len(b)), 6),
        candidateScore=round(sum(r["utility"] for r in a) / (5 * len(a)), 6),
        **ref.compare(a, b),
    )


def score(rows):
    stats = ice.score(rows)
    ticks = sum(r["ticks"] for r in rows)
    late = sum(max(0, r["ticks"] - 30) for r in rows)
    dealt = sum(r["lateDealt"] for r in rows)
    total = sum(r["damage"] for r in rows)
    attacks = stats["magicAttempts"] + stats["melee"]
    stats.update(
        cooldownPct=common.rate(sum(r["covered"] for r in rows), ticks, 100),
        damagePerAttack=common.rate(total, attacks),
        attacksPerMinute=common.rate(attacks, 0.4 * ticks, 60),
        openingDps=common.rate(total - dealt, 0.4 * (ticks - late)),
        lateDps=common.rate(dealt, 0.4 * late),
        lateIncomingDps=common.rate(sum(r["lateTaken"] for r in rows), 0.4 * late),
        mutual=sum(r["mutual"] for r in rows),
        ownExit=sum(r["ownExit"] for r in rows),
        endHP=common.rate(sum(r["endHP"] for r in rows), len(rows)),
        endPrayer=common.rate(sum(r["endPrayer"] for r in rows), len(rows)),
    )
    return stats


def tables(rows, stages):
    scores, deltas = [], []
    baseline, candidate = stages
    for block, cell in product(("both", 0, 1), ("escape", "deathmatch", "normalized", *ix.CELLS)):
        # The established bootstrap resamples whole game seeds independently
        # within each stratum. Keep both levels and both seed blocks distinct.
        pool = [
            dict(r, cell=f"{r['cell']}-{r['block']}")
            for r in rows
            if (cell == "normalized" or r["cell"].startswith(cell))
            and (block == "both" or block == r["block"])
        ]
        if cell != "normalized":
            scores.append(
                dict(
                    block=block,
                    cell=cell,
                    stage="mirror",
                    replica="-",
                    **score([r for r in pool if r["arm"] == "mirror"]),
                )
            )
        for i in ("all", *range(N)):
            arms = {
                stage: [
                    r
                    for r in pool
                    if r["arm"].startswith(stage) and (i == "all" or r["arm"] == f"{stage}{i}")
                ]
                for stage in stages
            }
            if cell != "normalized":
                for stage, part in arms.items():
                    scores.append(dict(block=block, cell=cell, stage=stage, replica=i, **score(part)))
            deltas.append(
                dict(
                    block=block,
                    cell=cell,
                    replica=i,
                    candidate=candidate,
                    reference=baseline,
                    **paired(arms[candidate], arms[baseline], cell == "normalized"),
                )
            )
    return scores, deltas


def report(folder=None, jobs=1, base=BASE, scale_against=None):
    dest = base / "referee"
    if scale_against == "scaled":
        stages = ("scaled", "long")
        dest = dest / "long"
    elif scale_against:
        stages = (scale_against, "scaled")
        dest = dest / "scale"
    else:
        stages = ("before", "after")
    models, hashes = freeze(base, stages)
    design = blocks(stages[1])
    if folder:
        folder.mkdir(parents=True, exist_ok=False)
        (folder / "frozen.json").write_text(json.dumps(hashes, indent=2) + "\n")
        rows = []
        for b, spec in enumerate(design):
            inputs = bt.batch(folder / str(b), "stages", spec, lambda *args: schedule(*args, models), jobs)
            part = ref.collect(*inputs, b)
            rows.extend(part)
            print(
                "Verified block",
                b,
                len(part),
                "starts",
                {s: sum(r["win"] for r in part if r["arm"].startswith(s)) for s in stages},
                flush=True,
            )
        if freeze(base, stages)[1] != hashes:
            raise ValueError("Weights changed during evaluation")
    else:
        rows = common.read(dest)
    check(rows, design, models)
    scores, deltas = tables(rows, stages)
    data = common.csv_bytes(rows)
    summary = {
        "safety": 50,
        "opponent": "timed",
        "stages": stages,
        "weights": hashes,
        "blocks": design,
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "seeds": len({r["seed"] for r in rows}),
        "timeouts": sum(r["result"] == "timeout" for r in rows),
        "startsSHA256": ref.digest(data),
        "intervals": "Pointwise 95%, 5000 resamples of seeds within block, level and mode. Each seed keeps both seats and all five fixed replicas.",
        "normalized": "Equal mode weights, Deathmatch wins and Escape score / 1.8",
    }
    write = bool(folder and not dest.exists())
    if write:
        dest.mkdir(parents=True)
        (dest / "starts.csv.gz").write_bytes(gzip.compress(data, mtime=0))
    elif gzip.decompress((dest / "starts.csv.gz").read_bytes()) != data:
        raise ValueError("Starts changed")
    for name, table in (("scores", scores), ("paired", deltas)):
        ix.write_or_check(dest / (name + ".csv"), common.csv_bytes(table), write)
    ix.write_or_check(dest / "study.json", (json.dumps(summary, indent=2) + "\n").encode(), write)
    for r in deltas:
        if r["block"] == "both" and r["replica"] == "all":
            print(r, flush=True)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--run", type=Path, help="New scratch path for fresh fights. Omit to verify the archive."
    )
    parser.add_argument("--models", type=Path, default=BASE, help="Follow-up checkpoint directory")
    parser.add_argument("--scale-against", choices=("before", "after", "scaled"))
    parser.add_argument("--jobs", type=int, default=1, choices=range(1, 9))
    args = parser.parse_args()
    report(args.run.resolve() if args.run else None, args.jobs, args.models.resolve(), args.scale_against)
