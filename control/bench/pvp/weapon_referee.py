"""Fresh paired and direct Referee comparisons with patched v16.5."""

from unittest.mock import patch
from collections import Counter
import json, sys
import v165_retry_referee as old
from v165_retry_referee import observer, b, seeds, archive, RIVAL, read
from v164_long_referee import kits
from weapon_select import select, BLOCKS
from weapon_train import stage, PARENT, OUT, prior

MATCH = observer.fields(4040000000, 48)
DIRECT = observer.fields(4041000000, 16)
FROZEN = b.prev.prev.pursuit(4040030000, 8, 22) + b.prev.prev.pursuit(4040040000, 8, 30)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"


def check():
    test = seeds(DESIGN)
    train = (
        seeds(BLOCKS)
        | set(range(4030000000, 4030000032))
        | set(range(4030010000, 4030010032))
    )
    earlier = seeds(old.DESIGN + archive.DESIGN + list(archive.PREVIOUS)) | set(
        range(4020000000, 4020210000)
    )
    if (
        len(test) != sum(z[3] for z in DESIGN)
        or test & (train | earlier)
        or train & earlier
    ):
        raise ValueError("Referee seed overlap")
    with patch.object(old, "DESIGN", DESIGN):
        pool, info = old.check()
    if pool[1] != PARENT:
        raise ValueError("Wrong patched baseline")
    seen = {
        observer.judge.identity(k) for s in train for k in prior.competing(s, True)[1:]
    }
    info["repeatedTrainingKits"] = len(kits(test, True) & seen)
    return [PARENT, select()], info


def validate(block, rows):
    # Both arms use the released retry schedule. Only the candidate may make weapon decisions.
    for x in rows:
        base = x["arm"] == RIVAL if block in DIRECT else x["trial"] == 0
        if (block in FROZEN or base) and x.get("weaponLog"):
            raise ValueError("Candidate leakage")
        if block in FROZEN and x.get("retryLog"):
            raise ValueError("Changed frozen controller")
    with patch.multiple(old, DIRECT=DIRECT, FROZEN=FROZEN):
        old.validate(block, [dict(x, retryLog=None) for x in rows])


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
    checks = observer.gate(stats)
    files.extend([OUT / "training.json", OUT / "validation.json"])
    files.extend(
        [
            *OUT.glob("*.json.gz"),
            *(b.ROOT / f"weapon_{k}.py" for k in ("train", "select", "referee")),
            OUT.parent / "model.json",
            OUT.parent / "retry/training.json",
        ]
    )
    files.extend(
        b.parity.REPO / b.parity.LOCK / (k + ".ts")
        for k in (
            "weapon-plan",
            "duel-client",
            "fleet-fixture",
            "full-combat",
            "duel-combat",
            "loadout",
            "duel-port",
        )
    )
    files.append(b.parity.REPO / b.parity.DUEL)
    logs = {}
    for venue in ("arena", "duel", "wilderness", "direct"):
        events = Counter()
        for x in groups[venue]:
            if x["trial"]:
                events.update(x.get("weaponLog", {}))
        logs[venue] = dict(events)
    return dict(
        baseline=b.parity.digest(PARENT),
        candidate=b.parity.digest(pool[1]),
        seeds=len(seeds(DESIGN)),
        fights=count,
        blocks=list(map(list, DESIGN)),
        kits=info,
        comparison=stats,
        weaponActions=logs,
        checks=checks,
        passed=all(checks.values()),
        hashes={
            str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)
        },
    )


def verify_saved(result):
    # Preserve the exact release manifest, including original engine identities.
    path = FOLDER / "comparison.json"
    if (
        b.parity.sha(path)
        != "5355cc8a688f40e2d86a94095086a99c7c9342ea62ca2135417b026991d13aeb"
    ):
        raise ValueError("Changed historical weapon report")
    saved = b.parity.read(path)

    # Current engine sources are fingerprinted by context_referee. Recompute
    # every fight, checkpoint and training data hash and the full comparison here.
    def evidence(report):
        return dict(
            report,
            hashes={
                p: h
                for p, h in report["hashes"].items()
                if not p.endswith(".ts") and not p.endswith("/weapon_referee.py")
            },
        )

    if evidence(result) != evidence(saved):
        raise ValueError("Weapon report mismatch")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or verify")
    if args == ["run"]:
        run(0)
        run(1)
    result = report()
    verify_saved(result)
    print(result["checks"])
