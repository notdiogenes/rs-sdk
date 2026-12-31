"""Frozen paired evaluation. This module never imports or invokes the optimizer."""

import gzip
import json
import sys
from itertools import product
import numpy as np
from v16_bench import OUT, RELEASES, ROOT, parity, run, schedule, training_blocks

FOLDER = ROOT / "v16-referee"
# Registered before evaluating. Always use the last self-play round.
ARMS = ("v15.3", "clone", "v16")
MATCHES = list(product(ARMS, RELEASES))
DESIGN = (
    schedule(3655000000, 16, 22)[:-1]
    + schedule(3655010000, 16, 30)[:-1]
    + [("duel", "duel", 3655020000, 32)]
)


def seeds(blocks):
    return {i for _, _, s, n in blocks for i in range(s, s + n)}


def check():
    train = parity.read(OUT / "training.json")
    model = parity.read(OUT / "model.json")
    if (
        model["weights"] != train["rounds"][-1]["weights"]
        or model["weights"] == train["imitation"]
    ):
        raise ValueError("Wrong checkpoint")
    used = seeds(training_blocks(0))
    for i, entry in enumerate(train["rounds"], 1):
        if seeds(entry["blocks"]) != seeds(training_blocks(i)):
            raise ValueError("Training block mismatch")
        used |= seeds(entry["blocks"])
    for p in ("loadout-first", "loadout-referee", "switch-referee"):
        for blocks in parity.read(ROOT / p / "comparison.json")["schedule"].values():
            used |= seeds(blocks)
    for folder in (ROOT, ROOT / "guided-first"):
        used |= seeds(
            parity.read(folder / "guided-referee/v15.1-input.json")["schedule"]
        )
        for phase in parity.read(folder / "guided/training.json")["rounds"]:
            used |= seeds(phase["blocks"])
    if seeds(DESIGN) & used or len(seeds(DESIGN)) != sum(b[3] for b in DESIGN):
        raise ValueError("Seed collision")
    return {"clone": train["imitation"], "v16": model["weights"]}


def path(b):
    return FOLDER / (b[0] + "-" + b[1] + ".json.gz")


def evaluate():
    checkpoints = check()
    FOLDER.mkdir(exist_ok=True)
    # Keep independent result files, so a killed worker never commits half a block.
    for i in range(0, len(DESIGN), 2):
        blocks = DESIGN[i : i + 2]
        batch = run(blocks, MATCHES, checkpoints)
        for block in blocks:
            rows = [r for r in batch if (r["panel"], r["cell"]) == block[:2]]
            validate(block, rows)
            parity.save(path(block), rows)


def validate(b, rows):
    venue, cell, start, n = b
    expected = list(product(range(start, start + n), (0, 1), ARMS, RELEASES))
    if [(r["seed"], r["side"], r["arm"], r["rival"]) for r in rows] != expected:
        raise ValueError("Seat or matchup mismatch")
    openings = {}
    for r in rows:
        if r["panel"] != venue or r["cell"] != cell or r["collect"] or r["samples"]:
            raise ValueError("Invalid evaluation data")
        k = r["seed"], r["side"]
        value = r["kit"], r["opening"]
        if openings.setdefault(k, value) != value:
            raise ValueError("Unmatched opening")
        if (
            r["errors"]
            or r["premature"]
            or (venue == "wilderness" and r["skull"])
            or r["unconfirmed"] != r["violations"]
        ):
            raise ValueError(("Execution failure", k, r["arm"], r["rival"]))
        if any(a > b for a, b in zip(r["confirmed"], r["choices"], strict=True)):
            raise ValueError("Unmatched confirmation")


def stats(rows):
    return dict(
        starts=len(rows),
        score=float(np.mean([parity.score(r) for r in rows])),
        verifiedAway=sum(r["away"] and not r["violations"] for r in rows),
        overlapStarts=sum(bool(r["under"] and r["stacked"]) for r in rows),
        **{
            k: sum(r[k] for r in rows)
            for k in (
                "win",
                "dead",
                "timeout",
                "unconfirmed",
                "errors",
                "premature",
                "ticks",
                "damage",
                "hits",
                "cycles",
                "snare",
                "entangle",
                "blitz",
                "barrage",
                "cleave",
                "sword",
                "chain",
            )
        },
        **{
            k: np.sum([r[k] for r in rows], axis=0).tolist()
            for k in ("choices", "confirmed")
        }
    )


def paired(rows):
    byArm = {a: [r for r in rows if r["arm"] == a] for a in ARMS}
    summary = {a: stats(rs) for a, rs in byArm.items()}
    # Group both seats and all rival identities for each opening. Preserve
    # distinct levels and modes as strata in the pooled comparisons.
    for a in ARMS[:-1]:
        diffs = {}
        changed = 0
        for x, y in zip(byArm[a], byArm["v16"], strict=True):
            if any(
                x[k] != y[k]
                for k in ("panel", "cell", "seed", "side", "rival", "kit", "opening")
            ):
                raise ValueError("Invalid pair")
            d = diffs.setdefault((x["panel"], x["cell"]), {})
            d.setdefault(x["seed"], []).append(parity.score(y) - parity.score(x))
            changed += x["actions"] != y["actions"]
        rng = np.random.default_rng(3655999999)
        draws = np.zeros(20000)
        for d in diffs.values():
            v = np.array([sum(x) for x in d.values()])
            draws += rng.choice(v, (len(draws), len(v))).sum(axis=1)
        summary[a]["v16Delta"] = summary["v16"]["score"] - summary[a]["score"]
        summary[a]["interval95"] = np.quantile(
            draws / len(byArm[a]), [0.025, 0.975]
        ).tolist()
        summary[a]["changedActions"] = changed
    return summary


def report():
    check()
    rows = []
    for b in DESIGN:
        with gzip.open(path(b)) as f:
            block = json.load(f)
        validate(b, block)
        rows += block
    seen = set()
    for f in sorted(OUT.glob("*.json.gz")):
        with gzip.open(f) as stream:
            seen.update(r["kit"] for r in json.load(stream))
    if any(r["kit"] in seen for r in rows if r["loadout"] == "unseen"):
        raise ValueError("Training loadout leak")

    def group(r):
        return "duel" if r["panel"] == "duel" else r["panel"] + "/" + r["cell"][:-2]

    groups = {}
    for name in sorted({group(r) for r in rows}):
        panel = [r for r in rows if group(r) == name]
        groups[name] = dict(
            all=paired(panel),
            opponents={
                v: paired([r for r in panel if r["rival"] == v]) for v in RELEASES
            },
            kits={
                k: paired([r for r in panel if r["loadout"] == k])
                for k in ("native", "unseen", "reconstruction")
            },
        )
    files = [
        *(path(b) for b in DESIGN),
        *sorted(OUT.glob("*.json*")),
        parity.released.MODEL,
        ROOT / "guided/model.json",
        *(
            ROOT / (s + ".py")
            for s in ("v16_referee", "v16_bench", "v16_train", "freeze_parity_referee")
        ),
        *(
            parity.REPO / parity.LOCK / (s + ".ts")
            for s in (
                "v16",
                "loadout",
                "full-combat",
                "guided-execution",
                "combat-loadout",
                "duel-combat",
                "mixed-fixture",
                "fleet-fixture",
            )
        ),
    ]
    return dict(
        starts=len(rows),
        seeds=len(seeds(DESIGN)),
        blocks=[list(b) for b in DESIGN],
        hashes={str(p.relative_to(parity.REPO)): parity.sha(p) for p in files},
        groups=groups,
        levels={
            v + "/" + c: paired([r for r in rows if r["cell"] == c and r["panel"] == v])
            for v, c, _, _ in DESIGN
        },
    )


if __name__ == "__main__":
    if sys.argv[1:] == ["run"]:
        evaluate()
    elif sys.argv[1:] not in ([], ["report"]):
        raise SystemExit("run, report or no arguments to verify")
    data = report()
    receipt = FOLDER / "comparison.json"
    if sys.argv[1:]:
        receipt.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
    elif data != parity.read(receipt):
        raise ValueError("Comparison mismatch")
    for name, grp in data["groups"].items():
        for opp, entry in [("all", grp["all"]), *grp["opponents"].items()]:
            print(
                name,
                opp,
                [
                    (s["win"], round(s["score"], 4), s["verifiedAway"])
                    for s in entry.values()
                ],
                entry["v15.3"]["interval95"],
            )
