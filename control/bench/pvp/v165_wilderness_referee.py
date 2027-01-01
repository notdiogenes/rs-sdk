"""Independent Wilderness qualification, using the frozen v16.5 retry Referee."""

import json
import sys
from itertools import product
from unittest.mock import patch

import selfplay_referee as previous
import v165_retry_referee as retry
from v164_equipment import b, judge, outfits, seeds
from v165_retry import BASE, OUT, read, stage

FOLDER = OUT.parent / "wilderness"
# Below the autonomous reservation (4140000000+). Distinct matched and direct seeds.
ROLES = ("deathmatch", "escape", "pursuit")
LEVELS = ("22", "30")
ARMS = ("v15", b.CANDIDATE)  # internal fixture slot for the frozen hunter
MATCH = [
    ("wilderness", role + level, 4138100000 + i * 10000 + j * 32, 32)
    for i, (role, level) in enumerate(product(ROLES[:2], LEVELS))
    for j in range(2)
]
DIRECT = [
    ("wilderness", role + level, 4138200000 + i * 10000, 32)
    for i, (role, level) in enumerate(product(ROLES[:2], LEVELS))
]
DESIGN = MATCH + DIRECT


def gates(stats):
    # Six per-role checks. Neither wins nor failures transfer between roles.
    return {
        "positivePairedLowerBound": stats["matched"]["success"]["interval975"][0] > 0,
        "noLevelLoss": all(stats[k]["success"]["delta"] >= 0 for k in LEVELS),
        "noOpponentLoss": all(stats[k]["success"]["delta"] >= 0 for k in b.RIVALS),
        "noKitLoss": all(
            stats[k]["success"]["delta"] >= 0
            for k in ("native", "unseen", "reconstructed", "competing")
        ),
        "headToHead": stats["direct"]["success"]["delta"] > 0,
        "noExtraTimeouts": stats["matched"]["timeout"]["delta"] <= 0,
    }


def check():
    old = (
        previous.DESIGN
        + previous.train.VALID
        + sum(previous.train.TRAIN, [])
        + list(previous.PREVIOUS)
        + retry.DESIGN
        + retry.archive.DESIGN
    )
    retry_training = retry.blocks(0) + retry.blocks(1)
    old += retry_training + list(retry.archive.PREVIOUS)
    ids = seeds(DESIGN)
    if retry.kits(ids, True) & retry.kits(seeds(retry_training), False):
        raise ValueError("Repeated retry training kit")
    if (
        len(ids) != sum(z[3] for z in DESIGN)
        or ids & seeds(old)
        or max(ids) >= 4140000000
    ):
        raise ValueError("Repeated or reserved seed")
    frozen = b.parity.read(OUT / "referee/comparison.json")
    for file in (OUT.parent / "model.json", OUT / "training.json"):
        if b.parity.sha(file) != frozen["hashes"][str(file.relative_to(b.parity.REPO))]:
            raise ValueError("Changed release")
    baseline = b.parity.read(b.ROOT / "freeze-parity-referee/comparison.json")
    if b.parity.sha(b.parity.released.MODEL) != baseline["weightsSHA256"]:
        raise ValueError("Changed v15")
    model = b.parity.read(OUT.parent / "model.json")
    training = b.parity.read(OUT / "training.json")
    if (
        model["policy"] != b.parity.digest(BASE)
        or model["policy"] != training["parent"]
        or b.parity.WEIGHTS["schema"] != "stride-distilled-v1"
    ):
        raise ValueError("Incorrect model")
    return dict(BASE, retry=training["retry"])


def path(block):
    return FOLDER / f"{block[1]}-{block[2]}.json.gz"


def run(blocks):
    direct = blocks[0] in DIRECT
    if any((z in DIRECT) != direct for z in blocks):
        raise ValueError("Separate matched and direct batches")

    def pairs(escape, training):
        if training:
            raise ValueError("Evaluation only")
        if direct:
            return [ARMS, ARMS[::-1]]
        matched = list(product(ARMS, b.RIVALS))
        return matched + [(y, x) for x, y in matched] if escape else matched

    # The field fixture emits the hunter row only when the runner is in RIVALS.
    with patch.object(b, "matches", pairs), patch.object(
        b, "stage", stage
    ), patch.object(b.prior, "outfits", outfits), patch.object(
        b, "RIVALS", ARMS if direct else b.RIVALS
    ):
        groups = b.run(blocks, [check()], False)
    FOLDER.mkdir(exist_ok=True)
    for block, group in zip(blocks, groups, strict=True):
        rows = [r for r in group if r["arm"] in ARMS]
        validate(block, rows)
        b.parity.save(path(block), rows)


def validate(block, rows):
    venue, cell, first, count = block
    direct = block in DIRECT
    escape = cell.startswith("escape")
    roles = [cell, "pursuit" + cell[-2:]] if escape else [cell]
    arms = [ARMS, ARMS[::-1]] if direct else list(product(ARMS, b.RIVALS))
    expected = set(product(range(first, first + count), (0, 1), roles, arms))
    starts = {}
    for r in rows:
        s, side, arm, rival = (r[k] for k in ("seed", "side", "arm", "rival"))
        expected.remove((s, side, r["cell"], (arm, rival)))
        if (
            r["panel"] != venue
            or r["escape"] != escape
            or r.get("fork")
            or any(
                r[k]
                for k in (
                    "collect",
                    "samples",
                    "grad",
                    "trial",
                    "errors",
                    "premature",
                    "violations",
                    "unconfirmed",
                    "skull",
                )
            )
        ):
            raise ValueError("Invalid fight")
        label, x, y = outfits(s, True)
        start = r["kit"], r["opening"]
        if (
            starts.setdefault((s, side), start) != start
            or r["loadout"] != label
            or x
            and r["kit"] != b.parity.digest([y, x] if side else [x, y])
        ):
            raise ValueError("Unmatched start")
        if (escape or arm == "v15") and r.get("retryLog"):
            raise ValueError("Unexpected retry")
    if expected:
        raise ValueError("Missing starts")


def report():
    policy = check()
    rows = {role: {} for role in ROLES}
    fights = 0
    for block in DESIGN:
        group = read(path(block))
        validate(block, group)
        direct = block in DIRECT
        for r in group:
            role, level = r["cell"][:-2], r["cell"][-2:]
            # Each direct runner/hunter fight has two scored role perspectives.
            if not direct or role != "pursuit":
                fights += 1
            keys = (
                ["direct"] if direct else ["matched", level, r["rival"], r["loadout"]]
            )
            for key in keys:
                rows[role].setdefault(key, []).append(
                    dict(
                        r,
                        trial=ARMS.index(r["arm"]),
                        rival="direct" if direct else r["rival"],
                    )
                )
    if fights != 3584:
        raise ValueError("Wrong fight count")
    results = {}
    for role, groups in rows.items():
        stats = {k: judge.compare(g) for k, g in groups.items()}
        checks = gates(stats)
        results[role] = dict(
            checks=checks, passed=all(checks.values()), comparison=stats
        )
    files = [path(z) for z in DESIGN] + [
        b.ROOT / "v165_wilderness_referee.py",
        b.parity.released.MODEL,
        OUT.parent / "model.json",
        OUT / "training.json",
        b.ROOT / "v165_retry.py",
        b.ROOT / "v164_recheck.py",
        b.ROOT / "v161_bench.py",
    ]
    return dict(
        seeds=len(seeds(DESIGN)),
        fights=fights,
        matched=MATCH,
        direct=DIRECT,
        incumbent="v15",
        challenger="patched v16.5",
        fixtureSlot=b.CANDIDATE,
        policy=b.parity.digest(policy),
        fieldRetry=policy["retry"]["field"],
        results=results,
        hashes={str(p.relative_to(b.parity.REPO)): b.parity.sha(p) for p in files},
    )


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report, or no arguments for replay")
    if sys.argv[1:] == ["run"]:
        for block in DESIGN:
            run([block])
    data = report()
    dest = FOLDER / "comparison.json"
    encoded = json.dumps(data, indent=2, allow_nan=False) + "\n"
    if sys.argv[1:]:
        dest.write_text(encoded)
    elif dest.read_text() != encoded:
        raise ValueError("Replay mismatch")
    for name, result in data["results"].items():
        print(name, result["checks"], result["passed"])
