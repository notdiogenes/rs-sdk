"""Matched, frozen evaluation. No optimizer import. Both roles of an Escape
fight share its seed and opening, and are counted only once as a game."""

import gzip
from itertools import product
import json
import sys
import numpy as np
from v161_bench import (
    OUT,
    ROOT,
    ARMS,
    RIVALS,
    SIZE,
    base,
    parity,
    run,
    outfits,
    matches,
)

FOLDER = ROOT / "v161-referee"
DESIGN = (
    base.schedule(3692000000, 16, 22)[:-1]
    + base.schedule(3692010000, 16, 30)[:-1]
    + [("duel", "duel", 3692020000, 32)]
)


def seeds(blocks):
    return {s for _, _, start, n in blocks for s in range(start, start + n)}


def read(p):
    with gzip.open(p) as f:
        return json.load(f)


def identity(kit):
    return (
        tuple(sorted([*kit["worn"].values(), *(id for id, n in kit["pack"])])),
        kit["ancient"],
    )


def check():
    history = parity.read(OUT / "training.json")
    model = parity.read(OUT / "model.json")
    if (
        model["schema"] != "v16.1-motion-v1"
        or len(model["motion"]) != SIZE
        or len(history) != 6
        or any(model[k] != history[-1][k] for k in ("attack", "motion"))
    ):
        raise ValueError("Wrong frozen checkpoint")
    selection = parity.read(OUT / "selection.json")
    if (
        model["temperature"]
        != max(selection["results"], key=lambda t: t["score"])["temperature"]
    ):
        raise ValueError("Temperature mismatch")
    used = seeds(selection["blocks"]) | seeds(base.schedule(3680100000, 4, 30))
    for i, batch in enumerate(history, 1):
        expected = seeds(batch["blocks"])
        rows = read(OUT / f"round-{i}.json.gz")
        if expected & used or expected != {r["seed"] for r in rows}:
            raise ValueError("Training overlap")
        used |= expected
    trainKits = {identity(k) for s in used if s % 4 < 2 for k in outfits(s, False)[1:]}
    testKits = {
        identity(k) for s in seeds(DESIGN) if s % 4 < 2 for k in outfits(s, True)[1:]
    }
    if trainKits & testKits:
        raise ValueError("Loadout leak")
    used |= seeds(parity.read(ROOT / "v16-referee/comparison.json")["blocks"])
    for p in (ROOT / "v16").glob("*.json.gz"):
        used.update(r["seed"] for r in read(p))
    for p in ("loadout-first", "loadout-referee", "switch-referee"):
        for blocks in parity.read(ROOT / p / "comparison.json")["schedule"].values():
            used |= seeds(blocks)
    for folder in (ROOT, ROOT / "guided-first"):
        used |= seeds(
            parity.read(folder / "guided-referee/v15.1-input.json")["schedule"]
        )
        for phase in parity.read(folder / "guided/training.json")["rounds"]:
            used |= seeds(phase["blocks"])
    if len(seeds(DESIGN)) != 160 or seeds(DESIGN) & used:
        raise ValueError("Invalid holdout")
    return model, len(testKits)


def path(b):
    return FOLDER / (b[0] + "-" + b[1] + ".json.gz")


def validate(b, rows):
    venue, cell, start, n = b
    escape = cell.startswith("escape")
    expected = set()
    for seed, side in product(range(start, start + n), (0, 1)):
        for a, o in matches(escape, False):
            expected.add((seed, side, cell, a, o))
            if escape and a in RIVALS:
                expected.add((seed, side, "pursuit" + cell[-2:], o, a))
    openings = {}
    for r in rows:
        k = r["seed"], r["side"]
        expected.remove((*k, r["cell"], r["arm"], r["rival"]))
        if r["panel"] != venue or r["collect"] or r["samples"] or r["grad"]:
            raise ValueError("Exploration or venue mismatch")
        if (
            r["errors"]
            or r["premature"]
            or (venue == "wilderness" and r["skull"])
            or r["violations"] != r["unconfirmed"]
        ):
            raise ValueError(("Invalid contact", k, r["cell"], r["arm"], r["rival"]))
        label, one, two = outfits(r["seed"], True)
        if (
            label != r["loadout"]
            or one
            and parity.digest([one, two] if not r["side"] else [two, one]) != r["kit"]
        ):
            raise ValueError("Unexpected equipment")
        opening = r["kit"], r["opening"]
        if openings.setdefault(k, opening) != opening:
            raise ValueError("Unpaired match")
        if r["arm"] != "v16.1" and r["windows"] or r["changes"] > r["windows"]:
            raise ValueError("Movement isolation")
        if r["cell"].startswith("pursuit") and (
            r["win"] != r["score"]
            or r["win"]
            and (r["result"] != "ko" or r["dead"] or r["away"])
        ):
            raise ValueError("Invalid pursuit result")
    if expected:
        raise ValueError("Missing seats")


def evaluate():
    model, _ = check()
    FOLDER.mkdir(exist_ok=True)
    for i in range(0, len(DESIGN), 2):
        blocks = DESIGN[i : i + 2]
        for b, rows in zip(blocks, run(blocks, model, False), strict=True):
            validate(b, rows)
            parity.save(path(b), rows)


def score(r):
    return 0.0 if r["timeout"] or r["violations"] else r["score"]


def stats(rs):
    return dict(
        starts=len(rs),
        score=float(np.mean([score(r) for r in rs])),
        verifiedAway=sum(int(r["away"] and not r["violations"]) for r in rs),
        overlapStarts=sum(bool(r["under"] and r["stacked"]) for r in rs),
        changedMovementStarts=sum(r["changes"] > 0 for r in rs),
        **{
            k: sum(r[k] for r in rs)
            for k in (
                "win",
                "dead",
                "ticks",
                "errors",
                "premature",
                "unconfirmed",
                "timeout",
                "windows",
                "changes",
                "walks",
                "moved",
                "hits",
                "damage",
                "snare",
                "entangle",
                "blitz",
                "barrage",
                "cleave",
                "sword",
                "chain",
            )
        },
        choices=np.sum([r["choices"] for r in rs], axis=0).tolist(),
    )


def compare(rows):
    # A shared runner-vs-hunter game contributes to two distinct role panels.
    # Group both seats and both opponents under the opening seed.
    by = {
        a: sorted(
            (r for r in rows if r["arm"] == a),
            key=lambda r: (r["seed"], r["side"], r["rival"]),
        )
        for a in ARMS
    }
    result = {a: stats(rs) for a, rs in by.items()}
    for a in RIVALS:
        groups = {}
        changes = 0
        for x, y in zip(by[a], by["v16.1"], strict=True):
            if any(
                x[k] != y[k]
                for k in ("panel", "cell", "seed", "side", "rival", "opening", "kit")
            ):
                raise ValueError("Unmatched opening")
            groups.setdefault(x["cell"], {}).setdefault(x["seed"], []).append(
                score(y) - score(x)
            )
            changes += x["actions"] != y["actions"]
        rng = np.random.default_rng(3692999999)
        draws = np.zeros(20000)
        for g in groups.values():
            v = [sum(diff) for diff in g.values()]
            draws += rng.choice(v, (len(draws), len(v))).sum(axis=1)
        result[a].update(
            changedActions=changes,
            delta=result["v16.1"]["score"] - result[a]["score"],
            interval95=np.quantile(draws / len(by[a]), [0.025, 0.975]).tolist(),
        )
    return result


def report():
    model, kits = check()
    rows = []
    games = 0
    for b in DESIGN:
        block = read(path(b))
        validate(b, block)
        if any(r["temperature"] != model["temperature"] for r in block):
            raise ValueError("Wrong inference setting")
        games += sum(not r["cell"].startswith("pursuit") for r in block)
        rows.extend(r for r in block if r["rival"] in RIVALS)
    seen = {r["kit"] for p in OUT.glob("*.json.gz") for r in read(p)}
    if any(r["kit"] in seen for r in rows if r["loadout"] == "unseen"):
        raise ValueError("Duplicate training kit")

    def key(r):
        return "duel" if r["panel"] == "duel" else r["panel"] + "/" + r["cell"][:-2]

    panels = {}
    for name in sorted(set(map(key, rows))):
        panel = [r for r in rows if key(r) == name]
        panels[name] = dict(
            all=compare(panel),
            opponents={
                v: compare([r for r in panel if r["rival"] == v]) for v in RIVALS
            },
            kits={
                k: compare([r for r in panel if r["loadout"] == k])
                for k in ("native", "unseen", "reconstructed")
            },
        )
    paths = [
        *(path(b) for b in DESIGN),
        *sorted(OUT.glob("*.json*")),
        base.OUT / "model.json",
        parity.released.MODEL,
        ROOT / "guided/model.json",
        parity.REPO / parity.DUEL,
        *(
            ROOT / (n + ".py")
            for n in (
                "v161_bench",
                "v161_train",
                "v161_select",
                "v161_referee",
                "v16_bench",
                "freeze_parity_referee",
            )
        ),
        *(
            parity.REPO / parity.LOCK / (n + ".ts")
            for n in (
                "v161",
                "v16",
                "full-combat",
                "mixed-fixture",
                "duel-combat",
                "loadout",
                "combat-loadout",
                "pvp",
            )
        ),
    ]
    return dict(
        seeds=len(seeds(DESIGN)),
        starts=games,
        roleObservations=len(rows),
        unfamiliarKits=kits,
        blocks=[list(b) for b in DESIGN],
        hashes={str(p.relative_to(parity.REPO)): parity.sha(p) for p in paths},
        panels=panels,
        levels={
            v + "/" + c: compare([r for r in rows if (r["panel"], r["cell"]) == (v, c)])
            for v, c in sorted({(r["panel"], r["cell"]) for r in rows})
        },
    )


if __name__ == "__main__":
    if sys.argv[1:] == ["run"]:
        evaluate()
    elif sys.argv[1:] not in ([], ["report"]):
        raise SystemExit("run, report or no arguments to verify")
    result = report()
    p = FOLDER / "comparison.json"
    if sys.argv[1:]:
        p.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif parity.read(p) != result:
        raise ValueError("Comparison mismatch")
    for k, g in result["panels"].items():
        print(
            k,
            [
                (
                    r["win"],
                    round(r["score"], 4),
                    r["verifiedAway"],
                    r["timeout"],
                    r["unconfirmed"],
                    r["changes"],
                )
                for r in g["all"].values()
            ],
            g["all"]["v16"]["interval95"],
        )
