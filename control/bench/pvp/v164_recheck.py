"""Matched, frozen evaluation of v16.4 recovery with a separate water-staff probe."""

import json, sys
from itertools import product
from unittest.mock import patch
import numpy as np
import v164_recovery as learn
from v164_recovery import OUT, BASE, b, read, first
import v164_confirm as past
from v164_confirm import seeds, identity, ref

FOLDER = OUT / "referee"
NORMAL = (
    b.base.schedule(3790000000, 16, 22)[:-1]
    + b.base.schedule(3790010000, 16, 30)[:-1]
    + [("duel", "duel", 3790020000, 16), ("duel", "duel", 3790020016, 16)]
)
EXTRA = b.prev.prev.pursuit(3790030000, 32, 22) + b.prev.prev.pursuit(
    3790040000, 32, 30
)
PROBE = b.prev.prev.pursuit(3790050000, 8, 22) + [("duel", "duel", 3790060000, 8)]
DESIGN = NORMAL + EXTRA + PROBE
STAFF = seeds(PROBE)


def outfits(seed, held):
    if seed in STAFF:
        return "water-staff", b.parity.STAFF, b.parity.STAFF
    return past.outfits(seed, held)


def path(block):
    v, c, start, _ = block
    return FOLDER / f"{v}-{c}-{start}.json.gz"


def check():
    parent, _ = past.check()
    chosen = b.parity.read(OUT / "checkpoint.json")
    if (
        parent[-1] != BASE
        or chosen["parent"] != b.parity.digest(BASE)
        or chosen["selected"]["policy"] != b.parity.digest(chosen["hunter"])
    ):
        raise ValueError("Wrong parent or checkpoint")
    used = seeds(
        past.DESIGN
        + ref.DESIGN
        + ref.last.DESIGN
        + ref.previous.DESIGN
        + ref.old.DESIGN
    )
    for d in (
        b.OUT,
        b.prev.OUT,
        b.prev.prev.OUT,
        b.prior.OUT,
        b.base.OUT,
        learn.train.OUT,
    ):
        for p in d.glob("*.json.gz"):
            used.update(r["seed"] for r in read(p))
    for blocks in [
        *[first.schedule(i) for i in range(1, first.ROUNDS + 1)],
        first.DEV,
        learn.SEARCH,
        learn.DEV,
        DESIGN,
    ]:
        ids = seeds(blocks)
        if len(ids) != sum(n for _, _, _, n in blocks) or used & ids:
            raise ValueError("Repeated seed")
        used |= ids
    held = seeds(DESIGN)
    kits = {
        identity(k) for s in held - STAFF if s % 4 < 2 for k in outfits(s, True)[1:]
    }
    training = {
        identity(k) for s in used - held if s % 4 < 2 for k in outfits(s, False)[1:]
    }
    if kits & training:
        raise ValueError("Equipment overlap")
    return [BASE, chosen["hunter"]], len(kits)


def pairs(escape, training):
    if training:
        raise ValueError("No training")
    standard = [(b.CANDIDATE, r) for r in b.RIVALS]
    return standard + [(r, b.CANDIDATE) for r in b.RIVALS] if escape else standard


def hunters(escape, training):
    if not escape or training:
        raise ValueError("Expected hunter evaluation")
    return [(r, b.CANDIDATE) for r in b.RIVALS]


def stage(root, model):
    # Apply the identical western boundary guard to the incumbent and candidate.
    # Without it the original baseline leaves the verified map on 3790013007.
    engine = learn.stage(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        b.bench.edit(
            src / "window.ts",
            [("if(policy.wait && Math.min(v.x,X)<3062)", "if(Math.min(v.x,X)<3062)")],
        )
    return engine


def evaluate(blocks, pool):
    extra = blocks[0] in EXTRA
    if any((block in EXTRA) != extra for block in blocks):
        raise ValueError("Mixed block types")
    with patch.object(b, "stage", stage), patch.object(
        b, "matches", hunters if extra else pairs
    ), patch.object(b.prior, "outfits", outfits):
        groups = b.run(blocks, pool, False)
    for block, group in zip(blocks, groups, strict=True):
        rows = [r for r in group if r["arm"] == b.CANDIDATE]
        validate(block, rows)
        b.parity.save(path(block), rows)


def validate(block, rows):
    venue, cell, start, n = block
    escape = cell.startswith("escape")
    cells = ([] if block in EXTRA else [cell]) + (
        ["pursuit" + cell[-2:]] if escape else []
    )
    expected = set(product(range(start, start + n), (0, 1), b.RIVALS, cells, (0, 1)))
    openings = {}
    fixed = {}
    for r in rows:
        s, side, who, c, i = (r[k] for k in ("seed", "side", "rival", "cell", "trial"))
        expected.remove((s, side, who, c, i))
        if (
            r["arm"] != b.CANDIDATE
            or r["panel"] != venue
            or r["escape"] != escape
            or r["collect"]
            or r["samples"]
            or r["grad"]
            or r["errors"]
            or r["premature"]
            or r["violations"]
            or r["unconfirmed"]
            or (venue == "wilderness" and r["skull"])
        ):
            raise ValueError(("Invalid fight", s, side, who, c, i))
        loadout, x, y = outfits(s, True)
        case = r["kit"], r["opening"]
        if (
            openings.setdefault((s, side), case) != case
            or r["loadout"] != loadout
            or x
            and r["kit"] != b.parity.digest([y, x] if side else [x, y])
        ):
            raise ValueError("Opening or loadout mismatch")
        if c.startswith("pursuit"):
            if (
                r["score"] != r["win"]
                or r["win"]
                and (r["dead"] or r["away"] or r["result"] != "ko")
                or not i
                and r["routes"]
            ):
                raise ValueError("Invalid hunter record")
        else:
            if r.get("routes") or any(r.get("decisions", [])):
                raise ValueError("Hunter logic leaked")
            signature = {k: v for k, v in r.items() if k != "trial"}
            if fixed.setdefault((s, side, who, c), signature) != signature:
                raise ValueError("Frozen role changed")
    if expected:
        raise ValueError("Incomplete block")


def run():
    pool, _ = check()
    FOLDER.mkdir(exist_ok=True)
    for i in range(0, len(DESIGN), 2):
        evaluate(DESIGN[i : i + 2], pool)


def compare(rows):
    def key(r):
        return (r["panel"], r["cell"], r["seed"], r["side"], r["rival"])

    groups = [sorted((r for r in rows if r["trial"] == i), key=key) for i in (0, 1)]
    result = {}
    for label, group in zip(("incumbent", "challenger"), groups, strict=True):
        result[label] = dict(
            starts=len(group),
            success=sum(map(ref.score, group)),
            snareStarts=sum(r["snare"] > 0 for r in group),
            underStarts=sum(r["under"] > 0 for r in group),
            **{
                k: sum(r.get(k, 0) for r in group)
                for k in (
                    "timeout",
                    "routes",
                    "errors",
                    "violations",
                    "premature",
                    "under",
                    "snare",
                    "entangle",
                    "bind",
                    "blitz",
                    "barrage",
                    "damage",
                    "away",
                    "dead",
                    "walks",
                    "rooted",
                    "stacked",
                )
            },
        )
    strata = {}
    for x, y in zip(*groups, strict=True):
        if key(x) != key(y) or x["opening"] != y["opening"] or x["kit"] != y["kit"]:
            raise ValueError("Unmatched")
        g = strata.setdefault((x["panel"], x["cell"]), {})
        pair = g.setdefault(x["seed"], np.zeros(2))
        pair += np.array([ref.score(y) - ref.score(x), y["timeout"] - x["timeout"]])
    rng = np.random.default_rng(3799000000)
    draws = np.zeros((20000, 2))
    for g in strata.values():
        draws += np.array(list(g.values()))[
            rng.integers(len(g), size=(len(draws), len(g)))
        ].sum(axis=1)
    for j, k in enumerate(("success", "timeout")):
        n = len(groups[0])
        result[k] = dict(
            delta=(result["challenger"][k] - result["incumbent"][k]) / n,
            interval975=np.quantile(draws[:, j] / n, [0.0125, 0.9875]).tolist(),
        )
    return result


def report():
    pool, kits = check()
    groups = {}
    paths = []
    for block in DESIGN:
        paths.append(path(block))
        rows = read(path(block))
        validate(block, rows)
        for row in rows:
            role = row["cell"].rstrip("0123456789")
            name = row["panel"] + "/" + role
            keys = ["staff/" + name] if block in PROBE else [name]
            if block not in PROBE and role == "pursuit":
                keys += [
                    "pursuit",
                    row["panel"] + "/" + row["cell"],
                    "kit/" + row["loadout"],
                    "runner/" + row["rival"],
                ]
            for key in keys:
                groups.setdefault(key, []).append(row)
    results = {name: compare(rows) for name, rows in groups.items()}
    main = results["pursuit"]
    files = [
        *paths,
        *OUT.glob("*.json.gz"),
        *OUT.glob("*.json"),
        OUT / "recovery.ts.in",
        learn.train.OUT / "window.ts.in",
        learn.train.OUT / "model.json",
        *[
            b.ROOT / (name + ".py")
            for name in (
                "v164_refine",
                "v164_recovery",
                "v164_recheck",
                "v164_continue",
                "v164_bench",
                "v164_referee",
                "v161_bench",
            )
        ],
    ]
    return dict(
        blocks=list(map(list, DESIGN)),
        seeds=len(seeds(DESIGN)),
        kits=kits,
        fights=sum(
            8
            * block[3]
            * (2 if block[1].startswith("escape") and block not in EXTRA else 1)
            for block in DESIGN
        ),
        comparison=results,
        passed=main["success"]["interval975"][0] >= 0
        and main["timeout"]["interval975"][1] < 0
        and all(
            results[v + "/pursuit"]["success"]["delta"] >= 0
            for v in ("arena", "wilderness")
        ),
        hashes={
            str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)
        },
    )


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report, or no arguments for replay")
    if sys.argv[1:] == ["run"]:
        run()
    result = report()
    dest = FOLDER / "comparison.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Evaluation replay failed")
    print(result["comparison"]["pursuit"], result["passed"])
