"""Choose a movement temperature using a separate set of pursuit matches."""

import sys
import json
from collections import defaultdict
import v162_bench as b
from v161_train import objective, read


def choose(simulate):
    history = b.parity.read(b.OUT / "training.json")
    model = dict(b.PARENT, schema="v16.2-motion-v1", motion=history[-1]["motion"])
    p = b.OUT / "development.json.gz"
    if simulate:
        rows = sum(b.run(b.DEVELOPMENT, dict(model, temps=b.TEMPERATURES)), [])
        b.parity.save(p, [r for r in rows if r["arm"] == b.CANDIDATE])
    rows = read(p)
    expected = {
        (v, "pursuit" + c[-2:], s, side, temp)
        for v, c, start, n in b.DEVELOPMENT
        for s in range(start, start + n)
        for side in range(2)
        for temp in b.TEMPERATURES
    }
    openings = defaultdict(set)
    for r in rows:
        key = (r["panel"], r["cell"], r["seed"], r["side"])
        expected.remove((*key, r["temperature"]))
        openings[key].add((tuple(r["opening"]), r["kit"]))
        if (
            r["collect"]
            or r["grad"]
            or r["samples"]
            or r["rival"] != b.CONTROL
            or r["arm"] != b.CANDIDATE
            or r["violations"]
            or r["errors"]
        ):
            raise ValueError("Unexpected development match")
    if expected or any(len(g) != 1 for g in openings.values()):
        raise ValueError("Mismatched openings")
    results = []
    for t in b.TEMPERATURES:
        group = [r for r in rows if r["temperature"] == t]
        results.append(
            dict(
                temperature=t,
                starts=len(group),
                score=sum(map(objective, group)) / len(group),
                **{
                    k: sum(r[k] for r in group)
                    for k in ("win", "away", "timeout", "changes", "windows")
                }
            )
        )
    model["temperature"] = max(results, key=lambda r: r["score"])["temperature"]
    print(results, model["temperature"])
    for name, obj in [
        ("selection", dict(blocks=b.DEVELOPMENT, results=results)),
        ("model", model),
    ]:
        p = b.OUT / (name + ".json")
        payload = json.dumps(obj, indent=2, allow_nan=False) + "\n"
        if simulate:
            p.write_text(payload)
        elif p.read_text() != payload:
            raise ValueError("Selection mismatch")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"]):
        raise SystemExit("run or no args to replay")
    choose(bool(sys.argv[1:]))
