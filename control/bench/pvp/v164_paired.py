"""Conservative selection from paired outcome differences by visible inventory."""

from unittest.mock import patch
import json, sys
import numpy as np
import v164_context as context
from v164_context import BASE, b, prior, observer, read, learn, stage

OUT = b.OUT / "paired"
SOURCE = b.parity.read(context.OUT / "model.json")
POOL = [dict(BASE, cf=h or {}) for h in SOURCE["heads"]]


def schedule(i):
    s = 3900000000 + 10000 * i
    return [
        ("duel", "duel", s, 24),
        ("arena", "deathmatch22" if i % 2 else "deathmatch30", s + 1000, 16),
        ("wilderness", "deathmatch30" if i % 2 else "deathmatch22", s + 2000, 16),
    ]


def batch(i, run):
    schedule_i = schedule(i)
    dest = OUT / f"round-{i}.json.gz"
    if run:
        with patch.object(learn, "stage", stage):
            b.parity.save(dest, learn.sim(schedule_i, POOL))
    rows = read(dest)
    scores = prior.rank(schedule_i, POOL, rows)
    print(i, [(m["index"], m["wins"], m["timeout"]) for m in scores], flush=True)
    return rows


def dataset():
    groups = []
    for i in range(8):
        groups.append(context.batch(i, POOL, False))
    groups.extend(batch(i, False) for i in range(4))
    return groups


# Match all five arms before using a win or timeout contrast.
def observations(rows):

    games = {}
    for r in rows:
        if r["errors"] or r["violations"] or r["premature"] or r["unconfirmed"]:
            raise ValueError("Invalid combat")
        key = r["panel"], r["cell"], r["seed"], r["side"]
        games.setdefault(key, {})[r["trial"]] = r
    for key, arms in games.items():
        if len({(str(x["opening"]), x["kit"]) for x in arms.values()}) != 1:
            raise ValueError("Different starts")
        if len(arms) != len(POOL):
            raise ValueError("Missing trial")
        ordered = [arms[i] for i in range(len(POOL))]
        stocks = {tuple(r.get("stock", [])) for r in ordered}
        if len(stocks) != 1:
            raise ValueError("Inconsistent inventory")
        stock = stocks.pop()
        if not stock and (
            any(r["actions"] for r in ordered)
            or len({(r["win"], r["timeout"]) for r in ordered}) != 1
        ):
            raise ValueError("Missing decision")
        yield (
            key[2],
            stock,
            np.array([prior.ref.score(r) for r in ordered]),
            np.array([r["timeout"] for r in ordered]),
        )


# Combat context and visible loadout counts only. Do not key on fixture identities.
FEATURES = (0, 2, 3, 4, 5)


def estimate(data, margin=1.96):
    buckets = {}
    for seed, stock, score, late in data:
        if not stock:
            continue
        key = tuple(stock[j] for j in FEATURES)
        bucket = buckets.setdefault(key, {})
        record = bucket.setdefault(seed, np.zeros((2, len(POOL)), dtype=int))
        record[0] += score - score[0]
        record[1] += late - late[0]
    results = []
    for key, group in sorted(buckets.items()):
        by_seed = np.array(list(group.values()))
        delta, late = by_seed.sum(0)
        # One unit per seed. Both seats contribute to a single paired difference.
        noise = np.sqrt(np.square(by_seed[:, 0]).sum(axis=0))
        merit = delta - margin * noise
        merit[late > 0] = -np.inf
        selected = int(merit.argmax())
        results.append(
            dict(
                context=list(key),
                seeds=len(group),
                delta=delta.tolist(),
                extraTimeouts=late.tolist(),
                noise=noise.tolist(),
                selected=selected,
            )
        )
    return results


def compile_tree(results):
    # Encode learned integer contexts using the existing selector ABI.
    default = {"id": 0}

    def build(entries, depth):
        if not entries:
            return default
        if depth == len(FEATURES):
            return dict(id=entries[0]["selected"])
        k = FEATURES[depth]
        node = default
        for value in sorted({r["context"][depth] for r in entries}, reverse=True):
            match = build(
                [r for r in entries if r["context"][depth] == value], depth + 1
            )
            node = dict(
                split=[k, value - 1, default, dict(split=[k, value, match, node])]
            )
        return node

    return build([r for r in results if r["selected"]], 0)


def validate(model, data):
    wins = 0
    base = 0
    changes = 0
    extra = 0
    for seed, x, y, t in data:
        j = context.select(x, model) if x else 0
        base += int(y[0])
        wins += int(y[j])
        changes += int(j != 0)
        extra += int(t[j] - t[0])
    return dict(
        starts=len(data), base=base, wins=wins, delegated=changes, extraTimeouts=extra
    )


def fit(write):
    groups = [list(observations(g)) for g in dataset()]
    data = sum(groups, [])
    info = estimate(data)
    tree = compile_tree(info)
    held = []
    for i, g in enumerate(groups):
        learned = compile_tree(estimate(sum(groups[:i] + groups[i + 1 :], [])))
        held.append(validate(learned, g))
    validation = {k: sum(r[k] for r in held) for k in held[0]}
    cf = dict(heads=SOURCE["heads"], tree=tree)
    child = dict(BASE, cf=cf)
    print("in sample", validate(tree, data), "validation", validation, flush=True)
    record = dict(
        parent=b.parity.digest(BASE),
        source=SOURCE["policy"],
        policy=b.parity.digest(child),
        **cf,
        contexts=info,
        validation=validation,
        folds=held,
    )
    dest = OUT / "model.json"
    if write:
        dest.write_text(json.dumps(record, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != record:
        raise ValueError("Model replay mismatch")
    return child


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or no arguments for replay")
    if args == ["train"]:
        for i in range(4):
            batch(i, True)
    fit(bool(args))
