"""Outcome-only search over one action scorer. No opponent actions or tactic targets."""

import argparse
import gzip
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

import arena
import browser_qualifier as q
import v14_study as old
from tide_study import score
from v15_duel import run as duel

OUT = q.ROOT / "v15"
MODEL = q.ROOT / "unified/model.json"
assert (
    hashlib.sha256(MODEL.read_bytes()).hexdigest()
    == "f56fba1375c477c11f36c981f15f0cebb4c6f06c0df1f7c462ab8c8084b446e0"
)
V14 = q.read(MODEL)["weights"]
SIZE = 290
CELLS = ("escape30", "deathmatch30", "escape22", "deathmatch22")
START = 4_290_000_000


def build(cell, first, n, arms, venue, rivals=("v14",)):
    dm = cell.startswith("deathmatch")
    mode = cell[:-2]
    native = venue == "arena"
    if venue not in ("arena", "browser"):
        raise ValueError(venue)
    pool = {k: {"weights": V14} for k in arms}
    games, nets = old.schedule(
        cell, first, n, pool, "anchor" if native else "browser", rivals
    )
    nets["hunter"] = old.base(True)
    if "timed" in rivals:
        nets["timed"] = arena.round_policy(
            arena.fleet_match("timed", 50, True, dm, cell.endswith("22"))[1]["policy"],
            dm,
        )
    for g in games:
        m = g["mixed"]
        rival = g["rival"]
        weights = arms[g["candidate"]]
        if weights is not None:
            m.pop("weights")
            m.update(actor="v15", v15=weights)
        if native:
            m["arenaRelease"] = True
            g["gear"] = [dict(k, spare=4675) for k in g["gear"]]
        else:
            m.pop("session")
            m["fleet"] = q.SUPPORT[mode]
            m["defender"], m["attacker"] = q.pair(g["seed"])
        if rival in ("v14", "hunter"):
            m.update(opponent="v14", rivalWeights=V14)
            if rival == "hunter":
                m.update(hunter=True, rival=old.OPTIONS["deathmatch"])
        elif rival == "timed":
            m["opponent"] = "v13"
        elif rival not in ("v13", "reversal"):
            raise ValueError(rival)
        m["rivalBackbone"] = (
            cell + "-" + (rival if rival in ("hunter", "timed") else "v13-base")
        )
        m["safety"] = g["safety"] = 50
        m["verifyEscape"] = not dm
    return games, nets


def evaluate(folder, start, arms, num, jobs, *, duels=0):
    """Balanced mirrors with every candidate facing the same persistent field."""
    seeds = set()

    def schedule(c, s, n):
        games = []
        for venue in ("arena", "browser"):
            for offset in range(n):
                rival = (
                    "hunter" if c.startswith("escape") else "v14",
                    "v13",
                    "timed",
                    "reversal",
                )[offset % 4]
                chunk, nets = build(c, s + offset, 1, arms, venue, (rival,))
                for g in chunk:
                    m = g["mixed"]
                    # Development only. Include exact standard-book Snare supplies
                    # alongside randomized browser gear. Do not label an action.
                    if venue == "browser" and offset % 4 == 2:
                        m["defender"] = {
                            "worn": {"3": 1383},
                            "pack": [[4151, 1], [561, 3], [557, 4], [385, 2]],
                            "prayer": 70,
                            "ancient": False,
                        }
                    m["development"] = True
                games.extend(chunk)
                if offset == 0:
                    allnets = dict(nets)
                else:
                    allnets.update(nets)
        return games, allnets

    path, games = q.bt.batch(
        folder, "search", q.bt.blocks(start, num, CELLS), schedule, jobs
    )
    rows = []
    with gzip.open(path) as f:
        for g, r in zip(games, map(json.loads, f), strict=True):
            if (g["seed"], g["side"], g["candidate"], g["rival"]) != (
                r["seed"],
                r["side"],
                r["arm"],
                r["rival"],
            ):
                raise ValueError("unpaired")
            seeds.add(g["seed"])
            m = g["mixed"]
            a = r["sample"]["full"]
            if a["targetErrors"] or a.get("unconfirmed"):
                raise ValueError("dispatch error")
            win, alive, away, reward = score(r, m["verifyEscape"], 50)
            rows.append(
                dict(
                    arm=r["arm"],
                    seed=r["seed"],
                    side=r["side"],
                    rival=r["rival"],
                    venue="browser" if "fleet" in m else "arena",
                    cell=m["backbone"].split("-")[0],
                    reward=reward,
                    win=win,
                    alive=alive,
                    away=away,
                    timeout=int(r["outcome"] == "timeout"),
                    audit=a["v15"],
                )
            )
    if duels:
        for r in duel(folder / "duel", start + 5000, duels, arms):
            seeds.add(r["seed"])
            rows.append(
                dict(
                    arm=r["arm"],
                    seed=r["seed"],
                    side=r["side"],
                    rival="v14",
                    venue="browser",
                    cell="duel",
                    reward=r["win"],
                    win=r["win"],
                    alive=int(not r["dead"]),
                    away=0,
                    timeout=r["timeout"],
                    audit=r["v15"],
                )
            )
    return sorted(seeds), rows


def summarize(rows):
    buckets = defaultdict(list)
    actions = Counter()
    for r in rows:
        mode = "escape" if r["cell"].startswith("escape") else "deathmatch"
        buckets[r["venue"] + "-" + mode + "-" + str(r["side"])].append(r["reward"])
        actions.update(r["audit"]["counts"])
    means = {k: float(np.mean(v)) for k, v in buckets.items()}
    # Penalize collapse on one side/venue without rewarding any particular action.
    quality = float(0.8 * np.mean(list(means.values())) + 0.2 * min(means.values()))
    return dict(
        fitness=quality,
        bySeat=means,
        actions=dict(actions),
        starts=len(rows),
        timeouts=sum(r["timeout"] for r in rows),
        opportunities=sum(r["audit"]["adjacentSnare"] for r in rows),
        snare=sum(r["audit"]["selectedSnare"] for r in rows),
    )


def train(folder, jobs):
    rng = np.random.default_rng(151501)
    mu = np.zeros(SIZE)
    elites = []
    stages = []
    used = set()
    receipts = []
    for gen in range(6):
        validate = gen == 5
        pool = elites[:]
        if not validate:
            while len(pool) < 10:
                parent = (
                    mu
                    if len(pool) % 2 == 0 or not elites
                    else elites[len(pool) % len(elites)]
                )
                pool.append(parent + rng.normal(size=SIZE) * (0.78**gen))
        arms = {f"g{gen}p{i}": v.round(6).tolist() for i, v in enumerate(pool)}
        seeds, rows = evaluate(
            folder / f"g{gen}",
            START + 10000 * (1 + gen),
            arms,
            12 if validate else 4,
            jobs,
            duels=16 if validate else 4,
        )
        assert not used.intersection(seeds)
        used.update(seeds)
        receipts.extend(rows)
        stats = {k: summarize([r for r in rows if r["arm"] == k]) for k in arms}
        ranked = sorted(arms, key=lambda k: stats[k]["fitness"], reverse=True)
        print("generation", gen, ranked[0], stats[ranked[0]], flush=True)
        elites = [np.array(arms[k]) for k in ranked[:3]]
        mu = np.mean(elites, axis=0)
        stages.append(dict(best=ranked[0], stats=stats, population=arms))
        (folder / f"g{gen}/stage.json").write_text(json.dumps(stages[-1]))
    OUT.mkdir(exist_ok=True)
    model = dict(schema="v15-independent-v1", weights=arms[ranked[0]])
    (OUT / "model.json").write_text(json.dumps(model, indent=2) + "\n")
    (OUT / "training.json").write_text(
        json.dumps(
            dict(starts=len(receipts), seeds=sorted(used), stages=stages), indent=2
        )
        + "\n"
    )
    (OUT / "training.jsonl.gz").write_bytes(
        gzip.compress("".join(json.dumps(r) + "\n" for r in receipts).encode(), mtime=0)
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--jobs", type=int, default=2)
    a = p.parse_args()
    train(a.folder, a.jobs)
