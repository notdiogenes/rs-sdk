"""Frozen Escape qualification and a paired Red versus Blue duel."""

import argparse
import gzip
import json
from collections import defaultdict
from dataclasses import replace
from itertools import product
from pathlib import Path

import numpy as np

import zero_prayer_referee as prayer
import zero_replay_referee as replay
from zero_replay_referee import prior, read, seeds, z
from zero_transfer_referee import RIVALS, bt, budget, common, ix, ref, release, stage

BASE = z.BASE.parent / "zero-escape"
CELLS = ("escape30", "escape22")
DESIGN = [bt.blocks(3_780_000_000 + 500 * b, 256, CELLS) for b in range(2)]
ARMS = ("timed", "red", "blue")
PAIRS = (("timed", "red"), ("timed", "blue"), ("blue", "red"))
DRAWS = 50_000
TAIL = 0.05 / 14


def check_split(design):
    held = seeds(design)
    if (
        len(held) != 1024
        or any(n != 256 for g in design for _, _, n in g)
        or any(
            3_683_000_000 <= s < 3_687_000_000
            or 3_720_000_000 <= s < 3_750_000_000
            or 3_760_000_000 <= s < 3_780_000_000
            or 3_781_000_000 <= s < 3_785_000_000
            or 3_900_000_000 <= s < 3_951_000_000
            for s in held
        )
    ):
        raise ValueError("Duplicate seeds or development overlap")
    for name in (
        "zero",
        "zero-followup",
        "zero-prayer",
        "zero-systems",
        "zero-budget",
        "zero-population",
        "zero-specialist",
        "zero-transfer",
        "zero-replay",
    ):
        folder = z.BASE.parent / name / "referee"
        for path in (folder / "study.json", *folder.glob("*/study.json")):
            if held & seeds(read(path)["blocks"]):
                raise ValueError(f"Prior Referee seeds from {name}")
    for group in design:
        for cell in group:
            prayer.check_split([[cell]])
    prior.check_development(held, prior.BASE)
    replay.check_development(held, replay.BASE)
    return held


def freeze():
    models = {"timed": z.TIMED, **replay.freeze_stage("league", replay.BASE)[0]}
    frozen = read(replay.BASE / "referee" / "study.json")
    hashes = {k: z.digest(v) for k, v in models.items()}
    if (
        hashes != {k: frozen["actors"][k] for k in ARMS}
        or frozen["opponents"] != prior.RIVAL_HASHES
        or any(m["deathmatch"] != z.TIMED["deathmatch"] for m in models.values())
    ):
        raise ValueError("Changed replay identity or Deathmatch controller")
    return models, hashes


def schedule(models, cell, first, count):
    games, nets = prior.schedule(models, None, cell, first, count)
    for g in list(games):
        if g["candidate"] == "red" and g["rival"] == "timed":
            study = dict(g["encounter"], rivalPolicy=models["blue"]["escape"])
            games.append(dict(g, rival="blue", encounter=study))
    return games, nets


def collect(path, games, block):
    rows = prior.collect(path, games, block)
    with gzip.open(path) as src:
        for r, raw in zip(rows, map(json.loads, src), strict=True):
            r["oppCovered"] = ref.release.trial.coverage(dict(raw, side=1 - r["side"]))
    return rows


def play(folder, jobs, b, cell, models, hashes):
    spec = next(s for s in DESIGN[b] if s[0] == cell)
    path = folder / str(b) / cell
    path.mkdir(parents=True, exist_ok=True)
    budget.seal(path / "frozen.json", (json.dumps(hashes, indent=2) + "\n").encode())
    archive, receipt = path / "starts.csv.gz", path / "starts.sha256"
    if not (archive.exists() and receipt.exists()):
        args = bt.batch(path, cell, [spec], lambda *a: schedule(models, *a), jobs)
        rows = collect(*args, b)
        if freeze()[1] != hashes:
            raise ValueError("Controller changed during qualification")
        check(rows, [[spec]], b)
        data = common.csv_bytes(rows)
        budget.seal(archive, gzip.compress(data, mtime=0))
        budget.seal(receipt, ref.digest(data).encode())
    rows = common.read(path)
    check(rows, [[spec]], b)
    budget.seal(receipt, ref.digest(common.csv_bytes(rows)).encode())
    print(b, cell, len(rows), "sealed starts", flush=True)
    return rows


def check(rows, design=DESIGN, offset=0):
    # Historical combat validation is shared. Only the paired duel adds a new rival.
    if offset:
        design = [[]] * offset + design
    regular = [r for r in rows if r["rival"] != "blue"]
    prior.check(regular, ARMS, replace(replay.STUDY, design=design))
    expected = []
    for b, group in enumerate(design):
        for cell, first, n in group:
            group_design = [[]] * b + [[(cell, first, n)]]
            expected.extend(prior.fixtures(ARMS, replace(replay.STUDY, design=group_design)))
            expected.extend(
                (b, cell, s, "red", i, "blue") for s, i in product(range(first, first + n), (0, 1))
            )
    for r, k in zip(rows, expected, strict=True):
        if prior.key(r) != k or not 0 <= r["oppCovered"] <= r["ticks"]:
            raise ValueError("Unexpected start or cooldown")
        if r["rival"] == "blue" and (
            not 0 < r["ticks"] <= 3000
            or r["steps"] != 0
            or r["swapped"] != -1
            or r["result"] not in ("ko", "draw", "exit", "timeout")
            or any(r[k] not in (0, 1) for k in ("win", "dead", "mutual"))
            or r["win"] + r["dead"] != int(r["result"] == "ko")
            or r["mutual"] > r["dead"]
            or r["utility"] != 5 * r["win"] + 4 * (1 - r["dead"])
            or r["taken"] != r["oppDamage"]
            or not 0 <= r["covered"] <= r["ticks"]
            or not 0 <= r["holds"] <= r["accurate"] <= r["casts"]
            or not 0 <= r["oppHolds"] <= r["oppAccurate"] <= r["oppCasts"]
            or r["stock"] != r["endHP"] - r["rivalHP"] + 20 * (r["enemyMeals"] - r["meals"])
        ):
            raise ValueError("Invalid Red versus Blue outcome")


def blue_win(r):
    return r["dead"] - r["mutual"]


def opponent(row):
    """The other view of a single duel, never another independent start."""
    win = blue_win(row)
    dead = row["win"] + row["mutual"]
    result = dict(
        row,
        arm="blue",
        rival="red",
        side=1 - row["side"],
        win=win,
        dead=dead,
        utility=5 * win + 4 * (1 - dead),
        taken=row["damage"],
        stock=-row["stock"],
    )
    fields = [
        (k, "opp" + k.title())
        for k in ("damage", "casts", "accurate", "holds", "held", "protected", "melee", "landed", "sheltered")
    ]
    for a, b in [
        *fields,
        ("ownExit", "enemyExit"),
        ("meals", "enemyMeals"),
        ("endHP", "rivalHP"),
        ("endPrayer", "rivalPrayer"),
        ("lateDealt", "lateTaken"),
        ("covered", "oppCovered"),
    ]:
        result[a], result[b] = row[b], row[a]
    return result


PANELS = {"all": RIVALS, "distinct": ("timed", "interceptor")}
CONTRASTS = tuple((p, a, b) for p in PANELS for a, b in PAIRS) + (("duel", "blue", "red"),)


def family(rows):
    """Use the same whole-seed draws for all seven comparisons."""
    grouped = defaultdict(lambda: defaultdict(dict))
    for r in rows:
        g = grouped[r["cell"], r["block"]][r["seed"]]
        key = r["arm"], r["rival"], r["side"]
        if key in g:
            raise ValueError("Duplicated member of seed cluster")
        g[key] = r
    if len(grouped) != 4:
        raise ValueError("Missing stratum")
    rng = np.random.default_rng(235)
    totals = np.zeros((DRAWS + 1, len(CONTRASTS)), dtype=np.int64)
    for _, group in sorted(grouped.items()):
        if len(group) != 256:
            raise ValueError("Wrong seed count")
        values = []
        for seed, g in sorted(group.items()):
            if len(g) != 20:
                raise ValueError("Missing release or seat")
            deltas = []
            for panel, foes in PANELS.items():
                scores = {a: sum(g[a, r, i]["utility"] for r, i in product(foes, (0, 1))) for a in ARMS}
                deltas.extend(scores[b] - scores[a] for a, b in PAIRS)
            duel = [g["red", "blue", i] for i in (0, 1)]
            deltas.append(sum(r["win"] - blue_win(r) for r in duel))
            values.append(deltas)
        counts = np.asarray(values, dtype=np.int64)
        totals[0] += counts.sum(axis=0)
        for start in range(1, DRAWS + 1, 1000):
            draw = totals[start : start + 1000]
            draw += counts[rng.integers(len(group), size=(len(draw), len(group)))].sum(axis=1)
    n = len(seeds(DESIGN))
    for col, (panel, a, b) in enumerate(CONTRASTS):
        duel = panel == "duel"
        starts = n * 2 * (1 if duel else len(PANELS[panel]))
        delta = totals[:, col] * (100 if duel else 0.2) / starts
        lo, hi = np.quantile(delta[1:], [TAIL, 1 - TAIL])
        yield {
            "panel": panel,
            "metric": "winPP" if duel else "score",
            "candidate": b,
            "reference": a,
            "seeds": n,
            "startsPerStage": starts,
            "change": round(float(delta[0]), 7),
            "low": round(float(lo), 7),
            "high": round(float(hi), 7),
        }


def tables(rows):
    scores, changes = [], []
    for block, cell in product(("both", 0, 1), ("escape", *CELLS)):
        subset = [
            dict(r, cell=f"{r['cell']}-{r['block']}")
            for r in rows
            if (block == "both" or block == r["block"]) and r["cell"].startswith(cell)
        ]
        for panel, foes in {**PANELS, **{k: (k,) for k in RIVALS}, "duel": ("blue",)}.items():
            label = {"block": block, "cell": cell, "panel": panel}
            if panel == "duel":
                red = [r for r in subset if r["rival"] == "blue"]
                groups = {"red": red, "blue": [opponent(r) for r in red]}
            else:
                groups = {a: [r for r in subset if r["arm"] == a and r["rival"] in foes] for a in ARMS}
            for name, part in groups.items():
                scores.append(dict(**label, stage=name, **stage.score(part)))
            if panel == "duel":
                # Match the opposite perspective to the original seat in the same physical fight.
                baseline = [dict(r, rival="blue", side=1 - r["side"]) for r in groups["blue"]]
                changes.append(
                    dict(
                        **label,
                        candidate="red",
                        reference="blue",
                        **prior.paired(groups["red"], baseline, False),
                    )
                )
            else:
                for a, b in PAIRS:
                    changes.append(
                        dict(**label, candidate=b, reference=a, **prior.paired(groups[b], groups[a], False))
                    )
    adjusted = list(family(rows))
    lookup = {
        (r["panel"], r["candidate"], r["reference"]): r
        for r in changes
        if r["block"] == "both" and r["cell"] == "escape"
    }
    for r in adjusted:
        raw = lookup[r["panel"], r["candidate"], r["reference"]]
        if abs(r["change"] - raw["winPP" if r["metric"] == "winPP" else "scoreChange"]) > 0.000051:
            raise ValueError("Inconsistent paired estimate")
    return {"scores": scores, "paired": changes, "family": adjusted}


def decision(rows, adjusted):
    verdict = {}
    no_timeout = all(r["result"] != "timeout" for r in rows)
    for name in ("red", "blue"):
        lower = {
            r["panel"]: r["low"] for r in adjusted if r["candidate"] == name and r["reference"] == "timed"
        }
        wins = {foe: sum(r["win"] for r in rows if r["arm"] == name and r["rival"] == foe) for foe in RIVALS}
        majority = all(2 * wins[foe] > 2048 for foe in RIVALS)
        improved = all(lower[p] > 0 for p in PANELS)
        verdict[name] = {
            "wins": wins,
            "majority": majority,
            "lower": lower,
            "improved": improved,
            "noTimeout": no_timeout,
            "passed": majority and improved and no_timeout,
        }
    return verdict


def report(base=BASE, folder=None, jobs=1):
    check_split(DESIGN)
    models, hashes = freeze()
    dest = base / "arena"
    if folder:
        rows = []
        for b, group in enumerate(DESIGN):
            for cell, _, _ in group:
                rows.extend(play(folder, jobs, b, cell, models, hashes))
    else:
        rows = common.read(dest)
    check(rows)
    results = tables(rows)
    data = common.csv_bytes(rows)
    verdict = decision(rows, results["family"])
    duel = [r for r in rows if r["rival"] == "blue"]
    summary = {
        "safety": 50,
        "actors": hashes,
        "opponents": prior.RIVAL_HASHES,
        "deathmatch": z.digest(z.TIMED["deathmatch"]),
        "blocks": DESIGN,
        "seeds": len(seeds(DESIGN)),
        "starts": len(rows),
        "releaseStarts": len(rows) - len(duel),
        "startsPerOpponent": 2048,
        "ticks": sum(r["ticks"] for r in rows),
        "timeouts": sum(r["result"] == "timeout" for r in rows),
        "startsSHA256": ref.digest(data),
        "headToHead": {
            "starts": len(duel),
            "red": sum(r["win"] for r in duel),
            "blue": sum(blue_win(r) for r in duel),
            "mutual": sum(r["mutual"] for r in duel),
            "draws": sum(r["result"] == "draw" for r in duel),
            "exits": sum(r["result"] == "exit" for r in duel),
        },
        "panels": PANELS,
        "score": "Win + 0.8 survival. The distinct panel gives the identical Escape policies of v12 and v11 one joint vote.",
        "intervals": "Pointwise 95%, 5000 whole-seed draws within level and block. The duel uses both perspectives of the same starts.",
        "family": {
            "draws": DRAWS,
            "comparisons": len(CONTRASTS),
            "quantiles": [TAIL, 1 - TAIL],
            "method": "95% Bonferroni paired whole-seed intervals within level and block, carrying both seats, all releases, actors and the duel together.",
        },
        "decisions": verdict,
        "arenaPassed": [name for name, v in verdict.items() if v["passed"]],
    }
    if folder:
        dest.mkdir(parents=True, exist_ok=True)
        budget.seal(dest / "starts.csv.gz", gzip.compress(data, mtime=0))
    elif gzip.decompress((dest / "starts.csv.gz").read_bytes()) != data:
        raise ValueError("Archived starts changed")
    files = {name + ".csv": common.csv_bytes(table) for name, table in results.items()}
    files["qualification.json"] = (json.dumps(summary, indent=2) + "\n").encode()
    for name, contents in files.items():
        if folder:
            budget.seal(dest / name, contents)
        else:
            ix.write_or_check(dest / name, contents, False)
    return summary


HISTORY = {
    "field": bt.blocks(3_781_000_000, 32, CELLS),
    "direct": bt.blocks(3_782_000_000, 128, CELLS),
    "south": bt.blocks(3_783_000_000, 16, CELLS),
}


def history_decision(scores, rows):
    """Apply the historical interceptor thresholds only to the two Escape cells."""
    table = {(r["cell"], r["panel"], r["arm"]): r for r in scores if r["rival"] == "all"}
    gates = {}
    for cell in CELLS:
        candidate = table[cell, "field", "timed"]
        direct = table[cell, "direct", "timed"]
        gates[cell] = {
            "target": candidate["dps"] > ix.go.TARGET,
            "score": candidate["score"] >= table[cell, "field", "v9"]["score"] - 0.02,
            "majority": 2 * direct["wins"] > direct["starts"],
            "runners": table[cell, "south", "timed"]["rivalExits"] < table[cell, "south", "v9"]["rivalExits"],
            "noTimeout": not any(r["result"] == "timeout" for r in rows if r["cell"] == cell),
        }
    return {"cells": gates, "passed": all(all(checks.values()) for checks in gates.values())}


def audit_history(base=BASE, write=False):
    models, hashes = freeze()
    hist = base / "history"
    used = seeds(HISTORY.values())
    if len(used) != 352 or used & seeds(DESIGN):
        raise ValueError("Incorrect historical panel")
    controls, decisions, panels, actors = {}, {}, {}, {}
    count = ticks = timeouts = casts = 0
    for name in ("red", "blue"):
        actors[name] = hashes[name]
        records = []
        tables = {"scores": [], "differences": [], "paired": []}
        for panel in HISTORY:
            rows = common.read(hist / name, panel + ".csv.gz")
            release.check(rows, panel, panels=HISTORY, candidate=models[name])
            records.extend(rows)
            baseline = [r for r in rows if r["arm"] == "v9"]
            if panel in controls:
                if controls[panel] != baseline:
                    raise ValueError("Mismatched v9 controls")
                unique = [r for r in rows if r["arm"] != "v9"]
            else:
                controls[panel] = baseline
                panels[panel] = {"startsPerPolicy": len(baseline), "sharedV9": z.digest(baseline)}
                unique = rows
            count += len(unique)
            ticks += sum(r["ticks"] for r in unique)
            timeouts += sum(r["result"] == "timeout" for r in unique)
            casts += sum(r["ancientRolls"] for r in unique)
            for key, table in release.trial.tables(
                rows, {"timed": models[name]}, groups_for=release.groups
            ).items():
                tables[key].extend(table)
        for key, table in tables.items():
            ix.write_or_check(hist / name / (key + ".csv"), common.csv_bytes(table), False)
        decisions[name] = history_decision(tables["scores"], records)
    rebuilt = {
        "actors": actors,
        "targetDps": ix.go.TARGET,
        "seeds": len(used),
        "panels": panels,
        "starts": count,
        "ticks": ticks,
        "timeouts": timeouts,
        "ancientRolls": casts,
        "decisions": decisions,
    }
    if rebuilt != read(hist / "qualification.json"):
        raise ValueError("Independent historical audit disagrees with the supplied qualification")
    path = base / "arena" / "history-audit.json"
    data = (json.dumps(rebuilt, indent=2) + "\n").encode()
    if write:
        path.parent.mkdir(parents=True, exist_ok=True)
        budget.seal(path, data)
    else:
        ix.write_or_check(path, data, False)
    return rebuilt


def verify(base=BASE):
    result = report(base)
    if (base / "arena" / "history-audit.json").is_file():
        audit_history(base)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path, help="Run or resume local fixtures here. Omit to verify.")
    parser.add_argument(
        "--output", type=Path, default=BASE, help="Study directory containing arena/ and history/"
    )
    parser.add_argument("--jobs", type=int, choices=range(1, 6), default=3)
    parser.add_argument(
        "--audit-history", action="store_true", help="Also audit the historical Escape gates."
    )
    args = parser.parse_args()
    base = args.output.resolve()
    if args.run or args.audit_history:
        result = report(base, args.run.resolve() if args.run else None, args.jobs)
        if args.audit_history:
            audit_history(base, True)
    else:
        result = verify(base)
    print(result["starts"], result["ticks"], result["timeouts"], result["arenaPassed"])
