"""Cross the two movement checkpoints and temperatures on the same pursuit openings."""

from unittest.mock import patch
import sys
import json
import v162_bench as b
from v162_referee import DESIGN, FOLDER, check, path, read, stats

BLOCKS = [block for block in DESIGN if block[1].startswith("escape")]


def cases(model):
    return {
        "parent_hot": dict(b.PARENT, temperature=model["temperature"]),
        "student_cold": dict(model, temperature=b.PARENT["temperature"]),
    }


def evaluate(model):
    for name, checkpoint in cases(model).items():
        with patch.object(
            b, "matches", lambda escape, training: [(b.CONTROL, b.CANDIDATE)]
        ):
            rows = sum(b.run(BLOCKS, checkpoint), [])
        data = [r for r in rows if r["cell"].startswith("pursuit")]
        b.parity.save(FOLDER / (name + ".json.gz"), data)


def key(r):
    return (r["panel"], r["cell"], r["seed"], r["side"])


def report(model):
    primary = sum([read(path(block)) for block in BLOCKS], [])
    groups = {
        name: [
            r
            for r in primary
            if r["cell"].startswith("pursuit")
            and r["rival"] == b.CONTROL
            and r["arm"] == arm
        ]
        for name, arm in [("parent_cold", b.CONTROL), ("student_hot", b.CANDIDATE)]
    }
    for name, checkpoint in cases(model).items():
        group = read(FOLDER / (name + ".json.gz"))
        if any(
            r["temperature"] != checkpoint["temperature"]
            or r["arm"] != b.CANDIDATE
            or r["rival"] != b.CONTROL
            for r in group
        ):
            raise ValueError("Wrong crossover assignment")
        groups[name] = group
    ref = {key(r): (r["opening"], r["kit"]) for r in groups["parent_cold"]}
    if len(ref) != 128:
        raise ValueError("Missing pursuit openings")
    for group in groups.values():
        if (
            len(group) != len(ref)
            or {key(r): (r["opening"], r["kit"]) for r in group} != ref
        ):
            raise ValueError("Unpaired crossover")
        if any(
            r["errors"]
            or r["violations"]
            or r["premature"]
            or r["collect"]
            or r["grad"]
            or r["samples"]
            or r["win"] != r["score"]
            for r in group
        ):
            raise ValueError("Invalid crossover observation")
    return {
        venue: {
            name: stats([r for r in group if r["panel"] == venue])
            for name, group in groups.items()
        }
        for venue in ("arena", "wilderness")
    }


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no args to verify")
    model, _ = check()
    if sys.argv[1:] == ["run"]:
        evaluate(model)
    result = report(model)
    dest = FOLDER / "ablation.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Crossover mismatch")
    for v, g in result.items():
        print(
            v, {name: (stats_["win"], stats_["changes"]) for name, stats_ in g.items()}
        )
