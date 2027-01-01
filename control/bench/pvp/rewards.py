"""Paired reward trials on the frozen 020/2 monolith. No model promotion."""
from collections import defaultdict
from math import fsum
from pathlib import Path
from time import monotonic
from unittest.mock import patch

import continuation as c

l, ar, w, a, r = c.l, c.ar, c.w, c.a, c.r
KEY = "rewards"
ARMS = ("control", "scaled", "margin", "supplies")
GOALS = dict(practice=46080, validation=10752, referee=2688)


def schedule(number, rep):
    if type(number) is not int or not 1 <= number <= 999 or rep not in (0, 1):
        raise ValueError("Invalid reward reservation")
    first = 3700000000 + number*8192 + rep*4096
    return dict(training=[first+64*i for i in range(1, 13)],
                panels=[dict(generation=g, matched=first+2048+512*i,
                             direct=first+2304+512*i, count=128 if g == 12 else 32)
                        for i, g in enumerate((0, 4, 8, 12))])


def worker(folder, block, pool, history):
    """Only the post-decision recorder sees both packs. Keep inference identical."""
    stage, ending, simulate = w.sim.stage, w.sim.ending, w.sim.simulate
    captured = []

    def observe(root, engines):
        result = stage(root, engines)
        a.b.bench.edit(root / w.sim.P.LOCK / "pvp.ts", [
            ("import { isLineOfSight, isLineOfWalk }",
             "import { food as rewardFood } from './assistant.js';\nimport { isLineOfSight, isLineOfWalk }"),
            ("const record = {\n                    seed,",
             """Object.assign(sample!, {unusedHealing: views.map(v =>
                    v.pack!.reduce((s, [,id,n]) => s + (rewardFood.get(id) ?? 0)*n, 0))});
                const record = {
                    seed,"""),
        ])
        return result

    def capture(raw):
        result = ending(raw)
        frames = raw["sample"]["frames"]
        side = raw["side"]
        hp = [raw["hp"][side], raw["hp"][1-side]]
        if hp != frames[-1][16:20:2] or frames[0][16:20:2] != [99, 99]:
            raise ValueError("Unexpected HP snapshot")
        food = raw["sample"]["unusedHealing"]
        captured.append((hp, [food[side], food[1-side]]))
        return result

    def annotate(*args):
        rows = simulate(*args)
        for row, (hp, food) in zip(rows, captured, strict=True):
            row.update(hp=hp, healing=food)
        return rows

    with patch.object(w.sim, "stage", observe), patch.object(w.sim, "ending", capture), \
            patch.object(w.sim, "simulate", annotate):
        l.worker(folder, block, pool, history)


def reward(row, arm):
    end = row["end"]
    if end not in w.ref.VALUE or arm not in ARMS:
        raise ValueError("Unrecognized outcome or reward")
    ours, theirs = row["hp"]
    own_food, foe_food = row["healing"]
    control = 1 if end == "win" else 0 if end == "double" else -1
    if arm == "control":
        return control
    if arm == "scaled":
        return -10**(theirs/99 - 1) if end == "death" else control
    # Both start at 99. The changes in health advantage telescope.
    delta = ours - theirs
    if arm == "supplies":
        delta += foe_food if end == "win" else -own_food if end == "death" else 0
    return (99*control + delta)/99


def select(rows, pool):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["trial"]].append(row)
    if set(grouped) != set(range(20)) or any(len(g) != 96 for g in grouped.values()):
        raise ValueError("Unmatched reward budgets")
    current, results = [], {}
    for i, arm in enumerate(ARMS):
        values = [round(fsum(reward(row, arm) for row in grouped[j]), 12)
                  for j in range(5*i, 5*i+5)]
        slot = values.index(max(values))
        winner = pool[5*i+slot]
        current.append(winner)
        results[arm] = dict(slot=slot, totals=values, policy=a.checkpoint_id(winner["arch"]))
    return current, results


def compare(rows, duels, i):
    duo = [dict(x, trial=int(x["trial"] == i)) for x in rows if x["trial"] in (0, i)]
    heads = [dict(x, trial=int(x["trial"] == i), rival=int(x["rival"] == i))
             for x in duels if i in (x["trial"], x["rival"])]
    verdict = w.ref.judge(duo, heads, [4, 5, 6])
    verdict["direct"] = w.board(heads, 2)
    # Bootstrap the matched kill difference by opening, stratified by level.
    diff, levels = defaultdict(int), {}
    for x in duo:
        levels[x["seed"]] = x["level"]
        diff[x["seed"]] += (2*x["trial"]-1) * (x["end"] == "win")
    verdict["kills"] = sum(diff.values())
    verdict["killLower"] = w.ref.lower_bound(diff, levels) / (6*len(diff))
    return verdict


def evaluate(panel, root, label, design, current, base, origin):
    w.frozen(root/(label+".json"), current)
    pool = current + [w.specialist(origin, i) for i in (1, 2)] + [base]
    count = design["count"]
    rows = panel("validation", "validation-reward-"+label, design["matched"], count, 4,
                 pool, [(i,k) for i in range(4) for k in (4,5,6)])
    pairs = [(u,v) for i in range(1,4) for u,v in ((0,i),(i,0))]
    duels = panel("referee", "referee-reward-"+label, design["direct"], count//2, 2,
                  current, pairs)
    verdicts = {ARMS[i]: compare(rows, duels, i) for i in range(1,4)}
    board = w.board(rows, 4)
    rivals = [w.board([x for x in rows if x["rival"] == k], 4) for k in (4,5,6)]
    if design["generation"] == 0 and any(s != board[0] for s in board):
        raise ValueError("Unequal starting policies")
    w.finish(root/("validation-reward-"+label), dict(games=len(rows), scores=board, rivals=rivals))
    w.finish(root/("referee-reward-"+label), dict(games=len(duels), verdicts=verdicts))
    return dict(label=label, design=design, scores=board, runner=rivals[1], hunter=rivals[0],
                incumbent=rivals[2], digests=[a.checkpoint_id(p["arch"]) for p in current],
                evaluation=verdicts)


def run(root, source, plan, workers, size, stop):
    if plan["generations"] != 12 or plan["preset"] != KEY:
        raise ValueError("Unexpected reward budget")
    state = a.read(source / "state.json")
    base, origin = state["champion"], state["origin"]
    if (a.checkpoint_id(base) != state["digest"] or a.checkpoint_id(origin) != state["initial"]
            or state["source"] != w.version()):
        raise ValueError("Source checkpoint mismatch")
    number = plan["number"]
    initial, method = c.start(base, root, 993 if number == 992 else number)
    designs = [schedule(number, k) for k in range(2)]
    manifest = dict(plan=dict(plan, openings=16), parent=state["digest"], origin=state["initial"],
                    source=state["source"], runner=w.sim.P.sha(Path(__file__)),
                    learning=w.sim.P.sha(Path(l.__file__)), architecture=w.sim.P.sha(Path(ar.__file__)),
                    checkpoint=c.CHECKPOINT, policy=c.POLICY, method=method, designs=designs)
    report = dict(plan=manifest["plan"], manifest=manifest, phase="practice", arms=ARMS,
                  workers=workers, rounds=[], checkpoints=[], timings=[], goals=GOALS)
    path = root / "review.json"
    seen = set()

    def panel(phase, name, seed, count, chunk, pool, pairs):
        seeds = set(range(seed, seed+count))
        if seen.intersection(seeds):
            raise ValueError("Reused opening")
        seen.update(seeds)
        report.update(phase=phase, stage=name)
        a.write(path, report)
        if stop():
            raise a.Paused
        folder = root / name
        blocks = ar.blocks(seed, count, chunk)
        cached = {b[2]+j for b in blocks if a.destination(folder, b).exists() for j in range(b[3])}
        start = monotonic()
        rows = w.play(folder, blocks, pool, pairs, workers, stop, held=True)
        seconds = monotonic()-start
        fresh = [x for x in rows if x["seed"] not in cached]
        ticks = sum(x["ticks"] for x in fresh)
        timing = folder / "timing.json"
        if not timing.exists():
            a.write(timing, dict(phase=phase, name=name, seconds=seconds, fights=len(fresh),
                                 ticks=ticks, tps=ticks/seconds, cached=len(rows)-len(fresh)))
        report["timings"].append(a.read(timing))
        times = report["timings"]
        duration = sum(t["seconds"] for t in times)
        total = sum(t["ticks"] for t in times)
        report["meter"] = dict(ticks=total, seconds=duration, tps=total/duration,
                               fights=sum(t["fights"] for t in times))
        starts = {}
        for row in rows:
            identity = [row[k] for k in ("level", "kit", "opening", "loadout")]
            if starts.setdefault((row["seed"], row["side"]), identity) != identity:
                raise ValueError("Unmatched Wilderness opening")
        return rows

    with a.exclusive(root):
        w.frozen(root / "manifest.json", manifest)
        if path.exists() and a.read(path)["phase"] == "review":
            return
        try:
            with r.runner.Scheduler(size) as scheduler, patch.object(a, "simulate", scheduler.simulate):
                w.frozen(root/"initial.json", initial)
                for rep, d in enumerate(designs, 1):
                    report.update(replicate=rep, generation=0)
                    current = [initial]*4
                    for g in range(13):
                        report["generation"] = g
                        label = f"{rep}-{g:02d}"
                        if g:
                            seed = d["training"][g-1]
                            pool = [q for p in current for q in l.candidates(p, seed, g-1)]
                            pool += ar.rivals(base, seed, (g-1)%4)
                            name = "round-reward-"+label
                            rows = panel("practice", name, seed, 16, 1, pool,
                                         [(i,k) for i in range(20) for k in (20,21,22)])
                            current, selection = select(rows, pool)
                            record = dict(label=label, games=len(rows), selection=selection)
                            w.finish(root/name, dict(record, scores=w.board(rows, 20)))
                            w.frozen(root/name/"winners.json", current)
                            report["rounds"].append(record)
                        if g % 4 == 0:
                            result = evaluate(panel, root, label, d["panels"][g//4],
                                              current, base, origin)
                            report["checkpoints"].append(result)
                for phase, goal in GOALS.items():
                    if sum(t["fights"]+t["cached"] for t in report["timings"] if t["phase"] == phase) != goal:
                        raise ValueError("Incomplete reward budget")
                report.update(phase="review", outcome="benchmarked", stage=None)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(path, report)
