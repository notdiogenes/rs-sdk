"""Independent matched and direct v16.5 bug-fix evaluation on unseen seeds."""

from itertools import product
from unittest.mock import patch
import json, sys
from v165_retry import OUT, BASE, b, prior, fit, stage, blocks, metrics, read, archive
from v164_equipment import seeds, RIVAL
from v164_long_referee import kits

observer = archive.observer
MATCH = observer.fields(4010000000, 48)
DIRECT = observer.fields(4011000000, 16)
FROZEN = b.prev.prev.pursuit(4010030000, 8, 22) + b.prev.prev.pursuit(4010040000, 8, 30)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"


def check():
    test = seeds(DESIGN)
    training = seeds(blocks(0) + blocks(1))
    old = seeds(archive.DESIGN + list(archive.PREVIOUS))
    if (
        len(test) != sum(z[3] for z in DESIGN)
        or test & (training | old)
        or training & old
    ):
        raise ValueError("Repeated seed")
    if kits(test, True) & kits(training, False):
        raise ValueError("Training kit repeated")
    with patch.object(archive, "DESIGN", DESIGN):
        pool, info = archive.check()
    if pool[1] != BASE:
        raise ValueError("Wrong incumbent")
    info["previousTestKits"] = len(kits(test, True) & kits(old, True))
    return [BASE, fit()], info


def validate(block, rows):
    venue, cell, start, n = block
    direct = block in DIRECT
    frozen = block in FROZEN
    cells = [cell, "pursuit" + cell[-2:]] if frozen else [cell]
    arms = (
        [(0, RIVAL, b.CANDIDATE), (0, b.CANDIDATE, RIVAL)]
        if direct
        else list(product((0, 1), [b.CANDIDATE], b.RIVALS))
    )
    expected = set(product(range(start, start + n), (0, 1), cells, arms))
    starts = {}
    roles = {}
    for r in rows:
        s, side, c, t, a, o = [
            r[k] for k in ("seed", "side", "cell", "trial", "arm", "rival")
        ]
        expected.remove((s, side, c, (t, a, o)))
        if (
            r["panel"] != venue
            or r["escape"] != frozen
            or any(
                r[k]
                for k in (
                    "collect",
                    "samples",
                    "grad",
                    "errors",
                    "premature",
                    "violations",
                    "unconfirmed",
                )
            )
            or r.get("fork")
            or (venue == "wilderness" and r["skull"])
        ):
            raise ValueError("Invalid fight")
        label, x, y = prior.outfits(s, True)
        opening = r["kit"], r["opening"]
        if (
            starts.setdefault((s, side), opening) != opening
            or r["loadout"] != label
            or x
            and r["kit"] != b.parity.digest([y, x] if side else [x, y])
        ):
            raise ValueError("Wrong start")
        if frozen:
            sig = {k: v for k, v in r.items() if k != "trial"}
            if roles.setdefault((s, side, c, o), sig) != sig:
                raise ValueError("Changed frozen role")
        if (frozen or (a == RIVAL if direct else t == 0)) and r.get("retryLog"):
            raise ValueError("Retry leaked")
    if expected:
        raise ValueError("Missing match")


def context():
    return patch.multiple(
        observer,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        stage=stage,
        validate=validate,
    )


def run(index):
    pool, _ = check()
    FOLDER.mkdir(exist_ok=True)
    schedule = (
        [MATCH[:2], MATCH[2:4], FROZEN[:2], FROZEN[2:], DIRECT[:2], DIRECT[2:4]]
        if index == 0
        else [MATCH[4:], DIRECT[4:]]
    )
    with context():
        for group in schedule:
            observer.evaluate(group, pool)


def report():
    pool, info = check()
    groups = {}
    count = 0
    with context():
        for block in DESIGN:
            rows = read(observer.path(block))
            validate(block, rows)
            count += len(rows)
            for r in rows:
                venue = r["panel"]
                if block in DIRECT:
                    r = dict(r, trial=int(r["arm"] == b.CANDIDATE), rival="direct")
                    keys = ["direct", "direct/" + venue]
                elif block in FROZEN:
                    keys = [r["cell"][:-2]]
                else:
                    keys = ["combat", venue, r["loadout"], "opponent/" + r["rival"]]
                    if r["loadout"] == "competing":
                        keys.append("competing/" + venue)
                for k in keys:
                    groups.setdefault(k, []).append(r)
        files = [observer.path(block) for block in DESIGN]
    stats = {k: observer.compare(rows) for k, rows in groups.items()}
    retries = {}
    for k in ("arena", "duel", "wilderness", "direct"):
        rows = [r for r in groups[k] if r["trial"]]
        policy = pool[1]["retry"]
        retries[k] = metrics(rows, dict(limit=max(p["limit"] for p in policy.values())))
    files.extend(
        [
            OUT / "training.json",
            OUT.parent / "model.json",
            *OUT.glob("batch-*.json.gz"),
            b.ROOT / "v165_retry.py",
            b.ROOT / "v165_retry_referee.py",
        ]
    )
    files.extend(
        b.parity.REPO / b.parity.LOCK / (name + ".ts")
        for name in ("full-combat", "duel-combat", "loadout")
    )
    return dict(
        version="v16.5",
        baseline=b.parity.digest(BASE),
        seeds=len(seeds(DESIGN)),
        fights=count,
        blocks=list(map(list, DESIGN)),
        kits=info,
        comparison=stats,
        retries=retries,
        hashes={
            str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)
        },
    )


def verify_saved(result):
    # The original report pins the sources at 56c4a5a. Recompute its data and
    # outcomes independently of later source revisions, which have their own manifest.
    path = FOLDER / "comparison.json"
    if (
        b.parity.sha(path)
        != "a66b064f459ae48c1d29dbe66fc1abd9216e49250d183fd00bf5ed75a5ff3135"
    ):
        raise ValueError("Changed archived v16.5 record")

    def records(x):
        return dict(
            x,
            hashes={
                k: v for k, v in x["hashes"].items() if not k.endswith((".py", ".ts"))
            },
        )

    if records(result) != records(b.parity.read(path)):
        raise ValueError("Referee report mismatch")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no args for verification")
    if args == ["run"]:
        run(0)
        run(1)
    result = report()
    verify_saved(result)
    print(result["retries"])
