"""Independent held-out evaluation of the frozen v14 candidate. No weight selection."""

import argparse
import gzip
import hashlib
import json
from collections import defaultdict
from itertools import product
from pathlib import Path

import numpy as np

import combat_model
import full_referee as full
import ice_pursuit_v13 as ice
import loadouts
from full_referee import bt, common

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "v14" / "referee"
MODEL = OUT.parent / "model.json"
RIVALS = ("v13", "reversal")
ARMS = ("v14", *RIVALS)
MODES = ("escape", "deathmatch")
CONTEXTS = ("anchor", "arena", "browser")
START = 3_870_000_000
N = 32
DESIGN = {ctx: bt.blocks(START + i * 64, N) for i, ctx in enumerate(CONTEXTS)}
DRAWS = 50_000
TAIL = 0.05 / (2 * len(CONTEXTS) * len(MODES) * len(RIVALS))


def digest(obj):
    return hashlib.sha256(
        json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    ).hexdigest()


def read(path):
    return json.loads(path.read_text())


def starts(design):
    return [seed for blocks in design.values() for _, begin, n in blocks for seed in range(begin, begin + n)]


def audit():
    """Check all twelve holdouts against historical fixtures and the reserved v14 development range."""
    import ice_pursuit_v13_parity as paired
    import zero_escape_history as history
    import zero_escape_referee as qualified

    used = set(starts(DESIGN))
    # The prior release's seed audit covers 256 seeds per block. Use the
    # enclosing superset and score only the three disjoint 32-seed slices.
    envelope = qualified.check_split([bt.blocks(START, 256)])
    previous = qualified.seeds(qualified.DESIGN + [paired.DESIGN, *history.PANELS.values()])
    if (
        len(used) != 384
        or not used < envelope
        or previous & used
        or any(3_810_000_000 <= seed < 3_820_000_000 for seed in used)
    ):
        raise ValueError("Duplicate or development seed in Referee panel")
    history.legacy.audit(
        [
            history.close.FIT,
            history.close.VALID,
            *history.close.PANELS.values(),
            *history.PANELS.values(),
            *DESIGN.values(),
        ]
    )
    return used


def development():
    """Check every training and selection ledger before using any test fixture."""
    used = set()
    trace = read(MODEL.with_name("training.json"))
    for stage, entry in [(f"g{i}", g) for i, g in enumerate(trace)] + [
        ("validation", read(MODEL.with_name("validation.json")))
    ]:
        with gzip.open(MODEL.with_name(stage + ".json.gz")) as stream:
            data = json.load(stream)
        seeds = {r["seed"] for r in data}
        for arm, score in entry["scores"].items():
            run = [r for r in data if r["arm"] == arm]
            if (
                len(run) * len(entry["models"]) != entry["fights"]
                or round(sum(r["score"] for r in run) / len(run), 8) != score
            ):
                raise ValueError("Inconsistent development score")
        if (
            len(data) != entry["fights"]
            or used & seeds
            or any(not 3_810_000_000 <= s < 3_820_000_000 for s in seeds)
            or len(seeds) != entry["perCell"] * 12
        ):
            raise ValueError("Invalid or overlapping development starts")
        used.update(seeds)
    if used & set(starts(DESIGN)):
        raise ValueError("Test seed in development")
    return used


def frozen():
    import build_ice_pursuit_v13 as builder

    candidate = read(MODEL)
    v13 = hashlib.sha256(ice.MODEL.read_bytes()).hexdigest()
    reversal = hashlib.sha256(combat_model.TARGET.read_bytes()).hexdigest()
    if (
        v13 != "c0bcadec198baa0f7a52506ec5b86fb614104acfa5546b2cb5f3b19dc06f6d2f"
        or reversal != "30b174b9d5ec38009f370abde8a0567211d67ca1bc0f76caad13540712f9b958"
        or any(ice.policy(dm) != builder.reference(dm) for dm in (False, True))
        or combat_model.TARGET.read_text() != combat_model.build()
    ):
        raise ValueError("Reference policy differs from released controller")
    if (
        candidate.get("schema") != "cross-kit-v1"
        or len(candidate["weights"]) != 59
        or not np.isfinite(candidate["weights"]).all()
    ):
        raise ValueError("Invalid frozen candidate")
    valid = read(MODEL.with_name("validation.json"))
    winner = max(valid["scores"], key=valid["scores"].get)
    if (
        candidate["baseSHA256"] != v13
        or candidate["selected"] != winner
        or valid["models"][winner]["weights"] != candidate["weights"]
    ):
        raise ValueError("Candidate differs from the validation winner")
    ids = {"v14": hashlib.sha256(MODEL.read_bytes()).hexdigest(), "v13": v13, "reversal": reversal}
    development()
    return {"v14": candidate, "v13": None, "reversal": None}, ids


def native(kit, arm):
    expected = {
        385: 2,
        4675 if arm != "reversal" else 2415: 1,
        3387: 1,
        4093: 1,
        565: 400,
        560: 800,
        555: 1200,
    }
    if (
        not kit["ancient"]
        or kit["prayer"] != 70
        or kit["worn"] != loadouts.GOONDELF["worn"]
        or len(kit["pack"]) != len(expected)
        or dict(kit["pack"]) != expected
    ):
        raise ValueError("Native Goondelf kit changed")


def check_games(games, ctx, cell, first, count, models):
    table = full.test_arms()["learned"][cell[:-2]]
    expected = set(product(range(first, first + count), (0, 1), RIVALS, ARMS))
    fixtures = {}
    browser = ctx == "browser"
    for g in games:
        seed, side, rival, arm = g["seed"], g["side"], g["rival"], g["candidate"]
        key = (seed, side, rival, arm)
        if key not in expected:
            raise ValueError("Duplicate or unexpected Referee start")
        expected.remove(key)
        m = g["mixed"]
        kit, attacker = m["defender"], m["attacker"]
        if (
            g["safety"] != 50
            or not g["encounter"]["recordResources"]
            or any(
                k["studyLevel"] != int(cell[-2:]) or k["deathmatch"] != cell.startswith("deathmatch")
                for k in g["gear"]
            )
            or m["backbone"] != cell + "-v13-base"
            or m["policy"] != table
            or m["rival"] != table
            or any(m.get(k) for k in ("support", "fleet", "forceTranslation", "pairedHit", "verifyEscape"))
            or (browser and m.get("session") != {"escapeModel": full.SUPPORT[cell[:-2]]})
            or m["actor"] != arm
            or m["opponent"] != rival
            or m.get("weights") != (models[arm]["weights"] if arm == "v14" else None)
            or m["simultaneous"] == browser
            or m["allowArea"] == browser
            or ("session" in m) != browser
        ):
            raise ValueError("Wrong model, level, mode or authorization context")
        if ctx == "anchor":
            native(kit, arm)
            native(attacker, rival)
        # Same defender, opponent, mode and authorization on each paired start.
        # Reversal has its own historical spare only on the native panel.
        fixture = {k: v for k, v in m.items() if k not in ("actor", "weights", "defender")}
        if ctx != "anchor":
            fixture["defender"] = kit
        if fixtures.setdefault(key[:3], fixture) != fixture:
            raise ValueError("Paired fixture changed across arms")
    if expected:
        raise ValueError("Missing Referee starts")


def schedule(ctx, models, cell, first, count):
    from v14_study import schedule as make

    games, nets = make(cell, first, count, models, ctx, opponents=RIVALS)
    if nets["v13-base"] != ice.policy(cell.startswith("deathmatch")):
        raise ValueError("v13 backbone mismatch")
    check_games(games, ctx, cell, first, count, models)
    return games, nets


def collect(path, games, ctx, kits):
    # Reuse the existing independent finish, frame alignment and HP checks.
    with gzip.open(path) as src:
        yield from measured(games, full.records(path, games, ctx), map(json.loads, src), ctx, kits)


def measured(games, records, raw, ctx, kits):
    for game, row, obs in zip(games, records, raw, strict=True):
        rolls = [r for r in obs["rolls"] if r["side"] == row["side"]]
        row["entangle"] = sum(r["style"] == "bind" and r["max"] == 5 for r in rolls)
        row["barrage"] = sum(r["style"] == "barrage" for r in rolls)
        row["blitz"] = sum(r["style"] == "blitz" for r in rolls)
        m = game["mixed"]
        for key in ("defender", "attacker"):
            kit = m[key]
            name = digest(kit)
            kits[name] = kit
            row[key] = name
        row["book"] = "ancient" if m["defender"]["ancient"] else "standard"
        if (
            (row["book"] == "standard" and (row["barrage"] or row["blitz"]))
            or (row["book"] == "ancient" and row["entangle"])
            or (ctx == "browser" and row["barrage"])
        ):
            raise ValueError("Illegal spell in roll log")
        row["premature"] = int(
            ctx == "browser" and row["first"] >= 0 and (row["contact"] < 0 or row["first"] < row["contact"])
        )
        row["noContact"] = int(ctx == "browser" and row["contact"] < 0)
        row["violations"] = row["targetErrors"] + row["premature"] + (row["skull"] if ctx == "browser" else 0)
        yield row


def key(row):
    return tuple(row[k] for k in ("panel", "cell", "seed", "side", "rival", "arm"))


def validate(rows, kits, models):
    expected = set()
    actual = {key(row): row for row in rows}
    if len(actual) != len(rows):
        raise ValueError("Duplicate Referee record")
    for ctx, blocks in DESIGN.items():
        for cell, first, n in blocks:
            games, _ = schedule(ctx, models, cell, first, n)
            for g in games:
                identity = (ctx, cell, g["seed"], g["side"], g["rival"], g["candidate"])
                expected.add(identity)
                r = actual[identity]
                for k in ("defender", "attacker"):
                    if r[k] != digest(g["mixed"][k]) or kits[r[k]] != g["mixed"][k]:
                        raise ValueError("Unpaired equipment")
                if (
                    r["book"] != ("ancient" if kits[r["defender"]]["ancient"] else "standard")
                    or r["result"] not in ("ko", "draw", "exit", "timeout")
                    or r["utility"] != 5 * r["win"] + 4 * int(cell.startswith("escape") and not r["dead"])
                    or (r["win"] and (r["dead"] or r["result"] != "ko"))
                    or r["attacks"] != r["melee"] + r["ranged"] + r["magic"]
                    or r["orders"]
                    != sum(
                        r[k]
                        for k in (
                            "attack",
                            "cast",
                            "pray",
                            "equip",
                            "walk",
                            "rapid",
                            "eat",
                            "charge",
                            "special",
                        )
                    )
                ):
                    raise ValueError("Invalid recorded outcome")
    if {r[k] for r in rows for k in ("defender", "attacker")} != kits.keys():
        raise ValueError("Unexpected loadout dictionary")
    if actual.keys() != expected:
        raise ValueError("Unscheduled Referee start")
    for ctx, mode in product(("arena", "browser"), MODES):
        pool = [r for r in rows if r["panel"] == ctx and r["cell"][:-2] == mode]
        if len({r["defender"] for r in pool}) < 2 or {r["book"] for r in pool} != {"ancient", "standard"}:
            raise ValueError("Missing held-out loadout or book variation")


def summary(rows):
    n = len(rows)
    ticks = sum(r["ticks"] for r in rows)

    def total(field):
        return sum(r[field] for r in rows)

    return {
        "n": n,
        "seeds": len({r["seed"] for r in rows}),
        "kits": len({r["defender"] for r in rows}),
        "ticks": ticks,
        "wins": total("win"),
        "survived": n - total("dead"),
        "mutualKO": total("mutual"),
        "exits": sum(r["result"] == "exit" for r in rows),
        "draws": sum(r["result"] == "draw" for r in rows),
        "noRolls": sum(r["attacks"] + r["incoming"] == 0 for r in rows),
        "timeouts": sum(r["result"] == "timeout" for r in rows),
        "score": round(total("utility") / (5 * n), 6),
        "DPS": round(total("dealt") / (0.4 * ticks), 4),
        "incomingDPS": round(total("taken") / (0.4 * ticks), 4),
        **{
            k: total(k)
            for k in (
                "attacks",
                "melee",
                "ranged",
                "magic",
                "entangle",
                "blitz",
                "barrage",
                "meals",
                "walk",
                "equip",
                "pray",
                "cast",
                "specialRolls",
                "noContact",
                "premature",
                "targetErrors",
                "skull",
                "violations",
            )
        },
    }


def tables(rows):
    groups = defaultdict(list)
    for r in rows:
        for field, value in (
            ("all", "all"),
            ("rival", r["rival"]),
            ("kits", "same" if r["attacker"] == r["defender"] else "different"),
            ("level", r["cell"][-2:]),
            ("side", r["side"]),
            ("book", r["book"]),
        ):
            groups[r["panel"], r["cell"][:-2], r["arm"], field, value].append(r)
    for (ctx, mode, arm, field, value), pool in sorted(groups.items()):
        yield {"panel": ctx, "mode": mode, "arm": arm, "split": field, "value": value, **summary(pool)}


def contrast(rows):
    # One resampling unit contains both seats, both opponents and all actors.
    # Resample complete seeds within each level, preserving equal level weights.
    coords = {key(r): r for r in rows}
    rng = np.random.default_rng(10271)
    for ctx, mode in product(CONTEXTS, MODES):
        sampled = np.zeros((DRAWS, len(RIVALS)))
        totals = np.zeros((len(RIVALS), 3))
        for cell, first, n in DESIGN[ctx]:
            if cell[:-2] != mode:
                continue

            def means(seed, arm, c=cell, panel_name=ctx):
                panel = [
                    coords[panel_name, c, seed, side, rival, arm] for side, rival in product((0, 1), RIVALS)
                ]
                return np.mean([(r["utility"] / 5, r["win"], 1 - r["dead"]) for r in panel], axis=0)

            delta = np.array(
                [
                    [means(seed, "v14") - means(seed, arm) for arm in RIVALS]
                    for seed in range(first, first + n)
                ]
            )
            totals += delta.mean(axis=0) / 2
            indices = rng.integers(n, size=(DRAWS, n))
            sampled += delta[indices, :, 0].mean(axis=1) / 2
        lower, upper = np.quantile(sampled, [TAIL, 1 - TAIL], axis=0)
        for i, rival in enumerate(RIVALS):
            point, win, survive = totals[i]
            yield {
                "panel": ctx,
                "mode": mode,
                "baseline": rival,
                "scoreDelta": round(float(point), 6),
                "low": round(float(lower[i]), 6),
                "high": round(float(upper[i]), 6),
                "winPP": round(100 * float(win), 4),
                "survivalPP": round(100 * float(survive), 4),
            }


def artifacts(rows, kits, models, hashes):
    validate(rows, kits, models)
    scores = list(tables(rows))
    paired = list(contrast(rows))
    health = {arm: summary([r for r in rows if r["arm"] == arm]) for arm in ARMS}
    anchor = all(r["scoreDelta"] >= 0 for r in paired if r["panel"] == "anchor")
    transfer = all(r["low"] > 0 for r in paired if r["panel"] != "anchor")
    clean = not health["v14"]["timeouts"] and not health["v14"]["violations"]
    receipt = {
        "blocks": DESIGN,
        "sha256": hashes,
        "health": health,
        "seeds": len(starts(DESIGN)),
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "pairedTests": len(paired),
        "bootstrap": {"draws": DRAWS, "unit": "seed", "strata": "level", "tail": TAIL},
        "startsSHA256": digest(rows),
        "kitsSHA256": digest(kits),
        "gates": {"anchor": anchor, "transfer": transfer, "clean": clean},
        "passed": anchor and transfer and clean,
    }
    return {
        "study.json": (json.dumps(receipt, indent=2) + "\n").encode(),
        "paired.csv": common.csv_bytes(paired),
        "scores.csv": common.csv_bytes(scores),
        "starts.jsonl.gz": gzip.compress(
            b"".join((json.dumps(row, separators=(",", ":")) + "\n").encode() for row in rows), mtime=0
        ),
        "kits.json.gz": gzip.compress(json.dumps(kits, separators=(",", ":")).encode(), mtime=0),
    }


def run(scratch, jobs, out=OUT):
    models, hashes = frozen()
    held = audit()
    print("Frozen", hashes, "audited seeds", len(held), flush=True)
    rows, kits = [], {}
    for ctx, blocks in DESIGN.items():
        # Keep a single cell per engine batch to bound retained trace memory.
        for block in blocks:
            path, games = bt.batch(
                scratch / ctx, ctx, [block], lambda *args, c=ctx: schedule(c, models, *args), jobs
            )
            panel = list(collect(path, games, ctx, kits))
            rows.extend(panel)
            print(ctx, block[0], len(panel), "starts", sum(r["ticks"] for r in panel), "ticks", flush=True)
    if frozen()[1] != hashes:
        raise ValueError("Candidate changed during evaluation")
    files = artifacts(rows, kits, models, hashes)
    out.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (out / name).write_bytes(data)
    print(files["paired.csv"].decode())


def verify(out=OUT):
    models, hashes = frozen()
    with gzip.open(out / "starts.jsonl.gz") as stream:
        rows = list(map(json.loads, stream))
    with gzip.open(out / "kits.json.gz") as stream:
        kits = json.load(stream)
    for name, data in artifacts(rows, kits, models, hashes).items():
        if not name.endswith(".gz") and (out / name).read_bytes() != data:
            raise ValueError("Unexpected " + name)
    return read(out / "study.json")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--run", type=Path, metavar="SCRATCH", help="Run local lockstep and write Referee results"
    )
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    if args.run:
        run(args.run, args.jobs)
    else:
        audit()
        print(json.dumps(verify(), indent=2))
