"""Population self-play over full fights. Rewards come only from final outcomes."""

from concurrent.futures import ProcessPoolExecutor
from unittest.mock import patch
import json, sys, shutil
import numpy as np
import sequence_train as seq
from sequence_train import b, PARENT, observer, read
import context_referee as panel

OUT = seq.OUT.parent / "selfplay"
GEN = 8
TRAIN = [observer.fields(4110000000 + i * 100000, 16) for i in range(GEN)]
VALID = observer.fields(4120000000, 16)
INIT = b.parity.read(seq.OUT / "training.json")["sequence"]


def stage(root, model):
    engine = seq.stage(root, model)
    lock = root / b.parity.LOCK
    # Both sides must actually execute sequence options in self-play.
    # Also required for direct qualification with the challenger as rival.
    old = lock.parent / "prior"
    for file in ("sequence-weapons.ts", "weapon-plan.ts", "full-combat.ts"):
        if (old / file).read_bytes() != (lock / file).read_bytes():
            raise ValueError("Unequal actor modules")
    shutil.copyfile(lock / "context-weapons.ts", old / "context-weapons.ts")
    for f in (lock / "mixed-fixture.ts", root / b.parity.DUEL):
        b.bench.edit(
            f,
            [
                (
                    ":pool[meta.trial]):undefined;",
                    ":pool[own || meta.foeIndex===undefined ? meta.trial : meta.foeIndex]):undefined;",
                ),
                (
                    "if(own)(watch.metrics.seq??=[]).push",
                    """if(meta.foeIndex!==undefined && name==='select'){
                       const counts=meta.optionCounts??=[0,0];
                       counts[own?0:1]++;
                       watch.metrics.optionCounts=counts;
                   }
                   if(own)(watch.metrics.seq??=[]).push""",
                ),
            ],
        )
    return engine


def generation(weights, i):
    rng = np.random.default_rng(235000 + i)
    center = np.asarray(weights[-1])
    sigma = 0.04 * (1 - 0.55 * i / GEN)
    pool = [seq.policy(center.tolist())]
    for _ in range(4):
        step = rng.normal(size=center.shape) * sigma
        pool.extend(seq.policy((center + sign * step).tolist()) for sign in (1, -1))
    return pool


def path(z):
    return OUT / f"{z[0]}-{z[2]}.json.gz"


def training_kits(s, held):
    label, x, y = seq.first.prior.competing(s, True)
    if s % 4 != 3:
        seq.first.add_maul(x)
        seq.first.add_maul(y)
    return label, x, y


def play(blocks, pool, history=None):
    original = b.expand

    def expand(games, escape, training, model):
        rows = original(games, escape, training, model)
        if history is None:
            return rows
        filtered = []
        for g in rows:
            m = g.get("mixed", g)["meta"]
            if m["trial"] >= len(pool):
                continue
            # Half vs current champion, half rotating through champion history.
            s = g["seed"]
            m["optionCounts"] = [0, 0]
            m["foeIndex"] = 0 if s % 2 == 0 else len(pool) + (s // 2) % len(history)
            filtered.append(g)
        return filtered

    def matches(*_):
        if history is None:
            return [(b.CANDIDATE, r) for r in b.RIVALS]
        return [(b.CANDIDATE, b.CANDIDATE)]

    extra = [seq.policy(w) for w in history] if history else []
    with patch.multiple(b, stage=stage, expand=expand, matches=matches), patch.object(
        b.prior, "outfits", training_kits if history is not None else panel.held
    ):
        for i in range(0, len(blocks), 2):
            pair = blocks[i : i + 2]
            for z, rows in zip(pair, b.run(pair, pool + extra, False), strict=True):
                b.parity.save(path(z), rows)


def launch(blocks, pool, history):
    OUT.mkdir(exist_ok=True)
    with ProcessPoolExecutor(2) as ex:
        jobs = [ex.submit(play, b, pool, history) for b in (blocks[:4], blocks[4:])]
        for j in jobs:
            j.result()


def ledger(blocks, pool, history):
    validation = history is None
    arms = b.RIVALS if validation else [b.CANDIDATE]
    rows = [[] for _ in pool]
    for z in blocks:
        v, c, s, n = z
        keys = {
            (t, side, r, j)
            for t in range(s, s + n)
            for side in (0, 1)
            for r in arms
            for j in range(len(pool))
        }
        setups = {}
        for row in read(path(z)):
            seq.checked(row)
            t, d, r, j = row["seed"], row["side"], row["rival"], row["trial"]
            keys.remove((t, d, r, j))
            if (row["panel"], row["cell"], row["arm"]) != (v, c, b.CANDIDATE):
                raise ValueError("Wrong matchup")
            if any(a[1] in ("branch", "prefix") for a in row.get("seq", [])):
                raise ValueError("Forced choices")
            if validation:
                if "foeIndex" in row or (not j and row.get("seq")):
                    raise ValueError("Validation contamination")
            else:
                opponent = 0 if t % 2 == 0 else len(pool) + (t // 2) % len(history)
                if row["foeIndex"] != opponent or row["optionCounts"][0] != sum(
                    a[1] == "select" for a in row.get("seq", [])
                ):
                    raise ValueError("Wrong self-play controller")
            loadout = training_kits if not validation else panel.held
            label, x, y = loadout(t, True)
            if row["loadout"] != label or (
                x and row["kit"] != b.parity.digest([y, x] if d else [x, y])
            ):
                raise ValueError("Wrong kit")
            state = row["opening"], row["kit"]
            if setups.setdefault((t, d), state) != state:
                raise ValueError("Different openings")
            rows[j].append(row)
        if keys:
            raise ValueError("Missing fight")
    return rows


def score(rows):
    return dict(
        selections=[
            sum(e[1] == "select" and e[2] == j for x in rows for e in x.get("seq", []))
            for j in range(8)
        ],
        wins=sum(x["win"] for x in rows),
        timeouts=sum(x["timeout"] for x in rows),
        byVenue={
            v: sum(x["win"] for x in rows if x["panel"] == v)
            for v in ("arena", "duel", "wilderness")
        },
    )


def advance(i, h, pool):
    rows = ledger(TRAIN[i], pool, h)
    counts = {
        v: [
            sum(x["optionCounts"][side] for g in rows for x in g if x["panel"] == v)
            for side in (0, 1)
        ]
        for v in ("arena", "duel", "wilderness")
    }
    if not all(min(pair) > 0 for pair in counts.values()):
        raise ValueError("Inactive side")
    board = [score(g) for g in rows]
    winner = max(
        range(len(pool)), key=lambda j: (board[j]["wins"], -board[j]["timeouts"])
    )
    champion = pool[winner]
    summary = dict(
        round=i + 1,
        games=sum(map(len, rows)),
        decisions=counts,
        scores=board,
        selected=winner,
        policy=b.parity.digest(champion),
        execution=seq.execution(rows[winner]),
    )
    print("generation", i + 1, [x["wins"] for x in board], winner, flush=True)
    return champion["weapons"]["sequence"]["policy"], summary


def train(start=None):
    source = b.parity.read(seq.OUT / "training.json")
    if source["candidate"] != b.parity.digest(seq.policy(INIT["policy"])) or source[
        "parent"
    ] != b.parity.digest(PARENT):
        raise ValueError("Initial weights or baseline changed")
    history = [INIT["policy"]]
    reports = []
    for i in range(GEN):
        pool = generation(history, i)
        if start is not None and i >= start:
            launch(TRAIN[i], pool, history)
        w, info = advance(i, history, pool)
        history.append(w)
        reports.append(info)
    return history, reports


def validation_pool(h):
    # Evaluate the trajectory at fixed intervals plus its tail average.
    return (
        [PARENT]
        + [seq.policy(h[i]) for i in (2, 4, 6, 8)]
        + [seq.policy(np.mean(h[-4:], axis=0).tolist())]
        + [seq.policy(h[0])]  # Starting checkpoint, comparison only.
    )


def select(start=None, run_validation=False, write=False):
    history, reports = train(start)
    pool = validation_pool(history)
    if run_validation:
        launch(VALID, pool, None)
    rows = ledger(VALID, pool, None)
    board = [
        dict(
            score(g),
            games=len(g),
            execution=seq.execution(g),
            digest=b.parity.digest(p),
        )
        for g, p in zip(rows, pool, strict=True)
    ]
    winner = max(
        range(1, len(pool) - 1), key=lambda j: (board[j]["wins"], -board[j]["timeouts"])
    )
    model = pool[winner]

    report = dict(
        parent=b.parity.digest(PARENT),
        initial=b.parity.digest(seq.policy(INIT["policy"])),
        generations=reports,
        validation=board,
        winner=winner,
        sequence=model["weapons"]["sequence"],
        candidate=b.parity.digest(model),
    )
    f = OUT / "training.json"
    if write:
        f.write_text(json.dumps(report, indent=2) + "\n")
    elif b.parity.read(f) != report:
        raise ValueError("Training mismatch")
    print("validation", [(s["wins"], s["timeouts"]) for s in board], winner, flush=True)
    return model


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["validate"], ["report"]):
        raise SystemExit("train, validate, report or verify")
    select(
        0 if args == ["train"] else None, args in (["train"], ["validate"]), bool(args)
    )
