"""Regularize safety interactions and calibrate route timing on matched trials."""

import gzip
import hashlib
import json

import stride_next as n
from stride_next import d

OUT = d.ROOT / "stride-stable"
P = d.q.read(n.OUT / "model.json")


def save(tag, rows):
    OUT.mkdir(exist_ok=True)
    path = OUT / (tag + ".json.gz")
    with gzip.GzipFile(filename=str(path), mode="wb", mtime=0, compresslevel=4) as z:
        z.write(json.dumps(list(rows), separators=(",", ":")).encode())


def read(tag):
    with gzip.open(OUT / (tag + ".json.gz")) as f:
        return json.load(f)


def recent():
    return d.q.read(d.ROOT / "stride-next-referee/browser/timeouts.json")


def investigate():
    targets = (
        recent()
        + n.difficult()
        + n.late_cases()
        + [r for r in n.read("preferences") if r["timeout"]]
    )
    save("endings", n.replay({"base": P}, True, 3, targets))


def risks():
    return [r for r in read("endings") if r["timeout"]]


def candidates():
    leaves = {n.leaf(P["weights"], r["trace"][-1]) for r in risks()}
    return {
        f"p{i}a{a}h{h}": n.edit(d.temper(P, i / 100), {node: (a, h) for node in leaves})
        for i in (100, 30)
        for a in (None, 0, 1, 2)
        for h in (None, 8, 10, 14)
    }


def screen():
    save("screen", n.replay(candidates(), jobs=4, targets=risks()))


def select(pair=False, lines=False):
    rows = read("lines" if lines else "pair" if pair else "screen")

    def score(arm):
        samples = [r for r in rows if r["arm"] == arm]
        return (
            -sum(r["timeout"] for r in samples),
            sum(r["alive"] for r in samples),
            sum(r["utility"] for r in samples),
            -sum(
                abs(x - y)
                for x, y in zip(P["weights"], pool[arm]["weights"], strict=True)
            )
            if lines
            else 0,
            -sum(
                x != y for x, y in zip(P["weights"], pool[arm]["weights"], strict=True)
            ),
        )

    pool = tune() if lines else alternate() if pair else candidates()
    return max(pool, key=score)


def best():
    return {"stable": candidates()[select()]}


def check():
    m = best()
    print(select(), flush=True)
    save(
        "regression",
        n.replay(
            m, targets=n.failures() + n.difficult() + n.late_cases() + risks(), jobs=4
        ),
    )
    save("matched", d.play(m, d.blocks(4135200000, 32), jobs=4, safety=50))
    save("preferences", d.safety_sweep(m, 4135100000, 40, (0, 25, 50, 75, 100)))


def freeze():
    name = select(lines=True)
    model = tune()[name]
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
        "parent": sha(n.OUT / "model.json"),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "selected": name,
        "files": files,
        "seeds": sorted(seeds),
        "metrics": scores,
    }
    (OUT / "model.json").write_bytes(payload)
    (OUT / "training.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(name, receipt["sha256"])


def prior_cases():
    return n.failures() + n.difficult() + n.late_cases() + risks()


def alternate():
    import itertools

    leaves = sorted({n.leaf(P["weights"], r["trace"][-1]) for r in risks()})
    return {
        f"pair{i}": n.edit(P, dict(zip(leaves, choices, strict=True)))
        for i, choices in enumerate(
            itertools.product([(a, None) for a in (None, 0, 1, 2)], repeat=len(leaves))
        )
    }


def rescreen():
    targets = risks() + [r for r in read("regression") if r["timeout"]]
    save("pair", n.replay(alternate(), targets=targets, jobs=3))


def confirm():
    m = {"stable": alternate()[select(True)]}
    save("confirmed", n.replay(m, targets=prior_cases(), jobs=4))


def tune():
    base = alternate()[select(True)]
    node = n.leaf(P["weights"], min(risks(), key=lambda r: r["safety"])["trace"][-1])
    i = 230 + node * 6
    out = {}
    for h in range(5, 12):
        w = base["weights"].copy()
        w[i + 1 : i + 6] = P["weights"][i + 1 : i + 6]
        high = w[i + 1] + w[i + 2]
        low = -h / 12
        w[i + 1 : i + 3] = [(high + low) / 2, (high - low) / 2]
        out[f"line{h}"] = dict(base, weights=w)
    return out


def fit():
    targets = risks() + [
        r for tag in ("regression", "confirmed") for r in read(tag) if r["timeout"]
    ]
    save("lines", n.replay(tune(), targets=targets, jobs=4))


def final_check():
    m = {"stable": tune()[select(lines=True)]}
    save("final", n.replay(m, targets=prior_cases(), jobs=4))


if __name__ == "__main__":
    investigate()
    screen()
    check()
    rescreen()
    confirm()
    fit()
    final_check()
    freeze()
