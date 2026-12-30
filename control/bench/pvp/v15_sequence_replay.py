"""Audit training from the saved on-policy rollouts, without the game server."""

import argparse
import gzip
import json
from pathlib import Path

import numpy as np

import v15_sequence_train as t


def check_sequences(rows, w):
    counts = np.zeros(3, dtype=int)
    for r in rows:
        a = r["audit"]
        trace = a.get("trace", [])
        if len(trace) != a["steps"]:
            raise ValueError("Truncated trajectory")
        if not trace:
            continue
        log = np.array([z[:58] for z in trace])
        x = log[:, 3:51]
        actions = log[:, 0].astype(int)
        if not np.all(log[np.arange(len(trace)), 51 + actions] > -1000):
            raise ValueError("Sampled masked action")
        if not np.array_equal(np.where(log[:, 1] >= 0)[0], np.arange(0, len(trace), 6)):
            raise ValueError("Wrong plan clock")
        if not np.array_equal(
            np.repeat(log[::6, 1], 6)[: len(trace)], x[:, 44:].argmax(axis=1)
        ):
            raise ValueError("Plan not retained")
        if not np.array_equal(x[1:, 20:27], np.eye(7)[actions[:-1]]):
            raise ValueError("Previous action mismatch")
        if not np.allclose(
            x[1:, 27:34],
            0.8 * x[:-1, 27:34] + 0.2 * np.eye(7)[actions[:-1]],
            atol=0.00002,
        ):
            raise ValueError("Broken memory")
        if abs(log[:, 51] - x @ w[0]).max() > 0.001:
            raise ValueError("Stale policy")
        # Counterfactual family choices at the recorded observations. Do not
        # replay consequences or infer gains from agreement/disagreement here.
        raw = log[:, 51:58]
        chosen = raw.argmax(axis=1)
        counts[0] += len(trace)
        for i, ix in enumerate(([44, 45, 46, 47], [17, 18, *range(20, 34)]), 1):
            counts[i] += np.count_nonzero(
                chosen != (raw - x[:, ix] @ w[:7, ix].T).argmax(axis=1)
            )
    return counts.tolist()


def verify(folder):
    ledger = t.q.read(t.ROOT / "training.json")
    prior, w = t.init()
    critic = np.zeros(t.WIDTH)
    evidence = []
    with gzip.open(t.ROOT / "starts.json.gz") as f:
        stored = json.load(f)
    for i in range(1, 7):
        with gzip.open(folder / str(i) / "rollout.json.gz") as f:
            data = json.load(f)
        if data["spec"]["arms"] != {"sequence": t.pack(prior, w)}:
            raise ValueError("Unexpected actor")
        rows = data["rows"]
        for r in rows:
            if r["reward"] != (
                (r["away"] + r["alive"]) / 2
                if r["cell"].startswith("escape")
                else r["win"]
            ):
                raise ValueError("Bad credit")
        n, plans, memory = check_sequences(rows, w)
        w, critic, info = t.update(rows, w, critic)
        stage = ledger["stages"][i - 1]
        if stage["weights"] != t.q.digest(t.pack(prior, w)) or any(
            info[k] != stage[k] for k in ("steps", "counts", "planCounts", "plans")
        ):
            raise ValueError("Update mismatch")
        if i % 2 == 0 and ledger["candidates"][f"step{i}"] != t.pack(prior, w):
            raise ValueError("Candidate mismatch")
        if [dict(r, stage=i) for r in rows] != [r for r in stored if r["stage"] == i]:
            raise ValueError("Ledger divergence")
        evidence.append(
            {
                "stage": i,
                "steps": n,
                "planChanged": plans,
                "memoryChanged": memory,
                "weights": stage["weights"],
            }
        )
    with gzip.open(folder / "validation/rollout.json.gz") as f:
        data = json.load(f)
    if data["spec"]["arms"] != ledger["candidates"] or data["spec"]["explore"]:
        raise ValueError("Incorrect validation policy")
    validate = [dict(r, stage=7) for r in data["rows"]]
    if validate != [r for r in stored if r["stage"] == 7]:
        raise ValueError("Incorrect validation starts")
    metrics = {
        k: t.summary([r for r in validate if r["arm"] == k])
        for k in ledger["candidates"]
    }
    best = max(metrics, key=lambda k: metrics[k]["fitness"])
    if (
        metrics != ledger["stages"][-1]
        or best != ledger["winner"]
        or t.q.read(t.ROOT / "model.json")["weights"] != ledger["candidates"][best]
    ):
        raise ValueError("Wrong selection")
    return evidence


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    result = verify(p.parse_args().folder)
    (t.ROOT / "replay.json").write_text(json.dumps(result, indent=2) + "\n")
    print(result)
