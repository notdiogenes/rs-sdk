"""Movement-only REINFORCE. Each opening gets multiple independent rollouts."""

import json
import sys
from collections import defaultdict
import numpy as np
import v162_bench as b
from v161_referee import read
from v161_train import objective

ROUNDS = 6


def reduce(rows):
    out = []
    for r in rows:
        if r["arm"] == b.CONTROL:
            if r["grad"] or r["rival"] != b.CANDIDATE:
                raise ValueError("Runner exploration")
            continue
        r.pop("samples")
        r["grad"] = [round(g, 7) for g in r["grad"]]
        out.append(r)
    return out


def update(model, rows, blocks):
    groups = defaultdict(list)
    expected = {
        (v, "pursuit" + c[-2:], s, side, i)
        for v, c, start, n in blocks
        for s in range(start, start + n)
        for side in range(2)
        for i in range(b.DRAWS)
    }
    for r in rows:
        s, side, i = r["seed"], r["side"], r["trial"]
        key = (r["panel"], r["cell"], s, side)
        expected.remove((*key, i))
        if (
            r["arm"] != b.CANDIDATE
            or r["rival"] != b.CONTROL
            or not r["collect"]
            or r["stream"] != b.stream(s, side, i) ^ 0x6AB275F3
            or len(r["grad"]) != (220 if r["windows"] else 0)
            or r["win"] != r["score"]
            or r["temperature"] != 1
        ):
            raise ValueError("Invalid training pair")
        groups[key].append(r)
    if expected:
        raise ValueError("Incomplete training batch")
    gradient = np.zeros(220)
    mixed = 0
    for group in groups.values():
        if len({(r["kit"], tuple(r["opening"])) for r in group}) != 1:
            raise ValueError("Changed opening")
        rewards = list(map(objective, group))
        mixed += int(min(rewards) != max(rewards))
        for r, reward in zip(group, rewards):
            baseline = (sum(rewards) - reward) / (len(group) - 1)
            if r["grad"]:
                gradient += (reward - baseline) * np.array(r["grad"])
    norm = np.linalg.norm(gradient)
    if not np.isfinite(norm):
        raise ValueError("Invalid gradient")
    motion = np.array(model["motion"])
    if norm:
        motion += 0.35 * gradient / norm
    stats = dict(
        starts=len(rows),
        openings=len(groups),
        mixed=mixed,
        **{
            k: sum(r[k] for r in rows)
            for k in (
                "win",
                "away",
                "timeout",
                "changes",
                "windows",
                "violations",
                "errors",
            )
        },
    )
    return dict(model, motion=motion.tolist()), stats


def train(simulate):
    b.OUT.mkdir(exist_ok=True)
    model = b.PARENT
    history = []
    for i in range(1, ROUNDS + 1):
        blocks = b.schedule(i)
        p = b.OUT / f"round-{i}.json.gz"
        if simulate:
            b.parity.save(p, reduce(sum(b.run(blocks, model, True), [])))
        model, stats = update(model, read(p), blocks)
        print(i, stats, flush=True)
        history.append(dict(blocks=blocks, stats=stats, motion=model["motion"]))
    p = b.OUT / "training.json"
    payload = json.dumps(history, indent=2, allow_nan=False) + "\n"
    if simulate:
        p.write_text(payload)
    elif p.read_text() != payload:
        raise ValueError("Replay mismatch")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no args to replay")
    train(bool(sys.argv[1:]))
