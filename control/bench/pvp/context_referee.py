"""Fresh qualification with paired maul and original inventory panels."""

from collections import Counter
from unittest.mock import patch
import sys, json
import weapon_referee as prev
from weapon_referee import observer, b, seeds, read, prior, RIVAL
from context_train import TRAIN, VALID, OUT, PARENT, select, stage, add_maul, outfits

MATCH = observer.fields(4060000000, 48)
DIRECT = observer.fields(4061000000, 16)
FROZEN = b.prev.prev.pursuit(4060030000, 8, 22) + b.prev.prev.pursuit(4060040000, 8, 30)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"
original = prior.outfits


def held(seed, testing):
    label, x, y = original(seed, testing)
    if label == "competing" and seed % 4 < 2:
        add_maul(x)
        add_maul(y)
    return label, x, y


def check():
    train = seeds(TRAIN + VALID)
    test = seeds(DESIGN)
    if (
        len(train | test) != sum(z[3] for z in TRAIN + VALID + DESIGN)
        or min(train | test) < 4050000000
        or (train | test) & seeds(prev.DESIGN)
    ):
        raise ValueError("Referee overlap")
    if PARENT != prev.PARENT:
        raise ValueError("Wrong parent")
    training = {observer.judge.identity(k) for s in train for k in outfits(s, True)[1:]}
    evaluation = {
        observer.judge.identity(k) for s in test if s % 8 < 6 for k in held(s, True)[1:]
    }
    return [PARENT, select()], dict(
        kits=len(evaluation), repeatedTrainingKits=len(evaluation & training)
    )


def validate(block, rows):
    with patch.multiple(prev, DIRECT=DIRECT, FROZEN=FROZEN), patch.object(
        prior, "outfits", held
    ):
        prev.validate(block, rows)


def context():
    return patch.multiple(
        observer,
        outfits=held,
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
                        keys.append(
                            "maul" if r["seed"] % 4 < 2 else "originalCompeting"
                        )
                for k in keys:
                    groups.setdefault(k, []).append(r)
        files = [observer.path(block) for block in DESIGN]
    stats = {k: observer.compare(rows) for k, rows in groups.items()}
    checks = observer.gate(stats)
    files.extend(
        [
            OUT / "training.json",
            *OUT.glob("*.json.gz"),
            OUT.parent / "model.json",
            OUT.parent / "retry/training.json",
            *(
                b.ROOT / f"{k}.py"
                for k in (
                    "context_train",
                    "context_referee",
                    "weapon_train",
                    "weapon_referee",
                    "v165_retry_referee",
                )
            ),
        ]
    )
    files.extend(
        b.parity.REPO / b.parity.LOCK / (k + ".ts")
        for k in (
            "context-weapons",
            "weapon-plan",
            "duel-port",
            "duel-client",
            "combat-audit",
            "duel-combat",
            "fleet-fixture",
            "full-combat",
            "tactics",
        )
    )
    files.append(b.parity.REPO / b.parity.DUEL)
    logs = {}
    for key in (
        "combat",
        "duel",
        "arena",
        "wilderness",
        "maul",
        "originalCompeting",
        "direct",
    ):
        rows = [x for x in groups[key] if x["trial"]]
        usage, actions = Counter(), Counter()
        for x in rows:
            usage.update(x.get("energyUse", {}))
            actions.update(x.get("weaponLog", {}))

        logs[key] = dict(
            actions=dict(actions),
            energyUse=dict(usage),
            starts=sum(bool(r.get("seen")) for r in rows),
            changed=sum(sum(c > 0 for c in r.get("seen", [])) > 1 for r in rows),
        )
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


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or verify")
    if args == ["run"]:
        run(0)
        run(1)
    result = report()
    path = FOLDER / "comparison.json"
    if args:
        path.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(path):
        raise ValueError("Referee mismatch")
    print(result["checks"])
