"""Wilderness-only population search with frozen, independent qualification."""

import argparse
import gzip
import json
from pathlib import Path
import signal
import sys
from unittest.mock import patch

if __name__ == "__main__":
    sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path.cwd())]

import numpy as np
import autonomous as a
import mechanics
import search_protocol
import wilderness_combat_referee as ref
import wilderness_sim as sim

ROOT = Path("runs/wilderness")
ROUNDS = 8
BASE = 3200000000
STRIDE = 2048
SPEC = dict(version=4, practice=30, levels=[22, 30], rewards=ref.VALUE, rounds=ROUNDS)


def blocks(start, count, *, practice=False):
    levels = [SPEC["practice"]] if practice else SPEC["levels"]
    size = count // len(levels)
    if count % 16 or start % 8:
        raise ValueError("Unbalanced Wilderness opening block")
    return [
        ("wilderness", "escape" + str(level), start + i * size + k, 8)
        for i, level in enumerate(levels)
        for k in range(0, size, 8)
    ]


def schedule(n):
    if not 0 <= n < 24000:
        raise ValueError("Wilderness seed range exhausted")
    start = BASE + n * STRIDE
    return (
        [blocks(start + i * 64, 64, practice=True) for i in range(ROUNDS)],
        blocks(start + 512, 128),
        blocks(start + 640, 384),
        blocks(start + 1024, 256),
    )


def checked(path, default):
    if not path.exists():
        return default
    data = a.read(path)
    if a.checkpoint_id(data["champion"]) != data["digest"]:
        raise ValueError(f"Damaged source checkpoint {path}")
    return data["champion"]


def initial(parent):
    combat = checked(parent / "autonomous/state.json", a.initial())
    pursuit = checked(
        parent / "pursuit/state.json", dict(w=a.PARENT["w"], spells=[0.0] * 67)
    )
    return dict(
        intent=[[0.0] * 24 for _ in range(3)],
        combat=mechanics.expand(a.weights(combat)),
        w=pursuit["w"],
        spells=pursuit["spells"],
    )


def specialist(base, index):
    policy = np.zeros((3, 24))
    policy[index, 0] = 1.0
    return dict(base, intent=policy.tolist())


def population(parent, seed, generation, rounds=ROUNDS):
    rng = np.random.default_rng(seed)
    pool = [parent]
    # Antithetic exploration. Two pairs specialize in the decision of when to switch.
    core = mechanics.population([parent["combat"]], seed, generation, rounds, None)
    for pair in range(4):
        scale = (0.18, 0.055, 0.08, 0.04)[pair]
        routing = rng.normal(size=(3, 24)) * scale
        motion = rng.normal(size=96) * 0.1
        spells = rng.normal(size=67) * 0.05
        for i, sign in enumerate((1, -1)):
            model = dict(
                parent,
                intent=(np.asarray(parent["intent"]) + sign * routing)
                .round(8)
                .tolist(),
            )
            if pair == 2:
                model["combat"] = a.weights(core[1 + i])
            if pair == 3:
                for k, d in (("w", motion), ("spells", spells)):
                    model[k] = (np.asarray(parent[k]) + sign * d).round(8).tolist()
            pool.append(model)
    return pool


def play(folder, design, pool, pairs, workers, stop, *, held=False, direct=()):
    direct = list(direct)
    params = dict(
        pairs=pairs,
        held=held,
        direct=[(0, 1), (1, 0)],
        threshold=direct[0][2] if direct else 2**32,
    )
    all_blocks = design + direct
    cached = a.load_stage(folder)
    if cached and (
        not (folder / "inputs.json").is_file()
        or len(cached["records"]) != len(all_blocks)
    ):
        raise ValueError("Missing manifest")
    with patch.object(a, "worker", sim.worker):
        a.simulate(folder, all_blocks, pool, params, workers, stop=stop)
    rows = []
    for block in all_blocks:
        with gzip.open(a.destination(folder, block)) as f:
            part = json.load(f)
        _, cell, start, n = block
        expected = {
            (s, d, i, j)
            for s in range(start, start + n)
            for d in (0, 1)
            for i, j in (params["direct"] if block in direct else pairs)
        }
        for r in part:
            expected.remove((r["seed"], r["side"], r["trial"], r["rival"]))
            if (
                r["level"] != int(cell[-2:])
                or not sum(r["intent"])
                or not sum(r["opponentIntent"])
            ):
                raise ValueError("Invalid Wilderness receipt")
        if expected:
            raise ValueError("Incomplete Wilderness receipt")
        rows.extend(part)
    return rows


def finish(folder, data):
    previous = a.load_stage(folder)
    if previous is None:
        a.save_stage(folder, data)
    elif any(previous[k] != json.loads(json.dumps(v)) for k, v in data.items()):
        raise ValueError("Changed Wilderness result")
    return data


def board(rows, n):
    return [ref.score([r for r in rows if r["trial"] == i]) for i in range(n)]


def ranking(scores, indices):
    return max(
        indices,
        key=lambda i: (scores[i]["points"], -scores[i]["outcomes"].get("timeout", 0)),
    )


def frozen(file, data):
    if file.exists():
        if a.read(file) != data:
            raise ValueError(f"Changed {file.name}")
    else:
        a.write(file, data)


def cycle(root, state, workers, stop):
    n = state["next"]
    folder = root / f"cycle-{n:06d}"
    training, validation, matched, direct = schedule(n)
    champion = state["champion"]
    frozen(
        folder / "search.json",
        dict(SPEC, parent=state["digest"], source=state["source"]),
    )
    frozen(folder / "lineup.json", dict(excluded=[1305]))
    history = [champion]
    for j, design in enumerate(training):
        if stop():
            raise a.Paused
        stage = folder / f"round-{j+1:02d}"
        seed = design[0][2]
        pool = population(history[-1], seed, j, len(training))
        # All candidates see the same two independently acting opponents.
        # Alternate earlier winners and frozen exploratory policies.
        earlier = [p for p in history[:-1] if p != history[-1]]
        rival = (
            earlier[(seed // 64) % len(earlier)]
            if j % 2 and earlier
            else pool[1 + (n + j) % 8]
        )
        opponents = [history[-1], rival]
        pairs = [(i, k) for i in range(len(pool)) for k in (len(pool), len(pool) + 1)]
        a.status(
            root, phase="self-play", cycle=n, generation=j + 1, rounds=len(training)
        )
        rows = play(stage, design, pool + opponents, pairs, workers, stop)
        scores = board(rows, len(pool))
        winner = ranking(scores, range(len(pool)))
        finish(stage, dict(games=len(rows), scores=scores, winner=winner))
        history.append(pool[winner])
    contenders = [champion]
    for p in history[1:]:
        if p not in contenders:
            contenders.append(p)
    if len(contenders) == 1:
        return (
            dict(outcome="screened-out", reason="Incumbent won all generations"),
            champion,
        )
    rivals = [specialist(state["origin"], j) for j in (1, 2)] + [champion]
    a.status(root, phase="validation", cycle=n)
    stage = folder / "validation"
    count = len(contenders)
    ids = list(range(count, count + len(rivals)))
    rows = play(
        stage,
        validation,
        contenders + rivals,
        [(i, j) for i in range(count) for j in ids],
        workers,
        stop,
        held=True,
    )
    scores = board(rows, count)
    eligible = []
    for i in range(1, count):
        compare = [
            dict(r, trial=int(r["trial"] == i)) for r in rows if r["trial"] in (0, i)
        ]
        paired, groups = ref.matched(compare, ids)
        values = np.array(list(paired.values()))
        if (
            values.mean() > values.std(ddof=1) / np.sqrt(len(values))
            and all(min(v.values()) >= 0 for v in groups.values())
            and scores[i]["outcomes"].get("timeout", 0)
            <= scores[0]["outcomes"].get("timeout", 0)
        ):
            eligible.append(i)
    selected = ranking(scores, eligible) if eligible else None
    finish(stage, dict(games=len(rows), scores=scores, winner=selected))
    if selected is None:
        return dict(outcome="screened-out"), champion
    candidate = contenders[selected]
    frozen(folder / "candidate.json", candidate)
    if stop():
        raise a.Paused
    a.status(root, phase="referee", cycle=n)
    verdict = qualify(
        folder / "referee", champion, candidate, rivals, matched, direct, workers, stop
    )
    passed = verdict["passed"]
    return dict(
        outcome="retained" if passed else "rejected",
        candidate=a.checkpoint_id(candidate),
        checks=verdict["checks"],
    ), (candidate if passed else champion)


def qualify(folder, champion, candidate, rivals, matched, direct, workers, stop):
    ids = list(range(2, len(rivals) + 2))
    rows = play(
        folder,
        matched,
        [champion, candidate] + rivals,
        [(i, j) for i in (0, 1) for j in ids],
        workers,
        stop,
        held=True,
        direct=direct,
    )
    first = direct[0][2]
    return finish(
        folder,
        ref.judge(
            [r for r in rows if r["seed"] < first],
            [r for r in rows if r["seed"] >= first],
            ids,
        ),
    )


def version():
    files = [Path(m.__file__) for m in (mechanics, ref, sim, sim.kits, search_protocol)]
    files += [Path(__file__), sim.HERE / "pursuit_spells.ts.in"]
    return a.checkpoint_id(
        [
            a.versions(),
            a.PARENT,
            SPEC,
            sim.TEMPLATE,
            mechanics.TEMPLATE,
            [sim.P.sha(f) for f in files],
        ]
    )


def run(root, workers, cycles, stop):
    with a.exclusive(root):
        source = version()
        file = root / "state.json"
        if file.exists():
            state = a.read(file)
            if state["source"] != source or any(
                a.checkpoint_id(state[k]) != state[d]
                for k, d in (("champion", "digest"), ("origin", "initial"))
            ):
                raise ValueError("Changed Wilderness source or checkpoint")
        else:
            if any(root.glob("cycle-*")):
                raise ValueError("Missing Wilderness checkpoint")
            origin = initial(root.parent)
            state = dict(
                source=source,
                champion=origin,
                digest=a.checkpoint_id(origin),
                origin=origin,
                initial=a.checkpoint_id(origin),
                next=0,
            )
            a.write(file, state)
        search_protocol.running(root)
        first = state["next"]
        while not stop() and (not cycles or state["next"] < first + cycles):
            n = state["next"]
            try:
                summary, champion = cycle(root, state, workers, stop)
            except a.Paused:
                break
            if version() != source:
                raise RuntimeError("Training code changed during this cycle")
            folder = root / f"cycle-{n:06d}"
            frozen(folder / "summary.json", dict(summary, cycle=n))
            state.update(
                next=n + 1,
                champion=champion,
                digest=a.checkpoint_id(champion),
                last=summary["outcome"],
            )
            a.write(file, state)
            a.status(root, phase=state["last"], cycle=n)
        a.status(
            root,
            phase="paused" if stop() else "complete",
            cycle=state["next"],
            last=state.get("last"),
        )
        return state


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("run", "stop", "status"))
    parser.add_argument("--cycles", type=int, default=0)
    parser.add_argument("--workers", type=int, choices=range(1, 7))
    args = parser.parse_args()
    if args.cycles < 0:
        parser.error("Invalid cycle count")
    if args.action == "stop":
        ROOT.mkdir(parents=True, exist_ok=True)
        (ROOT / "STOP").touch()
        return
    if args.action == "status":
        print(
            (ROOT / "status.json").read_text()
            if (ROOT / "status.json").exists()
            else "No Wilderness run yet"
        )
        return
    workers = args.workers
    if not workers:
        path = Path.cwd().parents[3] / "tuning.json"
        profile = (
            a.read(path)
            if path.is_file()
            else dict(winner=dict(config=None), reference_workers=2)
        )
        config = profile["winner"]["config"]
        workers = max(
            1, min(6, config[0] * config[1] if config else profile["reference_workers"])
        )
    marker = ROOT / "STOP"
    ROOT.mkdir(parents=True, exist_ok=True)
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: marker.touch())
    try:
        run(
            ROOT,
            workers,
            args.cycles,
            lambda: marker.exists() or (ROOT.parent / "rotation.stop").exists(),
        )
    except Exception as exc:
        saved = ROOT / "state.json"
        a.status(
            ROOT,
            phase="failed",
            cycle=a.read(saved)["next"] if saved.exists() else 0,
            error=str(exc)[:500],
        )
        raise


if __name__ == "__main__":
    main()
