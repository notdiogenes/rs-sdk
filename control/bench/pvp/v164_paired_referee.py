"""Fresh matched and direct fights for the conservative selector."""

import json, sys
from unittest.mock import patch
import v164_paired as train
import v164_context_referee as previous
from v164_paired import BASE, b, observer, prior, read, OUT, learn, context as parent
from v164_equipment import seeds

first = previous.first
PREVIOUS_DESIGN = tuple(previous.DESIGN)

MATCH = observer.fields(3910000000, 64)
DIRECT = observer.fields(3911000000, 16)
FROZEN = b.prev.prev.pursuit(3910030000, 8, 22) + b.prev.prev.pursuit(3910040000, 8, 30)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"


def check():
    test = seeds(DESIGN)
    sessions = seeds(sum([parent.blocks(i) for i in range(8)], []))
    fresh = seeds(sum([train.schedule(i) for i in range(4)], []))
    with patch.object(first, "DESIGN", DESIGN):
        info = first.partition()
    earlier = seeds(
        list(PREVIOUS_DESIGN) + first.DESIGN + first.past.DESIGN + observer.DESIGN
    )
    if test & (sessions | fresh | earlier) or fresh & (sessions | earlier):
        raise ValueError("Repeated seed")
    if first.past.kits(test, True) & first.past.kits(sessions | fresh, False):
        raise ValueError("Repeated kit")
    info["previousTestKits"] = len(
        first.past.kits(earlier, True) & first.past.kits(test, True)
    )
    return [BASE, train.fit(False)], info


def context():
    return patch.multiple(
        observer,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        stage=train.stage,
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
        for blocks in schedule:
            observer.evaluate(blocks, pool)


def audit():
    model = b.parity.read(OUT / "model.json")
    choices = {}
    fallback = 0
    with context():
        for block in MATCH:
            rows = read(observer.path(block))
            arms = {
                (r["side"], r["seed"], r["rival"]): r for r in rows if r["trial"] == 0
            }
            for r in rows:
                if not r["trial"]:
                    continue
                key = r["side"], r["seed"], r["rival"]
                x = arms.pop(key)
                if "stock" not in r:
                    if r["actions"] or r.get("expert") is not None:
                        raise ValueError("Missing observation")
                    j = 0
                else:
                    j = parent.select(r["stock"], model["tree"])
                    if r.get("expert") != j:
                        raise ValueError("Wrong policy")
                choices[str(j)] = choices.get(str(j), 0) + 1
                if not j:
                    if r["revised"] or any(
                        x[k] != r[k]
                        for k in (
                            "win",
                            "actions",
                            "ticks",
                            "timeout",
                            "dead",
                            "damage",
                        )
                    ):
                        raise ValueError(("Fallback changed", key))
                    fallback += 1
            if arms:
                raise ValueError("Missing match")
    return dict(choices=choices, exactFallback=fallback)


def report():
    with patch.multiple(
        previous,
        DESIGN=DESIGN,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        context=context,
        check=check,
    ):
        result = previous.report()
    result["routing"] = audit()
    files = [
        *OUT.glob("round*.json.gz"),
        OUT / "model.json",
        b.ROOT / "v164_paired.py",
        b.ROOT / "v164_paired_referee.py",
    ]
    result["hashes"].update(
        {str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)}
    )
    return result


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no arguments for replay")
    if args == ["run"]:
        for i in range(2):
            run(i)
    result = report()
    dest = FOLDER / "comparison.json"
    if args:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Replay mismatch")
    print(result["checks"], result["passed"])
