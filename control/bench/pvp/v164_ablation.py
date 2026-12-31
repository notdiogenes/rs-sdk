"""Compare the new keep option and cross the two original control policies."""

import json
import sys
from unittest.mock import patch
import v164_bench as b
from v164_referee import DESIGN, FOLDER, check, read, path, score

BLOCKS = [x for x in DESIGN if x[1].startswith("escape")]
FILES = [
    FOLDER / (name + ".json.gz")
    for name in ("without-keep", "inherited-attack", "inherited-movement")
]


def evaluate(model):
    hunter = dict(model["roles"]["pursuit"], keep=None)
    pairs = [(r, b.CANDIDATE) for r in b.RIVALS]
    with patch.object(b, "matches", lambda escape, training: pairs):
        groups = b.run(
            BLOCKS,
            [
                hunter,
                dict(
                    attack=[0.0] * 140,
                    keep=[1.0] + [0.0] * 27,
                    motion=b.HUNTER["motion"],
                ),
                dict(b.HUNTER, keep=None, motion=None),
            ],
        )
    rows = [r for g in groups for r in g if r["arm"] == b.CANDIDATE]
    for i, file in enumerate(FILES):
        b.parity.save(file, [r for r in rows if r["trial"] == i])


def index(rows, trial=0):
    expected = {
        (v, "pursuit" + c[-2:], s, side, rival)
        for v, c, start, n in BLOCKS
        for s in range(start, start + n)
        for side in (0, 1)
        for rival in b.RIVALS
    }
    data = {}
    for r in rows:
        key = (r["panel"], r["cell"], r["seed"], r["side"], r["rival"])
        expected.remove(key)
        if (
            r["arm"] != b.CANDIDATE
            or r["collect"]
            or r["grad"]
            or r["samples"]
            or r["premature"]
            or r["errors"]
            or r["violations"] != r["unconfirmed"]
            or r["win"] != r["score"]
            or r["trial"] != trial
            or r["temperature"] != 1
            or (r["panel"] == "wilderness" and r["skull"])
        ):
            raise ValueError("Invalid crossover match")
        data[key] = r
    if expected:
        raise ValueError("Incomplete crossover")
    return data


def report():
    actual = index(
        r
        for block in BLOCKS
        for r in read(path(block))
        if r["arm"] == b.CANDIDATE and r["cell"].startswith("pursuit")
    )
    off, attack, motion = [index(read(file), i) for i, file in enumerate(FILES)]
    if any(
        off[k]["retained"]
        or motion[k]["retained"]
        or motion[k]["windows"]
        or sum(attack[k]["choices"])
        or any(
            case[k][f] != r[f]
            for case in (off, attack, motion)
            for f in ("kit", "opening", "loadout")
        )
        for k, r in actual.items()
    ):
        raise ValueError("Crossover mismatch")
    out = {}
    for venue in ("arena", "wilderness"):
        keys = [k for k in actual if k[0] == venue]
        out[venue] = dict(
            starts=len(keys),
            enabled=sum(score(actual[k]) for k in keys),
            inheritedAttack=sum(score(attack[k]) for k in keys),
            inheritedMovement=sum(score(motion[k]) for k in keys),
            disabled=sum(score(off[k]) for k in keys),
            gained=sum(score(actual[k]) > score(off[k]) for k in keys),
            lost=sum(score(actual[k]) < score(off[k]) for k in keys),
            retained=sum(actual[k]["retained"] for k in keys),
            changedStarts=sum(actual[k]["actions"] != off[k]["actions"] for k in keys),
        )
    return out


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no args to verify")
    model, _ = check()
    if sys.argv[1:] == ["run"]:
        evaluate(model)
    result = report()
    dest = FOLDER / "ablation.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Crossover replay mismatch")
    print(result)
