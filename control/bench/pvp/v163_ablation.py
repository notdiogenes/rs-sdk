"""Cross the two checkpoints' attack and movement parameters against v16.2."""

from unittest.mock import patch
import sys
import json

import v163_bench as b
from v163_referee import DESIGN, FOLDER, check, path, read, score

BLOCKS = [block for block in DESIGN if block[1].startswith("escape")]


def crossed(roles, component):
    if component not in ("attack", "motion"):
        raise ValueError("Unknown component")
    return {
        role: {
            k: roles[role][k] if k == component else b.PARENT[k]
            for k in ("attack", "motion")
        }
        for role in b.ROLES
    }


def evaluate(model):
    FOLDER.mkdir(exist_ok=True)
    for name in ("attack", "motion"):
        with patch.object(
            b,
            "matches",
            lambda escape, training: [
                (b.CANDIDATE, b.CONTROL),
                (b.CONTROL, b.CANDIDATE),
            ],
        ):
            rows = sum(b.run(BLOCKS, crossed(model["roles"], name)), [])
        b.parity.save(
            FOLDER / (name + ".json.gz"), [r for r in rows if r["arm"] == b.CANDIDATE]
        )


def key(r):
    return r["panel"], r["cell"], r["seed"], r["side"]


def report():
    raw = sum([read(path(block)) for block in BLOCKS], [])
    groups = {
        name: [r for r in raw if r["rival"] == b.CONTROL and r["arm"] == arm]
        for name, arm in [("parent", b.CONTROL), ("joint", b.CANDIDATE)]
    }
    for component in ("attack", "motion"):
        groups[component] = read(FOLDER / (component + ".json.gz"))
    expected = {
        (v, role + c[-2:], s, side)
        for v, c, start, n in BLOCKS
        for role in b.ROLES
        for s in range(start, start + n)
        for side in range(2)
    }
    opening = {}
    for name, rows in groups.items():
        if len(rows) != len(expected) or set(map(key, rows)) != expected:
            raise ValueError("Incomplete crossover")
        for r in rows:
            state = r["opening"], r["kit"]
            if opening.setdefault(key(r), state) != state:
                raise ValueError("Unpaired crossover")
            if (
                r["rival"] != b.CONTROL
                or r["arm"] != (b.CONTROL if name == "parent" else b.CANDIDATE)
                or r["errors"]
                or r["premature"]
                or r["violations"] != r["unconfirmed"]
                or r["collect"]
                or r["grad"]
                or r["samples"]
                or r["temperature"] != 1
            ):
                raise ValueError("Invalid crossover")

    def cell(rows, v, role):
        sub = [r for r in rows if r["panel"] == v and r["cell"].startswith(role)]
        return dict(
            starts=len(sub),
            successes=sum(map(score, sub)),
            **{
                k: sum(r[k] for r in sub)
                for k in ("timeout", "changes", "windows", "unconfirmed")
            }
        )

    return {
        v + "/" + role: {name: cell(rows, v, role) for name, rows in groups.items()}
        for v in ("arena", "wilderness")
        for role in b.ROLES
    }


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no args to verify")
    model, _ = check()
    if sys.argv[1:] == ["run"]:
        evaluate(model)
    result = report()
    dest = FOLDER / "ablation.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Crossover replay mismatch")
    for v, c in result.items():
        print(v, {k: r["successes"] for k, r in c.items()})
