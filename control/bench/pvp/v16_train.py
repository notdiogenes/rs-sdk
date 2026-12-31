"""Masked behavior cloning followed by on-policy self-play. No Referee inputs."""

import gzip
import json
import sys
import numpy as np
from v16_bench import OUT, parity, run, training_blocks, demonstrations

ROUNDS = 5
ACTIONS = ["melee", "ranged", "hold", "spell", "special"]


def read(p):
    with gzip.open(p) as f:
        return json.load(f)


def summary(rows):
    return dict(
        starts=len(rows),
        wins=sum(r["win"] for r in rows),
        choices=np.sum([r["choices"] for r in rows], axis=0).tolist(),
        confirmed=np.sum([r["confirmed"] for r in rows], axis=0).tolist(),
        unconfirmed=sum(r["unconfirmed"] for r in rows),
        timeouts=sum(r["timeout"] for r in rows),
    )


def batch(pairs):
    samples, advantage = zip(*pairs)
    x = np.array([s["x"] for s in samples])
    mask = (np.array([s["mask"] for s in samples])[:, None] & (1 << np.arange(5))) != 0
    labels = np.array([s["action"] for s in samples])
    if (
        x.shape != (len(samples), 28)
        or not np.isfinite(x).all()
        or not mask[np.arange(len(x)), labels].all()
    ):
        raise ValueError("Illegal observation")
    return x, mask, labels, np.array(advantage)


def gradient(w, data):
    x, mask, labels, advantage = data
    score = np.where(mask, x @ w.T, -np.inf)
    p = np.exp(score - score.max(axis=1, keepdims=True))
    p /= p.sum(axis=1, keepdims=True)
    stats = dict(
        n=len(x),
        agreement=float(np.mean(p.argmax(1) == labels)),
        loss=float(-np.log(p[np.arange(len(x)), labels]).mean()),
        byAction=np.bincount(labels, minlength=5).tolist(),
    )
    grad = ((np.eye(5)[labels] - p) * advantage[:, None]).T @ x / len(x)
    return grad, stats


def clone(rows):
    labels = [
        (s, r["seed"])
        for r in rows
        if (r["win"] or r["away"])
        and not any(
            r[k] for k in ("violations", "errors", "timeout", "dead", "premature")
        )
        for s in r["samples"]
        if s.get("ok")
    ]
    train, test = [
        batch([(s, 1.0) for s, seed in labels if (seed % 5 == 0) == hold])
        for hold in (False, True)
    ]
    w = np.zeros((5, 28))
    m = v = 0
    for i in range(1, 161):
        g = gradient(w, train)[0] - 0.001 * w
        m = 0.9 * m + 0.1 * g
        v = 0.999 * v + 0.001 * g * g
        w += 0.045 * (m / (1 - 0.9**i)) / (np.sqrt(v / (1 - 0.999**i)) + 1e-8)
    return w, dict(train=gradient(w, train)[1], validation=gradient(w, test)[1])


def improve(w, rows):
    # Monte Carlo REINFORCE. Baselines exclude this opening and its reverse seat.
    samples = []
    for panel, cell in sorted({(r["panel"], r["cell"]) for r in rows}):
        group = [r for r in rows if (r["panel"], r["cell"]) == (panel, cell)]
        for r in group:
            if r["arm"] != "v16" or r["rival"] != "v16":
                raise ValueError("Not self-play")
            baseline = np.mean(
                [parity.score(t) for t in group if t["seed"] != r["seed"]]
            )
            samples.extend((s, parity.score(r) - baseline) for s in r["samples"])
    data = batch(samples)
    g, _ = gradient(w, data)
    norm = float(np.linalg.norm(g))
    if not np.isfinite(norm) or not norm:
        raise ValueError("No policy gradient")
    return w + 0.22 * g / norm, dict(
        decisions=len(samples), gradientNorm=norm, step=0.22
    )


def verify(rows, i, w=None):
    expected = [
        (venue, cell, seed, seat)
        for venue, cell, start, n in training_blocks(i)
        for seed in range(start, start + n)
        for seat in (0, 1)
    ]
    if [(r["panel"], r["cell"], r["seed"], r["side"]) for r in rows] != expected:
        raise ValueError("Training schedule mismatch")
    actor = "v16" if i else "v15.3"
    for r in rows:
        if not r["collect"] or r["arm"] != actor or r["rival"] != actor:
            raise ValueError("Unexpected actor")
        for key, flag in (("choices", False), ("confirmed", True)):
            counts = np.bincount(
                [s["action"] for s in r["samples"] if not flag or s.get("ok")],
                minlength=5,
            )
            if counts.tolist() != r[key]:
                raise ValueError("Observation count mismatch")
        if w is None:
            continue
        # Reconstruct TypeScript sampling from each pre-update policy.
        state = r["stream"]
        for s in r["samples"]:
            state = (1664525 * state + 1013904223) & 0xFFFFFFFF
            score = w @ s["x"]
            score[(s["mask"] & (1 << np.arange(5))) == 0] = -np.inf
            p = np.exp(score - np.max(score))
            k = np.searchsorted(np.cumsum(p), state / 2**32 * p.sum(), side="right")
            if k != s["action"]:
                raise ValueError("Off-policy selection")


def train(replay):
    rows = read(OUT / "teacher.json.gz")
    verify(rows, 0)
    w, fit = clone(rows)
    report = dict(
        teacher=summary(rows),
        fit=fit,
        actions=ACTIONS,
        imitation=w.ravel().tolist(),
        rounds=[],
    )
    print(report["teacher"], fit, flush=True)
    for i in range(1, ROUNDS + 1):
        p = OUT / f"play-{i}.json.gz"
        if not replay:
            parity.save(
                p, run(training_blocks(i), [("v16", "v16")], w.ravel().tolist(), True)
            )
        rows = read(p)
        verify(rows, i, w)
        w, update = improve(w, rows)
        report["rounds"].append(
            dict(
                blocks=training_blocks(i),
                **summary(rows),
                **update,
                weights=w.ravel().tolist(),
            )
        )
        print(i, summary(rows), update, flush=True)
    model = dict(schema="v16-attack-v1", actions=ACTIONS, weights=w.ravel().tolist())
    for name, obj in [("model", model), ("training", report)]:
        p = OUT / (name + ".json")
        payload = json.dumps(obj, indent=2, allow_nan=False) + "\n"
        if replay:
            if payload != p.read_text():
                raise ValueError("Replay mismatch " + name)
        else:
            p.write_text(payload)


if __name__ == "__main__":
    if sys.argv[1:] == ["train"]:
        demonstrations()
    elif sys.argv[1:] not in ([], ["selfplay"]):
        raise SystemExit("train, selfplay or no arguments to verify")
    train(not sys.argv[1:])
