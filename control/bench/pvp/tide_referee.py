"""Independent held-out evaluation of the corrected v14 candidate. No weight selection."""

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
import v14_referee as previous
from full_referee import bt, common
from v14_referee import ARMS, CONTEXTS, MODES, RIVALS, digest, key, native, read, starts

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "tide" / "referee"
MODEL = OUT.parent / "model.json"
START = 3_880_000_000
N = 16
EDGE = 3520
STRATA = {"matched", "different", "disadvantaged", "advantaged", "unarmed", "depleted"}
DESIGN = {ctx: bt.blocks(START + i * 64, N) for i, ctx in enumerate(CONTEXTS)}
DRAWS = 50_000
TAIL = 0.05 / (2 * len(CONTEXTS) * len(MODES) * len(RIVALS))


def audit():
    """Check all twelve holdouts against historical fixtures and the reserved v14 development range."""
    import ice_pursuit_v13_parity as paired
    import zero_escape_history as history
    import zero_escape_referee as qualified

    used = set(starts(DESIGN))
    # The prior release's seed audit covers 256 seeds per block. Use the
    # enclosing superset and score only the three disjoint 16-seed slices.
    envelope = qualified.check_split([bt.blocks(START, 256)])
    history_seeds = qualified.seeds(qualified.DESIGN + [paired.DESIGN, *history.PANELS.values()])
    if (
        len(used) != N * 12
        or not used < envelope
        or history_seeds & used
        or used & set(starts(previous.DESIGN))
        or used & previous.development()
        or any(3_900_000_000 <= seed < 3_920_000_000 for seed in used)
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
        for r in data:
            points = (r["survived"] + r["disengaged"]) / 2 if r["cell"].startswith("escape") else r["win"]
            if points != r["score"] or (r["outcome"] == "timeout" and points != 0):
                raise ValueError("Incorrect development reward")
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
            or any(not 3_900_000_000 <= s < 3_920_000_000 for s in seeds)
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
        candidate.get("schema") != "tide-v1"
        or len(candidate["weights"]) != 167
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
    ids = {
        "v14": hashlib.sha256(MODEL.read_bytes()).hexdigest(),
        "v13": v13,
        "reversal": reversal,
    }
    development()
    return {"v14": candidate, "v13": None, "reversal": None}, ids


def equipment(kind, own, foe):
    # Verify the held-out relationship from actual equipment, without relying on the generator.
    if (kind == "matched") != (own == foe):
        raise ValueError("Incorrect matched equipment")
    if kind == "unarmed" and (own["worn"] or any(i != 385 for i, _ in own["pack"])):
        raise ValueError("Armed vulnerable start")
    if kind == "depleted" and (own["prayer"] or own["pack"]):
        raise ValueError("Supplies on depleted start")
    if kind in ("advantaged", "disadvantaged"):
        strong, weak = (own, foe) if kind == "advantaged" else (foe, own)
        if (
            strong["prayer"] <= weak["prayer"]
            or dict(strong["pack"])[385] <= dict(weak["pack"])[385]
            or strong["worn"]["3"] != weak["worn"]["3"]
            or strong["ancient"] != weak["ancient"]
            or not all(k in strong["worn"] and k not in weak["worn"] for k in ("4", "7"))
        ):
            raise ValueError("Reversed loadout advantage")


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
        session = {"escapeModel": full.SUPPORT[cell[:-2]]}
        if arm == "v14":
            session["allowRescue"] = False
        if (
            g["safety"] != 50
            or not g["encounter"]["recordResources"]
            or not g.get("recordTimeout")
            or any(
                k["studyLevel"] != int(cell[-2:]) or k["deathmatch"] != cell.startswith("deathmatch")
                for k in g["gear"]
            )
            or m["backbone"] != cell + "-v13-base"
            or m["policy"] != table
            or m["rival"] != table
            or any(m.get(k) for k in ("support", "fleet", "forceTranslation", "pairedHit"))
            or bool(m.get("verifyEscape")) != cell.startswith("escape")
            or (browser and m.get("session") != session)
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
        fixture = {k: v for k, v in m.items() if k not in ("actor", "weights", "defender", "session")}
        if ctx != "anchor":
            equipment(stratum(ctx, seed), kit, attacker)
            fixture["defender"] = kit
        if fixtures.setdefault(key[:3], fixture) != fixture:
            raise ValueError("Paired fixture changed across arms")
    if expected:
        raise ValueError("Missing Referee starts")


def schedule(ctx, models, cell, first, count):
    from tide_study import schedule as make

    games, nets = make(cell, first, count, models, ctx, opponents=RIVALS)
    if nets["v13-base"] != ice.policy(cell.startswith("deathmatch")):
        raise ValueError("v13 backbone mismatch")
    check_games(games, ctx, cell, first, count, models)
    return games, nets


def stratum(panel, seed):
    from tide_study import stratum as label

    return "native" if panel == "anchor" else label(seed)


def finish(r):
    """Compute the terminal score independently of training, in tenths."""
    result = r["result"]
    escape = r["cell"].startswith("escape")
    if result not in ("ko", "exit", "logout", "timeout"):
        raise ValueError("Unverified result")
    if (result == "ko") != bool(r["win"] or r["dead"]) or (r["win"] and r["dead"]):
        raise ValueError("Impossible knockout")
    own = int(result == "exit" and r["z"] < EDGE)
    rival = int(result == "exit" and r["rivalZ"] < EDGE)
    if result == "exit" and not (own or rival):
        raise ValueError("Exit with no boundary crossing")
    logout = int(result == "logout")
    if logout and (not escape or r["clearGap"] < 11):
        raise ValueError("Unverified logout")
    survived = int(not r["dead"] and result != "timeout")
    disengaged = int(escape and (own or logout))
    return {
        "ownExit": own,
        "rivalExit": rival,
        "earlyExit": int(own and not (r["incoming"] or r["attacks"])),
        "logout": logout,
        "survived": survived,
        "disengaged": disengaged,
        "utility": 5 * (survived + disengaged) if escape else 10 * r["win"],
    }


def collect(path, games, ctx, kits):
    # Keep the original side, HP, terminal, authorization and spell checks.
    with gzip.open(path) as src:
        for game, base, obs in zip(games, full.records(path, games, ctx), map(json.loads, src), strict=True):
            (r,) = previous.measured([game], [base], [obs], ctx, kits)
            frames = obs["sample"]["frames"]
            # Compare the simulation reset with the pre-registered fixture on both seats.
            own, foe = game["mixed"]["defender"], game["mixed"]["attacker"]
            a = frames[0]
            if (
                a[6] != own["worn"].get("3", -1)
                or a[17:20:2] != [dict(k["pack"]).get(385, 0) for k in (own, foe)]
                or a[20:22] != [k["prayer"] for k in (own, foe)]
            ):
                raise ValueError("Opening inventory or prayer mismatch")
            gap = 0
            for x, z, rx, rz, *_ in reversed(frames):
                if max(abs(x - rx), abs(z - rz)) < 12:
                    break
                gap += 1
            r.update(
                stratum=stratum(ctx, r["seed"]),
                z=frames[-1][1],
                rivalZ=frames[-1][3],
                clearGap=gap,
            )
            r.update(finish(r))
            # A browser session must have observed incoming contact before claiming a logout.
            # Arena can attack first. In either case, the engine must have seen combat.
            r["unconfirmedContact"] = int(
                r["logout"] and ((not r["attacks"] and not r["incoming"]) or r["noContact"])
            )
            r["violations"] += r["unconfirmedContact"]
            yield r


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
                    or any(r[k] != v for k, v in finish(r).items())
                    or r["stratum"] != stratum(ctx, r["seed"])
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
        if (
            {r["stratum"] for r in pool} != STRATA
            or len({r["defender"] for r in pool}) < 2
            or {r["book"] for r in pool} != {"ancient", "standard"}
        ):
            raise ValueError("Missing held-out loadout or book variation")


def summary(rows):
    counts = previous.summary(rows)
    for name in (
        "survived",
        "disengaged",
        "logout",
        "ownExit",
        "rivalExit",
        "earlyExit",
        "unconfirmedContact",
        "rapid",
        "special",
        "rapidTicks",
    ):
        counts[name] = sum(r[name] for r in rows)
    counts["score"] = round(sum(r["utility"] for r in rows) / (10 * len(rows)), 6)
    return counts


def tables(rows):
    groups = defaultdict(list)
    for r in rows:
        for field, value in (
            ("all", "all"),
            ("rival", r["rival"]),
            ("stratum", r["stratum"]),
            ("kits", "same" if r["attacker"] == r["defender"] else "different"),
            ("level", r["cell"][-2:]),
            ("side", r["side"]),
            ("book", r["book"]),
        ):
            groups[r["panel"], r["cell"][:-2], r["arm"], field, value].append(r)
    for (ctx, mode, arm, field, value), pool in sorted(groups.items()):
        yield {
            "panel": ctx,
            "mode": mode,
            "arm": arm,
            "split": field,
            "value": value,
            **summary(pool),
        }


def contrast(rows):
    # One resampling unit contains both seats, both opponents and all actors.
    # Resample complete seeds within each level, preserving equal level weights.
    coords = {key(r): r for r in rows}
    rng = np.random.default_rng(10271)
    for ctx, mode in product(CONTEXTS, MODES):
        sampled = np.zeros((DRAWS, len(RIVALS)))
        totals = np.zeros((len(RIVALS), 4))
        for cell, first, n in DESIGN[ctx]:
            if cell[:-2] != mode:
                continue

            def means(seed, arm, c=cell, panel_name=ctx):
                panel = [
                    coords[panel_name, c, seed, side, rival, arm] for side, rival in product((0, 1), RIVALS)
                ]
                return np.mean(
                    [(r["utility"] / 10, r["win"], r["survived"], r["disengaged"]) for r in panel],
                    axis=0,
                )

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
            point, win, survive, disengage = totals[i]
            yield {
                "panel": ctx,
                "mode": mode,
                "baseline": rival,
                "scoreDelta": round(float(point), 6),
                "low": round(float(lower[i]), 6),
                "high": round(float(upper[i]), 6),
                "winPP": round(100 * float(win), 4),
                "survivalPP": round(100 * float(survive), 4),
                "disengagementPP": round(100 * float(disengage), 4),
            }


def overlap(rows):
    from tide_study import pair

    known = set()
    for stage in [*(f"g{i}" for i in range(len(read(MODEL.with_name("training.json"))))), "validation"]:
        with gzip.open(MODEL.with_name(stage + ".json.gz")) as stream:
            seeds = {r["seed"] for r in json.load(stream) if r["context"] != "anchor"}
        known.update(digest(k) for seed in seeds for k in pair(seed))
    result = {}
    for ctx in ("arena", "browser"):
        defenders = {r["seed"]: r["defender"] for r in rows if r["panel"] == ctx}
        result[ctx] = {
            "seeds": len(defenders),
            "distinctDefenders": len(set(defenders.values())),
            "seedsWithKnownDefender": sum(k in known for k in defenders.values()),
        }
    return result


def artifacts(rows, kits, models, hashes):
    validate(rows, kits, models)
    scores = list(tables(rows))
    paired = list(contrast(rows))
    health = {arm: summary([r for r in rows if r["arm"] == arm]) for arm in ARMS}
    anchor = all(r["scoreDelta"] >= 0 for r in paired if r["panel"] == "anchor")
    transfer = all(r["low"] > 0 for r in paired if r["panel"] != "anchor")
    clean = not health["v14"]["timeouts"] and not health["v14"]["violations"]
    escape = all(
        r["disengaged"] > 0
        for r in scores
        if r["arm"] == "v14" and r["panel"] != "anchor" and r["mode"] == "escape" and r["split"] == "all"
    )
    receipt = {
        "blocks": DESIGN,
        "sha256": hashes,
        "health": health,
        "equipmentOverlap": overlap(rows),
        "seeds": len(starts(DESIGN)),
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "pairedTests": len(paired),
        "bootstrap": {"draws": DRAWS, "unit": "seed", "strata": "level", "tail": TAIL},
        "startsSHA256": digest(rows),
        "kitsSHA256": digest(kits),
        "gates": {
            "anchor": anchor,
            "transfer": transfer,
            "clean": clean,
            "escape": escape,
        },
        "passed": anchor and transfer and clean and escape,
    }
    return {
        "study.json": (json.dumps(receipt, indent=2) + "\n").encode(),
        "paired.csv": common.csv_bytes(paired),
        "scores.csv": common.csv_bytes(scores),
        "starts.jsonl.gz": gzip.compress(
            b"".join((json.dumps(row, separators=(",", ":")) + "\n").encode() for row in rows),
            mtime=0,
        ),
        "kits.json.gz": gzip.compress(json.dumps(kits, separators=(",", ":")).encode(), mtime=0),
    }


def run(scratch, jobs, out=OUT):
    models, hashes = frozen()
    held = audit()
    print("Frozen", hashes, "audited seeds", len(held), flush=True)
    scratch.mkdir(exist_ok=True, parents=True)
    frozen_ids = scratch / "referee-freeze.json"
    if frozen_ids.exists() and read(frozen_ids) != hashes:
        raise ValueError("Checkpoint mismatch in scratch results")
    frozen_ids.write_text(json.dumps(hashes))
    rows, kits = [], {}
    for ctx, blocks in DESIGN.items():
        # Keep a single cell per engine batch to bound retained trace memory.
        for block in blocks:
            path, games = bt.batch(
                scratch / ctx,
                ctx,
                [block],
                lambda *args, c=ctx: schedule(c, models, *args),
                jobs,
            )
            panel = list(collect(path, games, ctx, kits))
            rows.extend(panel)
            print(
                ctx,
                block[0],
                len(panel),
                "starts",
                sum(r["ticks"] for r in panel),
                "ticks",
                flush=True,
            )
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
        "--run",
        type=Path,
        metavar="SCRATCH",
        help="Run local lockstep and write Referee results",
    )
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    if args.run:
        run(args.run, args.jobs)
    else:
        audit()
        print(json.dumps(verify(), indent=2))
