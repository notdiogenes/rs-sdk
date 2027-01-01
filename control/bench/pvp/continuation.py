"""Continue the standalone 020/2 finalist under paired selection rules."""
from pathlib import Path
from unittest.mock import patch

import numpy as np

import learning as l

ar, w, a, r = l.ar, l.w, l.a, l.r
KEY = "continuation"
ARMS = ("start", "separate", "original")
SLOTS = (4, 4, 3, 1, 0, 2, 2, 2, 0, 1, 4, 3)
CHECKPOINT = "c1576c597b01ff8bc137acfd2d531b0f5157227b5bcb76d5bbb1d3214f075049"
POLICY = "e747a8a86ba6888621266246dc1e29ea8802da785b2f4aab91f952f91837b254"


def start(base, root, number):
    design = l.schedule(20, 1)
    rng = np.random.default_rng(design["teacher"])
    child = dict(base, arch=dict(name="mono", learning=True,
                                weights=rng.normal(0, .08, 458).round(8).tolist(),
                                leave=[0.0] * 24))
    for g, (seed, slot) in enumerate(zip(design["training"], SLOTS, strict=True)):
        child = l.candidates(child, seed, g)[slot]
    if a.checkpoint_id(child["arch"]) != POLICY:
        raise ValueError("Standalone replay mismatch")
    if number == 993:
        return child, "replay"
    # The VPS must verify the independently reconstructed policy before training.
    archived = a.read(root.parent/"study-020"/"2-12.json")[1]
    if a.checkpoint_id(archived) != CHECKPOINT or archived["arch"] != child["arch"]:
        raise ValueError("VPS 020 seed 2 mismatch")
    return archived, "archive verified"


def schedule(number):
    if type(number) is not int or not 1 <= number <= 999:
        raise ValueError("Invalid study number")
    base = 3600000000 + number*8192
    return dict(training=[base+64*g for g in range(1,13)],
                panels=[dict(generation=g, matched=base+offset, direct=base+offset+512,
                             count=n, duels=m)
                        for g, offset, n, m in [(4,2048,32,16),(8,3072,32,16),(12,4096,384,256)]])


def metrics(score):
    o = score["outcomes"]
    return dict(wins=o.get("win", 0), deaths=o.get("death", 0)+o.get("double", 0),
                escapes=o.get("escape", 0), timeouts=o.get("timeout", 0))


def select(scores):
    if not scores or len({s["games"] for s in scores}) != 1:
        raise ValueError("Unmatched practice budgets")
    stats = list(map(metrics, scores))
    eligible = [k for k, s in enumerate(stats) if s["deaths"] <= stats[0]["deaths"]]
    return max(eligible, key=lambda k: (stats[k]["wins"], -stats[k]["deaths"],
                                        -stats[k]["timeouts"]))


def evaluate(panel, root, label, design, frozen, origin):
    w.frozen(root/(label+".json"), frozen)
    ids = [4, 5, 6]
    pool = frozen + [w.specialist(origin, i) for i in (1, 2)] + [frozen[0]]
    count = design["count"]
    rows = panel("validation", "validation-"+label, design["matched"], count, 4,
                 pool, [(i,k) for i in range(4) for k in ids])
    pairs = [(u,v) for i in range(1,4) for u,v in ((0,i),(i,0))]
    duels = panel("referee", "referee-"+label, design["direct"], design["duels"], 4, frozen, pairs)
    verdicts = {}
    for i, arm in enumerate(ARMS, 1):
        tested = [dict(x, trial=int(x["trial"] == i)) for x in rows if x["trial"] in (0,i)]
        heads = [dict(x, trial=int(x["trial"] == i), rival=int(x["rival"] == i))
                 for x in duels if i in (x["trial"],x["rival"])]
        v = w.ref.judge(tested, heads, ids)
        if i < 3:
            v["vsOriginal"] = ar.comparison(rows, 3, i, ids)
        if i == 2:
            v["vsStart"] = ar.comparison(rows, 1, i, ids)
        verdicts[arm] = v
    board = w.board(rows, 4)
    runner = w.board([x for x in rows if x["rival"] == 5], 4)
    w.finish(root/("validation-"+label), dict(games=len(rows), scores=board, runner=runner))
    w.finish(root/("referee-"+label), dict(games=len(duels), verdicts=verdicts))
    return dict(label=label, design=design, scores=board, runner=runner,
                hunter=w.board([x for x in rows if x["rival"] == 4], 4),
                directScores=w.board(duels, 4),
                digests=[a.checkpoint_id(p) for p in frozen], evaluation=verdicts)


def run(root, source, plan, workers, size, stop):
    if plan["generations"] != 12 or plan["preset"] != KEY:
        raise ValueError("Unexpected continuation budget")
    state = a.read(source / "state.json")
    base, origin = state["champion"], state["origin"]
    if (a.checkpoint_id(base) != state["digest"] or a.checkpoint_id(origin) != state["initial"]
            or state["source"] != w.version()):
        raise ValueError("Source checkpoint mismatch")
    initial, method = start(base, root, plan["number"])
    current = [initial, initial]
    d = schedule(plan["number"])
    manifest = dict(plan=dict(plan, openings=16), parent=state["digest"], origin=state["initial"],
                    source=state["source"], runner=w.sim.P.sha(Path(__file__)),
                    learning=w.sim.P.sha(Path(l.__file__)), architecture=w.sim.P.sha(Path(ar.__file__)),
                    checkpoint=CHECKPOINT, policy=POLICY, method=method, design=d)
    report = dict(plan=manifest["plan"], manifest=manifest, phase="practice", arms=ARMS,
                  workers=workers, rounds=[], checkpoints=[],
                  goals=dict(practice=11520, validation=10752, referee=3456))
    path = root / "review.json"

    def panel(phase, name, seed, count, chunk, pool, pairs):
        report.update(phase=phase, stage=name)
        a.write(path, report)
        if stop():
            raise a.Paused
        return w.play(root / name, ar.blocks(seed, count, chunk), pool, pairs, workers, stop, held=True)

    with a.exclusive(root):
        w.frozen(root / "manifest.json", manifest)
        if path.exists() and a.read(path)["phase"] == "review":
            return
        try:
            with r.runner.Scheduler(size) as scheduler, patch.object(a, "simulate", scheduler.simulate):
                w.frozen(root/"initial.json", initial)
                for g, seed in enumerate(d["training"], 1):
                    report["generation"] = g
                    label = f"{g:02d}"
                    pool = [q for p in current for q in l.candidates(p, seed, g-1)]
                    pool += ar.rivals(base, seed, (g-1)%4)
                    name = "round-"+label
                    rows = panel("practice", name, seed, 16, 1, pool,
                                 [(i,k) for i in range(10) for k in range(10,13)])
                    scores = w.board(rows, 10)
                    chosen = [select(scores[:5]), w.ranking(scores, range(5,10))]
                    selection = {}
                    for i, (arm, k) in enumerate(zip(ARMS[1:], chosen, strict=True)):
                        current[i] = pool[k]
                        selection[arm] = dict(slot=k-5*i, digest=a.checkpoint_id(pool[k]),
                                              policy=a.checkpoint_id(pool[k]["arch"]),
                                              parent=metrics(scores[5*i]), result=metrics(scores[k]))
                    record = dict(label=label, games=len(rows), selection=selection)
                    w.finish(root/name, dict(record, scores=scores))
                    w.frozen(root/name/"winners.json", current)
                    report["rounds"].append(record)
                    if g % 4 == 0:
                        result = evaluate(panel, root, label, d["panels"][g//4-1],
                                          [base, initial]+current, origin)
                        report["checkpoints"].append(result)
                report.update(phase="review", outcome="benchmarked", stage=None)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(path, report)
