"""Outcome-weighted behavior distillation. The only supervised actions come from frozen teachers."""

import gzip
import hashlib
import json
import tempfile
from pathlib import Path

import numpy as np

import browser_qualifier as q
import stride_referee as f
from tide_study import score

ROOT = q.ROOT
OUT = ROOT / "distill"
TEACHERS = {
    k: q.read(ROOT / p / "model.json")
    for k, p in [("parent", "unified"), ("stride", "stride-b")]
}
PANELS = ("arena", "immediate", "short", "browser")


def build(pool, panels, trace, cell, first, n, safety=None):
    games = []
    nets = {}
    for panel in panels:
        if panel == "browser":
            fs, net = q.schedule(
                {"v14": TEACHERS["parent"], "reversal": None}, cell, first, n
            )
        else:
            fs, net = f.schedule(
                {"v14": TEACHERS["parent"], "stride": TEACHERS["stride"]},
                panel,
                cell,
                first,
                n,
            )
        nets.update(net)
        for g in fs:
            if g["candidate"] != "v14":
                continue
            if isinstance(safety, dict):
                v = safety[cell, first]
            else:
                v = (
                    safety
                    if safety is not None
                    else (0, 25, 50, 75, 100)[(g["seed"] + 2 * g["side"]) % 5]
                    if panel == "browser"
                    else 50
                )
            for k, model in pool.items():
                name = panel + "-" + k
                nets[name] = net["v14"]
                agents = g["agents"].copy()
                agents[g["side"]] = name
                m = dict(
                    g["mixed"],
                    weights=model["weights"],
                    recordRoutes=trace,
                    safety=v,
                    contactRoutes=k == "parent",
                )
                games.append(dict(g, agents=agents, candidate=name, safety=v, mixed=m))
    return games, nets


def play(pool, blocks, panels=PANELS, trace=False, jobs=4, safety=None):
    with tempfile.TemporaryDirectory() as tmp:
        path, games = q.bt.batch(
            Path(tmp),
            "distill",
            blocks,
            lambda *a: build(pool, panels, trace, *a, safety=safety),
            jobs,
        )
        with gzip.open(path) as src:
            for g, r in zip(games, map(json.loads, src), strict=True):
                c = r["sample"]["full"]
                panel, arm = g["candidate"].split("-", 1)
                if (
                    (r["seed"], r["side"], r["arm"])
                    != (g["seed"], g["side"], g["candidate"])
                    or c["targetErrors"]
                    or c.get("unconfirmed")
                ):
                    raise ValueError("Bad fixture")
                probe = panel in ("immediate", "short")
                win, alive, away, utility = score(r, True, g["safety"])
                if probe:
                    utility = win
                frames = r["sample"]["frames"]
                t = max(c["contact"], 0)
                dx = frames[min(t + 12, len(frames) - 1)][0] - frames[t][0]
                yield dict(
                    arm=arm,
                    panel=panel,
                    rival=g["rival"],
                    seed=r["seed"],
                    side=r["side"],
                    safety=g["safety"],
                    win=win,
                    alive=alive,
                    away=away if not probe else 0,
                    utility=utility,
                    timeout=int(r["outcome"] == "timeout"),
                    ticks=r["ticks"],
                    digest=c.get("actionDigest"),
                    west=int(dx < -8),
                    trace=c["routeTrace"] if trace else [],
                )


def blocks(first, n):
    return [("escape30", first, n), ("escape22", first + 2000, n)]


def save(tag, rows):
    OUT.mkdir(exist_ok=True)
    with (
        (OUT / (tag + ".json.gz")).open("wb") as out,
        gzip.GzipFile(fileobj=out, mode="wb", compresslevel=4, mtime=0) as z,
    ):
        z.write(b"[")
        for i, r in enumerate(rows):
            if i:
                z.write(b",")
            z.write(json.dumps(r, separators=(",", ":")).encode())
        z.write(b"]")


def read(tag):
    with gzip.open(OUT / (tag + ".json.gz")) as z:
        return json.load(z)


def teachers():
    save("teachers", play(TEACHERS, blocks(4155000000, 96), trace=True))


def samples(rows):
    pairs = {}
    for r in rows:
        key = tuple(r[k] for k in ("panel", "rival", "seed", "side", "safety"))
        pairs.setdefault(key, {})[r["arm"]] = r
    if len(rows) != 2 * len(pairs):
        raise ValueError("Incomplete pairing")
    for pair in pairs.values():
        for a, b in [("parent", "stride"), ("stride", "parent")]:
            r = pair[a]
            if r["trace"]:
                yield (
                    np.array(r["trace"]),
                    r["utility"],
                    pair[b]["utility"],
                    r["timeout"],
                )


def fit(data, depth, leaf, contrast, seed=235):
    from sklearn.tree import DecisionTreeRegressor

    x, y, w = [], [], []
    for states, u, v, timeout in data:
        # Successful teacher actions are positives. Suppress the losing
        # teacher's choices in proportion to the matched return gap.
        actions = states[:, -1].astype(int)
        target = np.eye(3)[actions]
        value = u if u >= v else u - contrast * (v - u)
        if timeout:
            value = -1
        if value == 0:
            continue
        x.append(states[:, :-2])
        y.append(np.column_stack((states[:, -2], target * np.sign(value))))
        w.append(np.full(len(states), abs(value) / np.sqrt(len(states))))
    reg = DecisionTreeRegressor(
        max_depth=depth, min_samples_leaf=leaf, max_leaf_nodes=512, random_state=seed
    )
    tree = reg.fit(np.vstack(x), np.vstack(y), sample_weight=np.concatenate(w)).tree_
    weights = TEACHERS["parent"]["weights"].copy()

    def visit(i):
        at = len(weights)
        if tree.children_left[i] < 0:
            h, *scores = tree.value[i, :, 0].tolist()
            weights.extend([-1, h, 0, *scores])
        else:
            weights.extend([int(tree.feature[i]), float(tree.threshold[i]), 0, 0, 0, 0])
            visit(tree.children_left[i])
            weights[at + 2] = (len(weights) - 230) // 6
            visit(tree.children_right[i])

    visit(0)
    if len(weights) > 6368:
        raise ValueError("Oversized tree")
    weights.extend([0] * (6368 - len(weights)))
    return dict(
        TEACHERS["parent"],
        weights=weights,
        schema="stride-distilled-v1",
        nodes=int(tree.node_count),
    )


CONFIGS = [
    (7, 20, 0.25),
    (10, 10, 0.25),
    (14, 6, 0.25),
    (18, 3, 0.25),
    (14, 8, 1),
    (12, 20, 0.1),
]


def fit_all():
    data = list(samples(read("teachers")))
    return {"tree" + str(i): fit(data, *cfg) for i, cfg in enumerate(CONFIGS)}


def validate():
    pool = fit_all()
    print({k: m["nodes"] for k, m in pool.items()}, flush=True)
    save("validation", play(pool, blocks(4155100000, 10)))


def metrics(rows):
    out = {}
    for k in sorted({r["arm"] for r in rows}):
        group = [r for r in rows if r["arm"] == k]
        stat = {}
        for p in PANELS:
            a = [r for r in group if r["panel"] == p]
            if a:
                stat[p] = round(sum(r["utility"] for r in a) / len(a), 6)
        stat["timeouts"] = sum(r["timeout"] for r in group)
        stat["west"] = sum(
            r["west"] for r in group if r["panel"] in ("short", "immediate")
        )
        b = {
            (r["seed"], r["side"], r["safety"]): r
            for r in group
            if r["panel"] == "browser"
        }
        stat["changed"] = sum(
            b[i, j, 0]["digest"] != r["digest"]
            for (i, j, s), r in b.items()
            if s == 100 and (i, j, 0) in b
        )
        out[k] = stat
    return out


def regressions():
    cases = [("escape22", 4173002108, 50)]
    for root in ("stride-referee", "stride-referee/second"):
        for r in q.read(ROOT / root / "browser/timeouts.json"):
            cases.append(
                (
                    "escape22" if r["seed"] % 10000 >= 2000 else "escape30",
                    r["seed"],
                    r["safety"],
                )
            )
    return cases


def cases(pool, extra=()):
    # Each fixture appears at its recorded setting, including the same
    # seed at different settings. Use one group per unique (cell,seed).
    pending = regressions() + list(extra)
    while pending:
        schedule = {(c, s): v for c, s, v in pending}
        pending = [(c, s, v) for c, s, v in pending if schedule[c, s] != v]
        yield from play(
            pool,
            [(c, s, 1) for c, s in schedule],
            ("browser",),
            jobs=2,
            safety=schedule,
        )


def safety_sweep(pool, first, n, values=(0, 100)):
    for v in values:
        yield from play(pool, blocks(first, n), ("browser",), safety=v)


def screen(pool):
    save("regression", cases(pool))
    save("safety", safety_sweep(pool, 4155200000, 12))


def verify_development(pool):
    save("matched", play(pool, blocks(4155300000, 48), safety=50))
    save("sweep", safety_sweep(pool, 4155400000, 32, (0, 25, 50, 75, 100)))


def shortlist():
    results = {
        tag: metrics(read(tag)) for tag in ("validation", "regression", "safety")
    }
    return [
        k
        for k, s in results["validation"].items()
        if s["west"] == 0
        and all(not group[k]["timeouts"] for group in results.values())
        and results["safety"][k]["changed"]
    ]


def freeze(name, model):
    if (
        model["weights"][:230] != TEACHERS["parent"]["weights"]
        or len(model["weights"]) != 6368
    ):
        raise ValueError("Changed parent or shape")
    data = json.dumps(
        dict(model, selected=name), separators=(",", ":"), allow_nan=False
    ).encode()
    sha = lambda data: hashlib.sha256(data).hexdigest()
    receipt = dict(
        sha256=sha(data),
        selected=name,
        parents=[
            sha((ROOT / x / "model.json").read_bytes()) for x in ("unified", "stride-b")
        ],
        files={},
        metrics={},
    )
    seeds = set()
    for p in sorted(OUT.glob("*.json.gz")):
        tag = p.name.removesuffix(".json.gz")
        rows = read(tag)
        seeds.update(r["seed"] for r in rows)
        receipt["files"][p.name] = dict(starts=len(rows), sha256=sha(p.read_bytes()))
        receipt["metrics"][tag] = metrics(rows)
    receipt["seeds"] = sorted(seeds)
    (OUT / "model.json").write_bytes(data)
    (OUT / "training.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(name, receipt["sha256"])


def horizon(model, h):
    w = model["weights"].copy()
    for i in range(230, len(w), 6):
        if w[i] == -1:
            w[i + 1] = h / 12
    return dict(model, weights=w)


def failures(rows):
    return sorted(
        {
            (
                "escape22" if r["seed"] % 10000 >= 2000 else "escape30",
                r["seed"],
                r["safety"],
            )
            for r in rows
            if r["timeout"]
        }
    )


def calibrate(model):
    pool = {
        f"h{i}": horizon(model, i)
        for i in (0, 4, 6, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24)
    }
    save("timing", cases(pool, failures(read("sweep"))))


def grouped(rows):
    for k in sorted({r["arm"] for r in rows}):
        yield k, [r for r in rows if r["arm"] == k]


def temper(model, scale):
    w = model["weights"].copy()
    for i in range(230, len(w), 6):
        if w[i] in (1, 12, 13):
            w[i + 1] /= scale
    return dict(model, weights=w)


def variants(model):
    return {
        f"p{i}": temper(model, i / 100)
        for i in (15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80)
    }


def sensitivity(model):
    save("sensitivity", cases(variants(model), failures(read("sweep"))))


def regularized(model):
    # Independently shrink interaction terms in each half of the safety range.
    pool = {}
    for i, (low, high) in enumerate(
        [
            (25, 10),
            (35, 10),
            (50, 10),
            (70, 10),
            (100, 10),
            (35, 35),
            (70, 35),
            (100, 35),
            (100, 70),
        ]
    ):
        w = model["weights"].copy()
        for j in range(230, len(w), 6):
            if w[j] in (1, 12, 13):
                w[j + 1] /= (low if w[j + 1] < 0 else high) / 100
        pool[f"c{i}"] = dict(model, weights=w)
    return pool


def calibrate_channels(model):
    save("channels", cases(regularized(model), failures(read("sweep"))))


def prune(model, threshold):
    # Prune weak splits at the origin of the preference scale.
    w = model["weights"].copy()
    for j in range(230, len(w), 6):
        if w[j] in (1, 12, 13) and abs(w[j + 1]) < threshold:
            w[j + 1] = float(np.sign(w[j + 1])) * 2
    return dict(model, weights=w)


def pruned(model):
    return {
        f"r{i}": prune(model, i / 100) for i in (15, 19, 25, 35, 45, 55, 65, 75, 85)
    }


def screen_pruning(model):
    save("pruning", cases(pruned(model), failures(read("sweep"))))


def independent(model):
    bank = {**regularized(model), **variants(model), **pruned(model), "raw": model}
    pool = {}
    for k in ("raw", "p25", "p35", "p50", "p70", "c1", "c3", "c6", "r55", "r75"):
        m = bank[k]
        w = m["weights"].copy()
        for i in range(230, len(w), 6):
            if w[i] == -1:
                w[i + 1] = -w[i + 1]
        pool[k] = dict(m, weights=w)
    return pool


def autonomy(model):
    save("autonomy", cases(independent(model), failures(read("sweep"))))


def finalists(model):
    scores = metrics(read("autonomy"))
    return {k: v for k, v in independent(model).items() if not scores[k]["timeouts"]}


def compare(model):
    save("comparison", safety_sweep(finalists(model), 4155500000, 24))


def train():
    teachers()
    pool = fit_all()
    save("validation", play(pool, blocks(4155100000, 10)))
    screen(pool)
    (name,) = shortlist()
    model = pool[name]
    verify_development({name: model})
    calibrate(model)
    sensitivity(model)
    calibrate_channels(model)
    screen_pruning(model)
    autonomy(model)
    compare(model)
    joint(model)
    rescreen(pool)
    slopes_test(pool)
    retention(pool)
    last_check(pool)
    freeze(*select(pool))


def adjusted(model):
    base = independent(model)["p35"]
    return {
        f"a{i}": horizon(base, -i) for i in (3, 5, 7, 8, 9, 10, 11, 12, 13, 16, 20, 24)
    }


def joint(model):
    save("joint", cases(adjusted(model), failures(read("sweep") + read("comparison"))))


def frontier(pool):
    return {
        f"{k}t{i}": horizon(temper(m, 0.35), -i)
        for k, m in pool.items()
        if k in ("tree1", "tree2", "tree3", "tree5")
        for i in (10, 12)
    }


def rescreen(pool):
    save(
        "rescreen", cases(frontier(pool), failures(read("sweep") + read("comparison")))
    )


def interpolate(m, low, high):
    w = m["weights"].copy()
    for i in range(230, len(w), 6):
        if w[i] == -1:
            w[i + 1] = -(low + high) / 24
            w[i + 2] = (low - high) / 24
    return dict(m, weights=w)


def slopes(pool):
    return {
        f"{k}h{a}_{b}": interpolate(temper(pool[k], 0.35), a, b)
        for k in ("tree1", "tree3")
        for a, b in ((10, 8), (8, 10), (9, 11), (11, 9), (10, 12), (12, 10))
    }


def slopes_test(pool):
    save("slopes", cases(slopes(pool), failures(read("sweep") + read("comparison"))))


def retention(pool):
    keep = {
        k: m
        for k, m in frontier(pool).items()
        if not metrics(read("rescreen"))[k]["timeouts"]
    }
    save("retention", play(keep, blocks(4155600000, 24), safety=50, jobs=2))


def candidates(pool):
    stats = metrics(read("slopes"))
    best = max(s["browser"] for s in stats.values() if not s["timeouts"])
    return {
        k: m
        for k, m in slopes(pool).items()
        if not stats[k]["timeouts"] and stats[k]["browser"] == best
    }


def last_check(pool):
    keep = candidates(pool)
    save("last", safety_sweep(keep, 4155700000, 32))


def select(pool):
    finalists = candidates(pool)
    stats = metrics(read("last"))
    arena = metrics(read("retention"))
    valid = [k for k in finalists if stats[k]["changed"]]
    if not valid:
        raise ValueError("No responsive student")

    def rank(k):
        r = stats[k]
        s = arena[k.split("h")[0] + "t10"]
        return (
            -r["timeouts"] - s["timeouts"],
            -s["west"],
            s["arena"] + r["browser"],
            s["short"] + s["immediate"],
            r["changed"],
        )

    winner = max(valid, key=rank)
    return winner, finalists[winner]


if __name__ == "__main__":
    train()
