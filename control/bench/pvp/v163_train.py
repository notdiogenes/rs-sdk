"""Joint policy gradients using role-specific matched terminal rewards."""

from collections import defaultdict
import json
import sys

import numpy as np
import v163_bench as b
from v161_referee import read


def reward(r, role):
    if r["violations"] or r["errors"] or r["timeout"] or r["premature"]:
        return 0
    return int(r["away"] and not r["dead"]) if role == "escape" else int(r["win"])


def reduce(rows):
    kept = []
    for r in rows:
        if r["arm"] == b.CONTROL:
            if r["grad"] or r["rival"] != b.CANDIDATE:
                raise ValueError("Opponent exploration")
            continue
        r["grad"] = [round(v, 7) for v in r["grad"]]
        kept.append(r)
    return kept


def attack_gradient(weights, row):
    w = np.array(weights).reshape(5, -1)
    gradient = np.zeros_like(w)
    state = row["stream"]
    for s in row["samples"]:
        state = (1664525 * state + 1013904223) & 0xFFFFFFFF
        scores = w @ s["x"]
        scores[(s["mask"] & (1 << np.arange(5))) == 0] = -np.inf
        p = np.exp(scores - np.max(scores))
        if (
            np.searchsorted(np.cumsum(p), state / 2**32 * p.sum(), side="right")
            != s["action"]
        ):
            raise ValueError("Attack replay mismatch")
        gradient += np.outer(np.eye(5)[s["action"]] - p / p.sum(), s["x"])
    return gradient.ravel()


def step(weights, gradient, rate):
    norm = np.linalg.norm(gradient)
    if not np.isfinite(norm):
        raise ValueError("Nonfinite gradient")
    return (np.array(weights) + rate * gradient / norm).tolist() if norm else weights


def update(policy, rows, blocks, role):
    expected = {
        (v, role + c[-2:], s, side, i)
        for v, c, start, n in blocks
        for s in range(start, start + n)
        for side in (0, 1)
        for i in range(b.DRAWS)
    }
    groups = defaultdict(list)
    for r in rows:
        s, side, i = r["seed"], r["side"], r["trial"]
        key = (r["panel"], r["cell"], s, side)
        expected.remove((*key, i))
        stream = b.prev.stream(s, side, i) ^ (0 if role == "escape" else 0x6AB275F3)
        if (
            r["arm"] != b.CANDIDATE
            or r["rival"] != b.CONTROL
            or not r["collect"]
            or r["stream"] != stream
            or r["temperature"] != 1
            or not r["escape"]
            or len(r["grad"]) != (220 if r["windows"] else 0)
            or len(r["samples"]) != sum(r["choices"])
        ):
            raise ValueError("Invalid training record")
        groups[key].append(r)
    if expected:
        raise ValueError("Missing attempts")
    motion = np.zeros(220)
    attack = np.zeros(140)
    mixed = 0
    for group in groups.values():
        if len({(r["kit"], tuple(r["opening"])) for r in group}) != 1:
            raise ValueError("Changed opening")
        values = [reward(r, role) for r in group]
        mixed += int(min(values) != max(values))
        for r, y in zip(group, values):
            advantage = y - (sum(values) - y) / (len(values) - 1)
            attack += advantage * attack_gradient(policy["attack"], r)
            if r["grad"]:
                motion += advantage * np.array(r["grad"])
    model = dict(
        attack=step(policy["attack"], attack, 0.16),
        motion=step(policy["motion"], motion, 0.35),
    )
    return model, dict(
        starts=len(rows),
        mixed=mixed,
        success=sum(reward(r, role) for r in rows),
        attacks=sum(len(r["samples"]) for r in rows),
        **{
            k: sum(r[k] for r in rows)
            for k in ("windows", "changes", "timeout", "violations", "errors")
        },
    )


def train(simulate):
    b.OUT.mkdir(exist_ok=True)
    roles = b.initial()
    history = []
    for i in range(1, b.ROUNDS + 1):
        blocks = b.schedule(i)
        p = b.OUT / f"round-{i}.json.gz"
        if simulate:
            b.parity.save(p, reduce(sum(b.run(blocks, roles, True), [])))
        rows = read(p)
        if len(rows) != 288:
            raise ValueError("Unexpected batch size")
        stats = {}
        for role in b.ROLES:
            group = [r for r in rows if r["cell"].startswith(role)]
            roles[role], stats[role] = update(roles[role], group, blocks, role)
            print(i, role, stats[role], flush=True)
        history.append(dict(blocks=blocks, stats=stats, roles=roles.copy()))
    for name, obj in [
        ("training", history),
        ("model", dict(schema="v16.3-joint-v1", roles=roles, temperature=1.0)),
    ]:
        payload = json.dumps(obj, indent=2, allow_nan=False) + "\n"
        p = b.OUT / (name + ".json")
        if simulate:
            p.write_text(payload)
        elif p.read_text() != payload:
            raise ValueError("Training replay mismatch")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no args to replay")
    train(bool(sys.argv[1:]))
