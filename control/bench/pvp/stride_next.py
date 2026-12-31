"""Local continuation of the frozen distilled policy on matched outcome returns."""

import gzip
import hashlib
import json
from collections import Counter, defaultdict

import numpy as np

import distill as d

OUT = d.ROOT / "stride-next"
P = d.q.read(d.OUT / "model.json")
SAVE = d.OUT


def save(name, rows):
    OUT.mkdir(exist_ok=True)
    path = OUT / (name + ".json.gz")
    with gzip.GzipFile(filename=str(path), mode="wb", compresslevel=4, mtime=0) as z:
        z.write(b"[")
        for i, row in enumerate(rows):
            if i:
                z.write(b",")
            z.write(json.dumps(row, separators=(",", ":")).encode())
        z.write(b"]")


def read(tag):
    with gzip.open(OUT / (tag + ".json.gz")) as f:
        return json.load(f)


def failures():
    return d.q.read(d.ROOT / "distill-referee/browser/timeouts.json")


def replay(pool, trace=False, jobs=3, targets=None):
    groups = defaultdict(set)
    for r in targets or failures():
        groups[r["seed"]].add(r["safety"])
    while groups:
        subset = {("escape22", k): max(v) for k, v in groups.items()}
        groups = {k: v - {max(v)} for k, v in groups.items() if len(v) > 1}
        yield from d.play(
            pool,
            [(c, s, 1) for c, s in subset],
            ("browser",),
            trace=trace,
            jobs=jobs,
            safety=subset,
        )


def collect():
    save("failures", replay({"base": P}, True, 2))
    save(
        "paired",
        d.play(
            {"base": P, "parent": d.TEACHERS["parent"]},
            [("escape30", 4145000000, 32)],
            ("arena", "short", "immediate"),
            True,
            safety=50,
        ),
    )


def leaf(w, state):
    n = 0
    for _ in range(21):
        i = 230 + n * 6
        if w[i] == -1:
            return n
        n = n + 1 if state[int(w[i])] <= w[i + 1] else int(w[i + 2])
    raise ValueError("Invalid tree")


def edit(model, changes):
    w = model["weights"].copy()
    for node, (action, h) in changes.items():
        i = 230 + 6 * node
        assert w[i] == -1
        if action is not None:
            w[i + 3 : i + 6] = np.eye(3)[action].tolist()
        if h is not None:
            w[i + 1] = -h / 12
            w[i + 2] = 0
    return dict(model, weights=w)


def imitate():
    rows = read("paired")
    pairs = {
        (r["seed"], r["side"], r["rival"]): r for r in rows if r["arm"] == "parent"
    }
    margins = Counter()
    for r in rows:
        if r["arm"] != "base":
            continue
        teacher = pairs[r["seed"], r["side"], r["rival"]]
        for a, b in zip(r["trace"], teacher["trace"]):
            if a[-1] != b[-1]:
                margins[leaf(P["weights"], a), b[-1]] += (
                    teacher["utility"] - r["utility"]
                )
                break
    return {n: (k, None) for (n, k), score in margins.items() if score > 0}


def arena():
    save(
        "arena",
        d.play(
            {"base": P, "fit": edit(P, imitate())},
            d.blocks(4145100000, 24),
            ("arena", "immediate", "short"),
            jobs=2,
            safety=50,
        ),
    )


def frequent():
    counts = Counter(
        leaf(P["weights"], t)
        for r in read("failures")
        if r["timeout"]
        for t in r["trace"][-15:]
    )
    return [i for i, _ in counts.most_common()]


def perturb():
    nodes = frequent()
    pool = {}
    for width in (3, 8, len(nodes)):
        for action in range(3):
            for h in (None, 22):
                pool[f"w{width}_{action}_{h}"] = edit(
                    P, {n: (action, h) for n in nodes[:width]}
                )
    return pool


def prescreen():
    targets = list({r["seed"]: r for r in failures()}.values())
    save("screen", replay(perturb(), jobs=3, targets=targets))


def protected():
    held = set()
    for r in read("paired"):
        if r["arm"] == "base" and r["utility"] == 1 and r["panel"] != "arena":
            held.update(leaf(P["weights"], t) for t in r["trace"])
    return {k: v for k, v in imitate().items() if k not in held}


def check():
    save(
        "protected",
        d.play(
            {"fit": edit(P, protected())},
            d.blocks(4145200000, 32),
            ("arena", "short", "immediate"),
            jobs=2,
            safety=50,
        ),
    )


def risk_pool():
    scores = d.metrics(read("screen"))
    pool = perturb()
    groups = {}
    for k, g in d.grouped(read("screen")):
        if scores[k]["timeouts"]:
            continue
        groups.setdefault(tuple(r["digest"] for r in g), k)
    return {"base": P, **{k: pool[k] for k in groups.values()}}


def risk():
    pool = risk_pool()
    print(list(pool), flush=True)
    save("risk", d.play(pool, [("escape22", 4145302000, 36)], ("browser",), jobs=3))


def combined():
    scores = d.metrics(read("risk"))
    k = max(scores, key=lambda k: (-scores[k]["timeouts"], scores[k]["browser"]))
    return edit(risk_pool()[k], protected())


def stress():
    pool = {"joint": combined()}
    save("stress", d.play(pool, [("escape22", 4145402000, 320)], ("browser",), jobs=4))
    save("retention", d.play(pool, d.blocks(4145500000, 32), jobs=4, safety=50))


def history():
    targets = failures() + [
        dict(seed=s, safety=v) for c, s, v in d.regressions() if c == "escape22"
    ]
    save(
        "historical", replay({"joint": combined()}, targets=targets, jobs=2, trace=True)
    )


def broad():
    model = {"joint": combined()}
    save("broad", d.play(model, [("escape22", 4145602000, 768)], ("browser",), jobs=4))
    save("safety", d.safety_sweep(model, 4145700000, 32))


def horizons():
    base = combined()
    nodes = frequent()
    pool = {"base": P, "joint": base}
    for width in (3, len(nodes)):
        for a, b in ((14, 12), (18, 16), (22, 20), (24, 22), (10, 12), (16, 20)):
            w = base["weights"].copy()
            for n in nodes[:width]:
                i = 230 + 6 * n
                w[i + 1] = -(a + b) / 24
                w[i + 2] = (a - b) / 24
            pool[f"n{width}_{a}_{b}"] = dict(base, weights=w)
    return pool


def horizon_replay():
    pool = horizons()
    save(
        "timing",
        replay(pool, targets=list({r["seed"]: r for r in failures()}.values()), jobs=3),
    )


def compare_horizons():
    pool = horizons()
    save(
        "extra",
        replay(pool, targets=[r for r in read("safety") if r["timeout"]], jobs=3),
    )
    save(
        "baseline",
        d.play({"base": P}, [("escape22", 4145402000, 320)], ("browser",), jobs=3),
    )


def clean():
    stats = d.metrics(read("extra") + read("timing"))
    return {k: m for k, m in horizons().items() if not stats[k]["timeouts"]}


def final_dev():
    pool = clean()
    save(
        "expanded", d.play(pool, [("escape22", 4145802000, 320)], ("browser",), jobs=4)
    )
    save("calibration", d.safety_sweep(pool, 4145900000, 32))


def joint_pool():
    model = combined()
    pool = {"joint": model}
    for i in (3, len(frequent())):
        for a, b in ((8, 10), (10, 8), (10, 10), (10, 11), (11, 10), (9, 11), (11, 9)):
            w = model["weights"].copy()
            for n in frequent()[:i]:
                w[231 + 6 * n : 233 + 6 * n] = [-(a + b) / 24, (a - b) / 24]
            pool[f"s{i}_{a}_{b}"] = dict(model, weights=w)
    return pool


def difficult():
    return [
        r
        for tag in ("safety", "expanded", "calibration")
        for r in read(tag)
        if r["timeout"] and r["seed"] % 10000 >= 2000
    ]


def extremes():
    save("extremes", replay(joint_pool(), targets=difficult(), jobs=4))


def diagnose():
    save(
        "trace", replay({"joint": combined()}, trace=True, targets=difficult(), jobs=4)
    )


def retry_pool():
    prior = joint_pool()
    base = combined()
    counts = Counter(
        leaf(base["weights"], s)
        for r in read("trace")
        if r["timeout"]
        for s in r["trace"][-10:]
    )
    bank = {}
    for k in ("s15_10_8", "s15_11_9"):
        for width in (2, 5, len(counts)):
            for a in range(3):
                bank[f"{k}r{width}_{a}"] = edit(
                    prior[k], {n: (a, None) for n, _ in counts.most_common(width)}
                )
    return bank


def retry():
    save("retry", replay(retry_pool(), jobs=4, targets=difficult()))


def finalists():
    bank = retry_pool()
    stats = d.metrics(read("retry"))
    chosen = {}
    for k in bank:
        s = stats[k]
        rank = (-s["timeouts"], s["browser"], -int(k.split("r")[1].split("_")[0]))
        group = k.split("r")[0]
        chosen[group] = max(chosen.get(group, (rank, k)), (rank, k))
    return {k: bank[k] for rank, k in chosen.values()}


def final_check():
    pool = finalists()
    print(list(pool))
    save("recheck", replay(pool, jobs=3))
    save("qualifier", d.play(pool, d.blocks(4146000000, 24), jobs=4, safety=50))
    save("sweep", d.safety_sweep(pool, 4146100000, 32))


def compare_final():
    save(
        "selection",
        d.play(finalists(), [("escape22", 4146202000, 320)], ("browser",), jobs=4),
    )


def blend():
    low, high = finalists().values()
    # Fit one line through the low endpoint of the first finalist and the high endpoint of the second.
    w = low["weights"].copy()
    for i in range(230, len(w), 6):
        if w[i] == -1:
            a = w[i + 1] - w[i + 2]
            b = high["weights"][i + 1] + high["weights"][i + 2]
            w[i + 1] = (a + b) / 2
            w[i + 2] = (b - a) / 2
    return dict(low, weights=w)


def late_cases():
    return [r for r in read("selection") if r["timeout"]]


def finish():
    save("late", replay(finalists(), targets=late_cases(), trace=True, jobs=1))
    m = {"blend": blend()}
    save(
        "regression", replay(m, targets=failures() + difficult() + late_cases(), jobs=3)
    )
    save("final", d.play(m, d.blocks(4146300000, 32), jobs=4, safety=50))
    save("preferences", d.safety_sweep(m, 4146400000, 40))


def freeze():
    name, model = "joint-calibrated", blend()
    payload = json.dumps(
        dict(model, selected=name), allow_nan=False, separators=(",", ":")
    ).encode()

    def sha(path):
        return hashlib.sha256(path.read_bytes()).hexdigest()

    files = {}
    seeds = set()
    scores = {}
    for path in sorted(OUT.glob("*.json.gz")):
        tag = path.name.removesuffix(".json.gz")
        rows = read(tag)
        files[path.name] = {"starts": len(rows), "sha256": sha(path)}
        seeds.update(r["seed"] for r in rows)
        scores[tag] = d.metrics(rows)
    receipt = {
        "parent": sha(SAVE / "model.json"),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "selected": name,
        "files": files,
        "seeds": sorted(seeds),
        "metrics": scores,
    }
    (OUT / "model.json").write_bytes(payload)
    (OUT / "training.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(name, receipt["sha256"])


if __name__ == "__main__":
    collect()
    arena()
    prescreen()
    check()
    risk()
    stress()
    history()
    broad()
    horizon_replay()
    compare_horizons()
    final_dev()
    extremes()
    diagnose()
    retry()
    final_check()
    compare_final()
    finish()
    freeze()
