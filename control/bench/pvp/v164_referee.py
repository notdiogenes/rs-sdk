"""Frozen v16.4 comparison. Use only the saved model during evaluation."""

import sys
import json
from itertools import product
import numpy as np
import v161_referee as old
from v161_referee import read, stats, seeds, identity
import v162_referee as previous
import v163_referee as last
from v164_bench import (
    OUT,
    ROOT,
    ARMS,
    RIVALS,
    base,
    parity,
    run,
    matches,
    PARENT,
    prior,
    prev,
    DEV,
    ROUNDS,
    schedule,
)
from v161_bench import outfits

FOLDER = ROOT / "v164-referee"
DESIGN = (
    base.schedule(3752000000, 16, 22)[:-1]
    + base.schedule(3752010000, 16, 30)[:-1]
    + [("duel", "duel", 3752020000, 16), ("duel", "duel", 3752020016, 16)]
)


def check():
    parent, _ = last.check()
    history = parity.read(OUT / "training.json")
    model = parity.read(OUT / "model.json")
    h = model["roles"]["pursuit"]
    if (
        parent != PARENT
        or len(history) != ROUNDS + 1
        or model
        != dict(
            schema="v16.4-search-v1",
            roles=dict(escape=PARENT["roles"]["escape"], pursuit=h),
            temperature=1.0,
        )
        or parity.digest(h) != history[-1]["selected"]["policy"]
        or set(h) != {"motion", "keep", "attack"}
    ):
        raise ValueError("Checkpoint mismatch")
    for k, n in (("attack", 140), ("keep", 28), ("motion", 220)):
        if k == "motion" and h[k] is None:
            continue
        if len(h[k]) != n or not np.isfinite(h[k]).all():
            raise ValueError("Invalid parameters")
    used = (
        seeds(last.DESIGN)
        | seeds(previous.DESIGN)
        | seeds(old.DESIGN)
        | seeds(prior.CALIBRATION)
        | seeds(base.schedule(3680100000, 4, 30))
    )
    for p in [prior.OUT, base.OUT, prev.prev.OUT, prev.OUT]:
        for path in p.glob("*.json.gz"):
            used.update(r["seed"] for r in read(path))
    used |= seeds(parity.read(ROOT / "v16-referee/comparison.json")["blocks"])
    for name in ("loadout-first", "loadout-referee", "switch-referee"):
        for blocks in parity.read(ROOT / name / "comparison.json")["schedule"].values():
            used |= seeds(blocks)
    for folder in (ROOT, ROOT / "guided-first"):
        used |= seeds(
            parity.read(folder / "guided-referee/v15.1-input.json")["schedule"]
        )
        for phase in parity.read(folder / "guided/training.json")["rounds"]:
            used |= seeds(phase["blocks"])
    for i, batch in enumerate(history, 1):
        blocks = schedule(i) if i <= ROUNDS else DEV
        p = OUT / (f"round-{i}.json.gz" if i <= ROUNDS else "development.json.gz")
        current = seeds(blocks)
        if (
            current & used
            or current != {r["seed"] for r in read(p)}
            or [list(row) for row in blocks] != batch["blocks"]
        ):
            raise ValueError("Training seed mismatch")
        used |= current
    hold = seeds(DESIGN)
    if len(hold) != 160 or hold & used:
        raise ValueError("Invalid holdout")
    test = {identity(k) for s in hold if s % 4 < 2 for k in outfits(s, True)[1:]}
    learned = {identity(k) for s in used if s % 4 < 2 for k in outfits(s, False)[1:]}
    if learned & test:
        raise ValueError("Duplicate randomized kit")
    return model, len(test)


def path(b):
    return FOLDER / (
        b[0] + "-" + b[1] + ("-" + str(b[2]) if b[0] == "duel" else "") + ".json.gz"
    )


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
        if (
            r["trial"] != 0
            or r["escape"] != escape
            or r["panel"] != venue
            or r["collect"]
            or r["samples"]
            or r["grad"]
        ):
            raise ValueError("Exploration or venue mismatch")
        if (
            r["errors"]
            or r["premature"]
            or (venue == "wilderness" and r["skull"])
            or r["violations"] != r["unconfirmed"]
        ):
            raise ValueError(("Invalid contact", k, r["cell"], r["arm"], r["rival"]))
        if "pendingTicks" in r and not (
            1 <= r["pendingTicks"] <= 11
            and escape
            and r["result"] == "logout"
            and r["away"]
            and not r["violations"]
        ):
            raise ValueError("Deferred logout lacks proof")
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
        if (
            r["arm"] not in ("v16.1", "v16.2", "v16.3", "v16.4")
            and r["windows"]
            or r["changes"] > r["windows"]
        ):
            raise ValueError("Movement isolation")
        if r["retained"] and (r["arm"] != "v16.4" or r["cell"].startswith("escape")):
            raise ValueError("Keep option leaked")
        if r["cell"].startswith("pursuit") and (
            r["win"] != r["score"]
            or r["win"]
            and (r["result"] != "ko" or r["dead"] or r["away"])
        ):
            raise ValueError("Invalid pursuit result")
    if expected:
        raise ValueError("Missing seats")
    if escape:

        def runner(version):
            return {
                (r["seed"], r["side"], r["rival"]): (
                    r["actions"],
                    r["result"],
                    r["ticks"],
                    r["away"],
                )
                for r in rows
                if r["cell"] == cell and r["arm"] == version and r["rival"] in RIVALS
            }

        if runner("v16.3") != runner("v16.4"):
            raise ValueError("Runner drift")


def evaluate():
    model, _ = check()
    FOLDER.mkdir(exist_ok=True)
    for i in range(0, len(DESIGN), 2):
        blocks = DESIGN[i : i + 2]
        for b, rows in zip(
            blocks, run(blocks, [model["roles"]["pursuit"]], False), strict=True
        ):
            validate(b, rows)
            parity.save(path(b), rows)


def score(r):
    # Score the stated objective independently of the training module.
    if r["timeout"] or r["violations"] or r["errors"] or r["premature"]:
        return 0
    if r["cell"].startswith("escape"):
        return int(r["away"] and not r["dead"])
    return int(r["win"])


def compare(rows):
    # A shared runner-vs-hunter game contributes to two distinct role panels.
    # Group both seats and all opponents under the opening seed.
    by = {
        a: sorted(
            (r for r in rows if r["arm"] == a),
            key=lambda r: (r["seed"], r["side"], r["rival"]),
        )
        for a in ARMS
    }
    result = {}
    for a, rs in by.items():
        metrics = stats(rs)
        metrics["deferredLogouts"] = sum("pendingTicks" in r for r in rs)
        metrics["retained"] = sum(r["retained"] for r in rs)
        metrics["legacyUtility"] = metrics["score"]
        metrics["successes"] = sum(map(score, rs))
        metrics["score"] = metrics["successes"] / len(rs)
        result[a] = metrics
    for a in ARMS[:-1]:
        groups = {}
        changes = 0
        gained = lost = 0
        for x, y in zip(by[a], by["v16.4"], strict=True):
            if any(
                x[k] != y[k]
                for k in ("panel", "cell", "seed", "side", "rival", "opening", "kit")
            ):
                raise ValueError("Unmatched opening")
            groups.setdefault(x["cell"], {}).setdefault(x["seed"], []).append(
                score(y) - score(x)
            )
            changes += x["actions"] != y["actions"]
            gained += int(score(y) > score(x))
            lost += int(score(y) < score(x))
        rng = np.random.default_rng(3752999999)
        draws = np.zeros(20000)
        for g in groups.values():
            v = [sum(diff) for diff in g.values()]
            draws += rng.choice(v, (len(draws), len(v))).sum(axis=1)
        result[a].update(
            changedActions=changes,
            higherScore=gained,
            lowerScore=lost,
            equalScore=len(by[a]) - gained - lost,
            delta=result["v16.4"]["score"] - result[a]["score"],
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
        prior.OUT / "model.json",
        prev.OUT / "model.json",
        prev.prev.OUT / "model.json",
        parity.released.MODEL,
        ROOT / "guided/model.json",
        parity.REPO / parity.DUEL,
        *(
            ROOT / (n + ".py")
            for n in (
                "v164_bench",
                "v164_train",
                "v164_referee",
                "v163_bench",
                "v163_train",
                "v163_referee",
                "v162_bench",
                "v162_train",
                "v162_select",
                "v162_referee",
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
            g["all"]["v16.3"]["interval95"],
        )
