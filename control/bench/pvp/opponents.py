"""Matched pooled selection with one or four exploratory opponents per generation."""

from pathlib import Path
from unittest.mock import patch

import research as r

a, w = r.a, r.w
ARMS = ("single", "rotation")
SUFFIX = "-opponents-chains"


def run(root, source, plan, workers, size, stop):
    # Each elastic study has its own process. Reuse the frozen runner's audit,
    # checkpoint screen and independent qualification without changing its hash.
    plan = dict(plan, opponentRunner=w.sim.P.sha(Path(__file__)))
    with patch.object(r, "chains", chains):
        return r.run(root, source, plan, workers, size, stop)


def schedule(design, arm):
    if arm not in ARMS or len(design) != 8 or any(b[3] != 8 for b in design):
        raise ValueError("Expected 64 balanced openings")
    if [b[1] for b in design] != ["escape22"] * 4 + ["escape30"] * 4:
        raise ValueError("Expected four blocks per level")
    # One block at each depth per exploratory opponent, both seats and kits.
    return {
        str(b[2]): (i % 4 if arm == "rotation" else 0) for i, b in enumerate(design)
    }


def assign(history, block):
    """Resolve a whole saved block before any compact worker splits it."""
    if "rotation" not in history:
        return history
    slot = history["rotation"][str(block[2])]
    n = history["count"]
    return dict(history, pairs=[(i, k) for i in range(n) for k in (n, n + 1 + slot)])


def panel(folder, design, pool, opponents, rotation, held, workers, stop):
    n = len(pool)
    params = {
        "rotation": rotation,
        "count": n,
        "held": held,
        "threshold": 2**32,
        "direct": [],
    }
    cached = a.load_stage(folder)
    if cached and len(cached["records"]) != len(design):
        raise ValueError("Incomplete opponent panel")
    a.simulate(folder, design, pool + opponents, params, workers, stop=stop)
    rows = []
    for block in design:
        _, cell, start, length = block
        pairs = assign(params, block)["pairs"]
        expected = {
            (s, d, i, k)
            for s in range(start, start + length)
            for d in (0, 1)
            for i, k in pairs
        }
        for row in a.train.read(a.destination(folder, block)):
            expected.remove(tuple(row[k] for k in ("seed", "side", "trial", "rival")))
            if (
                row["level"] != int(cell[-2:])
                or not sum(row["intent"])
                or not sum(row["opponentIntent"])
            ):
                raise ValueError("Invalid opponent receipt")
            rows.append(row)
        if expected:
            raise ValueError("Missing opponent receipt")
    return rows


def effects(rows, scores):
    # Keep the real opponent IDs for matchup diagnostics. The common paired
    # screen groups exploratory opponents together only for the seed-level SE.
    n = len(scores)
    grouped = [dict(row, rival=min(row["rival"], n + 1)) for row in rows]
    out = r.comparisons(grouped, scores, (n, n + 1))
    for item in out:
        item["byOpponent"] = {
            k: sum(
                (1 if x["trial"] else -1) * w.ref.VALUE[x["end"]]
                for x in rows
                if x["trial"] in (0, item["index"]) and x["rival"] == k
            )
            for k in sorted({x["rival"] for x in rows})
        }
    return out


def chains(root, champion, plan, training, workers, stop, report, begin):
    mode = plan["preset"].removesuffix(SUFFIX)
    if mode not in ("combat", "intent", "joint"):
        raise ValueError("Unknown proposal family")
    current = dict.fromkeys(ARMS, champion)
    history = [champion]
    report.update(checkpoints=[], branches=[], panelLimit=4 * len(training))
    for j, design in enumerate(training):
        seed = design[0][2]
        opponents = [champion] + [
            w.population(champion, seed + 10000000 + k, j, len(training))[1]
            for k in range(4)
        ]
        digests = [a.checkpoint_id(p) for p in opponents]
        if len(set(digests)) != 5:
            raise ValueError("Duplicate opponent")
        decisions = {}
        for arm in ARMS:
            parent = current[arm]
            pool = (
                w.population(parent, seed, j, len(training))
                if mode == "joint"
                else list(
                    r.proposals(parent, seed, j, dict(plan, preset=mode)).values()
                )
            )
            rotation = schedule(design, arm)
            panels = []
            for held in (False, True):
                folder = root / f"round-{len(report['rounds']) + 1:02d}"
                equipment = "diverse" if held else "practice"
                report.update(generation=j + 1, branch=arm, equipment=equipment)
                begin("practice", folder)
                rows = panel(
                    folder, design, pool, opponents, rotation, held, workers, stop
                )
                scores = w.board(rows, len(pool))
                result = {
                    "generation": j + 1,
                    "branch": arm,
                    "equipment": equipment,
                    "parent": a.checkpoint_id(parent),
                    "games": len(rows),
                    "ticks": sum(row["ticks"] for row in rows),
                    "scores": scores,
                    "effects": effects(rows, scores),
                    "policyDigests": [a.checkpoint_id(p) for p in pool],
                    "rivalDigests": digests,
                    "exploratorySlotByBlock": rotation,
                    "winner": w.ranking(scores, range(len(pool))),
                }
                w.finish(folder, result.copy())
                report["rounds"].append(result)
                panels.append(scores)
            best = r.chain_choice("pooled", *panels)
            winner = current[arm] = pool[best]
            w.frozen(root / f"chain-{arm}-{j + 1:02d}.json", winner)
            last = len(report["rounds"])
            decisions[arm] = {
                "parent": a.checkpoint_id(parent),
                "policy": a.checkpoint_id(winner),
                "winner": best,
                "panels": [last - 1, last],
                "deltas": [s[best]["points"] - s[0]["points"] for s in panels],
            }
            if j + 1 in (2, 4, len(training)):
                if winner not in history:
                    history.append(winner)
                report["checkpoints"].append(
                    {"generation": j + 1, "rule": arm, "index": history.index(winner)}
                )
        report["branches"].append(decisions)
        a.write(root / "review.json", report)
    report["practiceComplete"] = True
    return history
