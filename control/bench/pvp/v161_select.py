"""Fit one global sampling temperature using only development outcomes."""

import sys
import json
from v161_bench import OUT, CALIBRATION, TEMPERATURES, run, parity
from v161_train import read, objective


def calibrate(simulate):
    checkpoint = parity.read(OUT / "training.json")[-1]
    model = dict(
        schema="v16.1-motion-v1",
        attack=checkpoint["attack"],
        motion=checkpoint["motion"],
    )
    p = OUT / "calibration.json.gz"
    if simulate:
        rows = sum(run(CALIBRATION, dict(model, tune=TEMPERATURES), False), [])
        parity.save(p, [r for r in rows if r["arm"] == "v16.1"])
    rows = read(p)
    stats = []
    for temp in TEMPERATURES:
        rs = [r for r in rows if r["temperature"] == temp]
        if len(rs) != 224 or any(r["rival"] != "v16" or r["collect"] for r in rs):
            raise ValueError("Incomplete development block")
        stats.append(
            dict(
                temperature=temp,
                starts=len(rs),
                score=sum(map(objective, rs)) / len(rs),
                **{
                    k: sum(r[k] for r in rs)
                    for k in ("timeout", "changes", "windows", "win", "violations")
                }
            )
        )
    model["temperature"] = max(stats, key=lambda s: s["score"])["temperature"]
    for name, obj in (
        ("selection", dict(blocks=[list(b) for b in CALIBRATION], results=stats)),
        ("model", model),
    ):
        file = OUT / (name + ".json")
        if simulate:
            file.write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")
        elif parity.read(file) != obj:
            raise ValueError("Selection mismatch")
    print(stats, model["temperature"])


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"]):
        raise SystemExit("run or no arguments to verify")
    calibrate(bool(sys.argv[1:]))
