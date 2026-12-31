"""Independent pursuit qualification, with paired resampling at the seed level."""

from collections import Counter
from itertools import product
import json, sys
import numpy as np
import v164_continue as run
import v164_referee as ref
from v164_continue import OUT, b
from v161_referee import seeds, read, identity
from v161_bench import outfits

NAMES = ("v16.3", "v16.4-first", "v16.4-continued")
# Split 64 seeds per venue and level into two batches for local memory limits.
DESIGN = sum(
    [
        b.prev.prev.pursuit(3771000000 + i * 10000, 32, level)
        for i, level in enumerate((22, 30, 22, 30))
    ],
    [],
)
FOLDER = OUT / "referee"


def path(block):
    v, c, start, n = block
    return FOLDER / f"{v}-{c}-{start}.json.gz"


def check():
    original, _ = ref.check()
    model = b.parity.read(OUT / "model.json")
    history = b.parity.read(OUT / "training.json")
    winner = history[-1]["selected"]
    if (
        original["roles"]["pursuit"] != run.ORIGINAL
        or model["base"] != b.parity.digest(run.ORIGINAL)
        or winner != next(r for r in history[-1]["ranked"] if r["index"] >= 2)
        or b.parity.digest(model["hunter"]) != winner["policy"]
        or len(model["hunter"]["w"]) != 96
        or not np.isfinite(model["hunter"]["w"]).all()
    ):
        raise ValueError("Checkpoint mismatch")
    used = (
        seeds(ref.DESIGN)
        | seeds(ref.last.DESIGN)
        | seeds(ref.previous.DESIGN)
        | seeds(ref.old.DESIGN)
    )
    for folder in (b.OUT, b.prev.OUT, b.prev.prev.OUT, b.prior.OUT, b.base.OUT):
        for p in folder.glob("*.json.gz"):
            used.update(r["seed"] for r in read(p))
    for i, batch in enumerate(history, 1):
        blocks = run.schedule(i) if i <= run.ROUNDS else run.DEV
        rows = read(
            OUT / (f"round-{i}.json.gz" if i <= run.ROUNDS else "development.json.gz")
        )
        if (
            seeds(blocks) & used
            or batch["blocks"] != list(map(list, blocks))
            or seeds(blocks) != {r["seed"] for r in rows}
        ):
            raise ValueError("Training overlap")
        used |= seeds(blocks)
    test = seeds(DESIGN)
    if len(test) != 256 or test & used:
        raise ValueError("Repeated seeds")
    learn = {identity(k) for s in used if s % 4 < 2 for k in outfits(s, False)[1:]}
    kits = {identity(k) for s in test if s % 4 < 2 for k in outfits(s, True)[1:]}
    if kits & learn:
        raise ValueError("Repeated training kit")
    return [run.START[0], run.ORIGINAL, model["hunter"]], len(kits)


def validate(block, rows):
    v, c, start, n = block
    expected = set(
        product(range(start, start + n), (0, 1), b.RIVALS, range(len(NAMES)))
    )
    cases = {}
    for r in rows:
        s, side, who, i = r["seed"], r["side"], r["rival"], r["trial"]
        expected.remove((s, side, who, i))
        if (
            r["arm"] != b.CANDIDATE
            or r["panel"] != v
            or r["cell"] != "pursuit" + c[-2:]
            or r["collect"]
            or r["grad"]
            or r["samples"]
            or r["errors"]
            or r["premature"]
            or r["violations"] != r["unconfirmed"]
            or r["win"] != r["score"]
            or (r["win"] and (r["dead"] or r["away"] or r["result"] != "ko"))
            or (v == "wilderness" and r["skull"])
            or (i < 2 and any(r["decisions"]))
        ):
            raise ValueError("Invalid pursuit observation")
        case = (r["kit"], r["opening"])
        label, x, y = outfits(s, True)
        if (
            cases.setdefault((s, side), case) != case
            or r["loadout"] != label
            or (x and r["kit"] != b.parity.digest([y, x] if side else [x, y]))
        ):
            raise ValueError("Changed opening or loadout")
    if expected:
        raise ValueError("Incomplete block")


def evaluate():
    pool, _ = check()
    FOLDER.mkdir(exist_ok=True)
    for j in range(0, len(DESIGN), 2):
        blocks = DESIGN[j : j + 2]
        result = run.collect(blocks, pool, True)
        for block in blocks:
            subset = [r for r in result if r["panel"] == block[0]]
            validate(block, subset)
            b.parity.save(path(block), subset)


def compare(rows):
    trials = [[r for r in rows if r["trial"] == i] for i in range(len(NAMES))]
    for group in trials:
        group.sort(
            key=lambda r: (r["panel"], r["cell"], r["seed"], r["side"], r["rival"])
        )
    results = {}
    for name, group in zip(NAMES, trials, strict=True):
        ko = sum(map(ref.score, group))
        results[name] = dict(
            starts=len(group),
            ko=ko,
            rate=ko / len(group),
            decisions=np.sum([r["decisions"] for r in group], axis=0).tolist(),
            **{
                k: sum(r[k] for r in group)
                for k in (
                    "damage",
                    "walks",
                    "under",
                    "snare",
                    "dead",
                    "away",
                    "timeout",
                    "violations",
                    "errors",
                    "premature",
                )
            },
        )
    for name, baseline in zip(NAMES[:-1], trials[:-1], strict=True):
        strata = {}
        diffs = []
        for x, y in zip(baseline, trials[-1], strict=True):
            if any(
                x[k] != y[k]
                for k in ("panel", "cell", "seed", "side", "rival", "opening", "kit")
            ):
                raise ValueError("Unmatched pair")
            d = ref.score(y) - ref.score(x)
            diffs.append(d)
            group = strata.setdefault((x["panel"], x["cell"]), {})
            group[x["seed"]] = group.get(x["seed"], 0) + d
        rng = np.random.default_rng(3779999900)
        samples = np.zeros(20000)
        for group in strata.values():
            samples += rng.choice(
                list(group.values()), size=(len(samples), len(group))
            ).sum(axis=1)
        results[name].update(
            delta=sum(diffs) / len(diffs),
            gained=diffs.count(1),
            lost=diffs.count(-1),
            interval975=np.quantile(samples / len(diffs), [0.0125, 0.9875]).tolist(),
        )
    return results


def report():
    pool, kits = check()
    rows = []
    for block in DESIGN:
        subset = read(path(block))
        validate(block, subset)
        rows.extend(subset)
    main = compare(rows)
    passed = all(main[name]["interval975"][0] > 0 for name in NAMES[:-1])
    files = [
        OUT / "model.json",
        OUT / "training.json",
        OUT / "window.ts.in",
        b.OUT / "model.json",
        b.prev.OUT / "model.json",
        *sorted(OUT.glob("*.json.gz")),
        *(path(block) for block in DESIGN),
        *(
            b.ROOT / (name + ".py")
            for name in (
                "v164_continue",
                "v164_confirm",
                "v164_referee",
                "v164_bench",
                "v164_train",
                "v163_bench",
                "v161_bench",
            )
        ),
        *(
            b.parity.REPO / b.parity.LOCK / (name + ".ts")
            for name in ("full-combat", "pvp", "v16", "v161", "mixed-fixture")
        ),
    ]
    return dict(
        blocks=list(map(list, DESIGN)),
        seeds=len(seeds(DESIGN)),
        fights=len(rows),
        kits=kits,
        primary=main,
        passed=passed,
        timeouts_by_start={
            name: dict(
                sorted(
                    Counter(
                        f"{r['panel']}/{r['cell']}/{r['loadout']}"
                        for r in rows
                        if r["trial"] == i and r["timeout"]
                    ).items()
                )
            )
            for i, name in enumerate(NAMES)
        },
        hashes={str(p.relative_to(b.parity.REPO)): b.parity.sha(p) for p in files},
        splits={
            k: {
                value: compare([r for r in rows if r[k] == value])
                for value in sorted({r[k] for r in rows})
            }
            for k in ("panel", "rival", "loadout", "cell")
        },
    )


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no args to verify")
    if sys.argv[1:] == ["run"]:
        evaluate()
    result = report()
    dest = FOLDER / "comparison.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Report replay mismatch")
    print(result["primary"], result["passed"])
