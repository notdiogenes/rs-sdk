"""Frozen v15 versus the v14 hunter, with matched depth and venue interventions."""

import argparse
import gzip
import json
import tempfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np

import v15_population_referee as prior
from browser_qualifier import ROOT, bt, group, read, starts

OUT = ROOT / "v15-midpoint-referee"
FIRST = 4_294_780_000
N = 8
BRANCHES = 8
DEPTHS = (6, 24, 32, 40, 48, 64, 80, 96)
VENUES = ("arena", "browser")
CONTROLS = ("variedDirect", "fixedAssistant", "variedSingle", "variedContact")
HYBRIDS = ("variedRunner", "variedHunter")
DESIGN = bt.blocks(FIRST, N, ("escape30", "escape22"))


def audit():
    models, digest = prior.audit()
    training = json.loads(
        gzip.decompress((prior.SOURCE / "starts.json.gz").read_bytes())
    )
    seeds = {r["seed"] for r in training}
    old = prior.check_seeds(seeds)
    fresh = set(starts({"depth": DESIGN}))
    prior.check_seeds(seeds | fresh)
    if (
        len(fresh) != 16
        or fresh & (old | seeds)
        or digest != read(prior.OUT / "qualification.json")["model"]
    ):
        raise ValueError("Duplicate seed or changed checkpoint")
    return models, digest


def templates(models, cell, first, n):
    fixtures = {}
    networks = {}
    for venue in VENUES:
        games, nets = prior.previous.old.prior.schedule(
            models, venue, "v14", cell, first, n, arms=("step8",)
        )
        for g in games:
            key = (g["seed"], g["side"])
            fixtures.setdefault(key, {})[venue] = g
        networks[venue] = nets
    if networks["arena"]["hunter"] != networks["browser"]["hunter"]:
        raise ValueError("Hunter mismatch")
    return fixtures, networks


def stream(seed, seat, branch):
    return ((4 * seed + seat) ^ (branch * 0x9E3779B9)) & 0xFFFFFFFF


def schedule(cache, venue, depths, cell, first, n):
    fixtures, networks = cache[cell]
    games = []
    source = (
        "browser"
        if venue in ("browser", "fixedAssistant", "variedContact")
        else "arena"
    )
    kits = "arena" if venue in ("arena", "fixedAssistant") else "browser"
    for seed, seat in product(range(first, first + n), (0, 1)):
        pair = fixtures[seed, seat]
        g = pair[source]
        loadout = pair[kits]["mixed"]
        m = dict(
            g["mixed"],
            development=True,
            defender=loadout["defender"],
            attacker=loadout["attacker"],
        )
        if venue == "variedRunner":
            m["attacker"] = pair["arena"]["mixed"]["attacker"]
        if venue == "variedHunter":
            m["defender"] = pair["arena"]["mixed"]["defender"]
        if venue == "variedSingle":
            m["allowArea"] = False
        if venue == "variedContact":
            m.pop("fleet")
        for depth, branch in product(depths, range(BRANCHES)):
            test = dict(m, curriculumDepth=depth, explore=stream(seed, seat, branch))
            games.append(
                dict(
                    g, encounter=dict(g["encounter"], recordResources=True), mixed=test
                )
            )
    return games, networks[source]


def batches():
    for venue in VENUES:
        for i in range(0, len(DEPTHS), 2):
            yield venue, DEPTHS[i : i + 2]
    for venue in CONTROLS:
        yield venue, (24, 48)

    yield from extra_batches()


def extra_batches():
    for venue in HYBRIDS:
        yield venue, (6, 24)
    for venue in CONTROLS:
        yield venue, (6,)


def simulate(scratch, cache, task):
    venue, depths = task
    with tempfile.TemporaryDirectory(dir=scratch) as tmp:
        path, games = bt.batch(
            Path(tmp),
            venue,
            DESIGN,
            lambda *args: schedule(cache, venue, depths, *args),
            2,
        )
        with gzip.open(path) as stream_in:
            rows = [
                score(venue, g, r)
                for g, r in zip(games, map(json.loads, stream_in), strict=True)
            ]
    print(venue, depths, len(rows), sum(r["escape"] for r in rows), flush=True)
    return rows


def score(venue, g, r):
    data = prior.score(g, r, "depthArena" if venue == "arena" else "depthBrowser")
    m = g["mixed"]
    a = r["sample"]["full"]
    foe = r["sample"]["rivalFull"]
    branch = next(
        i for i in range(BRANCHES) if m["explore"] == stream(g["seed"], g["side"], i)
    )
    if (
        a["targetErrors"]
        or foe["targetErrors"]
        or a.get("unconfirmed")
        or (("fleet" in m) and a["orders"] and a["contact"] < 0)
    ):
        raise ValueError("Invalid interaction")
    return dict(
        venue=venue,
        kit=group(g["seed"]),
        branch=branch,
        escape=data["away"],
        enemyCasts=foe["cast"],
        enemyAttacks=foe["attack"],
        enemyFirst=foe["firstOffense"],
        first=a["first"],
        firstOffense=a["firstOffense"],
        steps=a["v15"]["steps"],
        **{
            k: data[k]
            for k in (
                "seed",
                "side",
                "depth",
                "ticks",
                "result",
                "win",
                "ownExit",
                "logout",
                "dead",
                "timeout",
                "contact",
                "noDecisions",
                "attack",
                "cast",
                "walk",
                "digest",
                "proof",
                "path",
            )
        },
    )


def run(scratch, tasks=None):
    models, digest = audit()
    cache = {c: templates(models, c, s, n) for c, s, n in DESIGN}
    scratch.mkdir(exist_ok=True, parents=True)
    with ThreadPoolExecutor(max_workers=2) as pool:

        def evaluate(task):
            rows = simulate(scratch, cache, task)
            p = scratch / (task[0] + str(task[1][0]) + ".json.gz")
            p.write_bytes(
                gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
            )
            return rows

        return [
            r
            for batch in pool.map(evaluate, batches() if tasks is None else tasks)
            for r in batch
        ], digest


def stats(rows):
    # Compare the same opening after two draws and all eight. A timeout is
    # unresolved and a knockout never counts as a personal escape.
    openings = defaultdict(list)
    bykit = defaultdict(list)
    for r in rows:
        openings[r["seed"], r["side"]].append(r)
        bykit[r["kit"]].append(r)
    if len(openings) != 4 * N or len(rows) != 4 * N * BRANCHES:
        raise ValueError("Wrong panel size")
    for batch in openings.values():
        if sorted(r["branch"] for r in batch) != list(range(BRANCHES)):
            raise ValueError("Missing branch")
        if len({tuple(r["path"][0]) for r in batch}) != 1:
            raise ValueError("Different opening")

    def counts(block):
        return {
            k: sum(r[k] for r in block)
            for k in (
                "escape",
                "ownExit",
                "logout",
                "dead",
                "win",
                "timeout",
                "noDecisions",
                "cast",
                "enemyCasts",
                "enemyAttacks",
            )
        }

    def discovery(n):
        hits = contrast = 0
        for batch in openings.values():
            block = [r for r in batch if r["branch"] < n]
            found = any(r["escape"] for r in block)
            hits += found
            contrast += found and any(r["dead"] for r in block)
        return {"escaped": hits, "escapeAndDeath": contrast}

    first = [r["first"] for r in rows if r["first"] >= 0]
    opponent_only = sum(r["result"] == "exit" and not r["ownExit"] for r in rows)
    if sum(
        r["win"] + r["dead"] + r["timeout"] + r["escape"] for r in rows
    ) + opponent_only != len(rows):
        raise ValueError("Invalid ending")
    return dict(
        starts=len(rows),
        openings=len(openings),
        opponentOnly=opponent_only,
        **counts(rows),
        medianFirstOrder=float(np.median(first)) if first else None,
        two=discovery(2),
        eight=discovery(BRANCHES),
        trajectory=prior.snapshots(rows),
        byGroup={k: counts(v) for k, v in bykit.items()},
    )


def paired(a, b):
    """Bootstrap the change b minus a over seeds, keeping seats and branches together."""

    def index(block):
        return {(r["seed"], r["side"], r["branch"]): r for r in block}

    left, right = index(a), index(b)
    if left.keys() != right.keys() or len(left) != len(a) or len(right) != len(b):
        raise ValueError("Unmatched panels")
    rng = np.random.default_rng(235)
    strata = []
    for _, first, n in DESIGN:
        per_seed = []
        for seed in range(first, first + n):
            keys = [(seed, s, i) for s, i in product((0, 1), range(BRANCHES))]
            per_seed.append(
                np.mean([right[k]["escape"] - left[k]["escape"] for k in keys])
            )
        strata.append(rng.choice(per_seed, size=(10000, n)).mean(axis=1))
    return {
        "delta": (sum(r["escape"] for r in b) - sum(r["escape"] for r in a)) / len(a),
        "interval95": np.quantile(np.mean(strata, axis=0), [0.025, 0.975]).tolist(),
        "gained": sum(right[k]["escape"] > left[k]["escape"] for k in left),
        "lost": sum(right[k]["escape"] < left[k]["escape"] for k in left),
    }


def summarize(rows):
    groups = defaultdict(list)
    for r in rows:
        groups[r["venue"], r["depth"]].append(r)
    expected = {(venue, d) for venue, depths in batches() for d in depths}
    if set(groups) != expected:
        raise ValueError("Incomplete study")
    expected_keys = set(product(starts({"all": DESIGN}), (0, 1), range(BRANCHES)))
    anchors = {}
    for (venue, d), block in groups.items():
        if {(r["seed"], r["side"], r["branch"]) for r in block} != expected_keys:
            raise ValueError("Unmatched branch seeds")
        for r in block:
            first = r["path"][0][:7]
            if first[2] != d or first != anchors.setdefault(
                (r["seed"], r["side"], d), first
            ):
                raise ValueError("Unmatched lane")
    results = {}
    for depth in DEPTHS:
        panels = {v: stats(groups[v, d]) for v, d in sorted(expected) if d == depth}
        pairs = [VENUES]
        if depth in (6, 24, 48):
            pairs.extend(
                [
                    ("arena", "variedDirect"),
                    ("fixedAssistant", "browser"),
                    ("arena", "fixedAssistant"),
                    ("variedDirect", "variedSingle"),
                    ("variedSingle", "variedContact"),
                    ("variedContact", "browser"),
                    ("variedDirect", "browser"),
                ]
            )
        if depth in (6, 24):
            pairs.extend([("arena", "variedRunner"), ("arena", "variedHunter")])
        results[str(depth)] = {
            "panels": panels,
            "paired": {
                f"{a}/{b}": paired(groups[a, depth], groups[b, depth]) for a, b in pairs
            },
        }
    return results


def publish(rows, digest):
    results = summarize(rows)
    blob = gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    report = {
        "starts": len(rows),
        "seeds": len({r["seed"] for r in rows}),
        "branches": BRANCHES,
        "model": digest,
        "sha256": prior.previous.sha(blob),
        "depths": results,
    }
    OUT.mkdir(exist_ok=True)
    (OUT / "starts.json.gz").write_bytes(blob)
    (OUT / "qualification.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scratch", type=Path)
    args = parser.parse_args()
    publish(*run(args.scratch.resolve()))
