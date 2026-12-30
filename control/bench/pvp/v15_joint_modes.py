"""Fixed-observation check of mode sensitivity. No outcomes are simulated here."""

import argparse
import gzip
import json
from pathlib import Path

import numpy as np

import v15_joint as joint


def marginal(vector, x, bonus, mode):
    w = np.asarray(vector[290:-1]).reshape(15, 56)
    if vector[:290] != joint.FROZEN[:290]:
        raise ValueError("Changed equipment scoring")
    state = x.copy()
    state[:, 1] = mode
    state[:, 44:48] = 0
    temperature = vector[-1]
    if temperature <= 0:
        raise ValueError("Expected positive temperature")
    plans = joint.prev.probs(state @ w[7:11].T / temperature)
    out = np.zeros_like(bonus)
    for i in range(4):
        state[:, 44 + i] = 1
        out += plans[:, i, None] * joint.prev.probs(
            (state @ w[:7].T + bonus) / temperature
        )
        state[:, 44 + i] = 0
    return out


def diagnose(folder, output):
    # One opening per first-round plain episode, before any update. Anchor the
    # invariant offer bonuses and legal masks to the original recorded logits.
    with gzip.open(folder / "balance/1.json.gz") as src:
        spec, rows = json.load(src)
    if spec[2]["plain"] != joint.FROZEN:
        raise ValueError("Unexpected initial policy")
    data = [
        r["audit"]["trace"][0][:66]
        for r in rows
        if r["arm"] == "plain" and r["audit"].get("trace")
    ]
    trace = np.asarray(data)
    x = trace[:, 3:59]
    scores = trace[:, 59:66]
    bonus = np.where(scores <= -999, -np.inf, scores - x @ joint.INITIAL[:7].T)
    if np.max(np.abs(bonus[:, 0])) > 0.001:
        raise ValueError("Incorrect trace alignment")
    bank = json.loads((output / "candidates.json").read_text())["balance"]
    result = {}
    for arm, vector in {"start": joint.prev.pack(joint.INITIAL, 0.15), **bank}.items():
        a, b = (marginal(vector, x, bonus, m) for m in (1, -1))
        result[arm] = {
            "differentTopFamily": int((a.argmax(1) != b.argmax(1)).sum()),
            "meanTotalVariation": float(np.abs(a - b).sum(1).mean() / 2),
            "escape": a.mean(0).tolist(),
            "deathmatch": b.mean(0).tolist(),
        }
    return {
        "openings": len(x),
        "order": ["wait", "melee", "ranged", "directMagic", "hold", "eat", "walk"],
        "policies": result,
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--output", type=Path, default=joint.ROOT)
    args = p.parse_args()
    findings = diagnose(args.folder, args.output)
    (args.output / "modes.json").write_text(
        json.dumps(findings, indent=2, allow_nan=False) + "\n"
    )
    print(findings)
