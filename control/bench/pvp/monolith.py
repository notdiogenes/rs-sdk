"""Three single-network policies, frozen incumbent and disjoint evaluation panels."""
from collections import defaultdict
from math import fsum
from pathlib import Path
from time import monotonic, time
from unittest.mock import patch

import json
import numpy as np
import engagement as en

rw, ar, w, a, l = en.rw, en.ar, en.w, en.a, en.l
KEY = "monolith"
ARMS = ["supplies", "supplies-first", "margin-first"]
GOALS = dict(practice=14400, validation=15232, referee=2688)


def schedule(number, rep):
    if type(number) is not int or not 1 <= number <= 999 or rep not in (0, 1):
        raise ValueError("Invalid monolith reservation")
    start = 3820000000 + 10000*number + 5000*rep
    panels = []
    for i, g in enumerate((0, 4, 8, 12)):
        seed = start + 1600 + 800*i
        scale = 4 if g == 12 else 1
        panels.append(dict(generation=g, opening=seed, matched=seed+240, direct=seed+480,
                           encounters=40*scale, count=32*scale, duels=16*scale))
    return dict(training=[start+80*i for i in range(1, 13)], panels=panels)


def initialize(initial, arm):
    spec = initial["arch"]
    if spec["name"] != "mono" or len(spec["weights"]) != 458 or arm not in ARMS:
        raise ValueError("Expected standalone policy")
    matrix = np.asarray(spec["weights"][:-10]).reshape(14, 32)
    weights = np.c_[matrix, np.zeros(14)].ravel().tolist() + spec["weights"][-10:]
    return dict(initial, arch=dict(spec, weights=weights, opening="learned",
                                   aware=arm.endswith("-first")))


def proposals(parent, seed):
    """Two mirrored pairs. Shared noise for every trainable coefficient."""
    rng = np.random.default_rng(seed)
    spec = parent["arch"]
    result = [parent]
    for scale in (.055, .13):
        change = rng.normal(size=472)*scale
        # The last column of each action row sees only one decision per fight.
        change[32:462:33] *= 5 if spec["aware"] else 0
        logout = rng.normal(size=24)*scale
        for sign in (1, -1):
            child = dict(spec, weights=(spec["weights"]+sign*change).round(8).tolist(),
                         leave=(spec["leave"]+sign*logout).round(8).tolist())
            result.append(dict(parent, arch=child))
    return result


def worker(folder, block, pool, history):
    for policy in pool:
        spec = policy.get("arch", {})
        if spec.get("opening", "learned") != "learned":
            raise ValueError("Scripted opening")
        if spec.get("name", "six") not in ("six", "mono"):
            raise ValueError("Unknown policy")
    original = w.sim.worker

    def widened(*args):
        previous = w.sim.stage

        def build(root, engines):
            result = previous(root, engines)
            lock = root / w.sim.P.LOCK
            edit = a.b.bench.edit
            edit(lock/"memory.ts", [
                ("let last = -100", "let first = true; let last = -100"),
                ("return x;", "x.push(+first); first=false; return x;")])
            edit(lock/"v15.ts", [
                ("const single = w.length === 458;", "const single = w.length === 472;"),
                ("const width = single ? 32 : WIDTH;", "const width = single ? 33 : WIDTH;")])
            return result

        with patch.object(w.sim, "stage", build):
            original(*args)

    opening = folder.name.startswith(("round-mono-", "validation-mono-open-"))
    with patch.object(w.sim, "worker", widened):
        (en if opening else rw if folder.name.startswith("round-night-combat-") else l).worker(folder, block, pool, history)


def practice(folder, block, pool, history):
    """Keep one training engine per scope per slot. Refresh both policy tables per request."""
    import speed

    models = [dict(a.seq.policy(p["combat"]), w=p["w"], spells=p["spells"]) for p in pool]
    specs = [p.get("arch", {"name": "six"}) for p in pool]
    enable, send = speed.enable_streams, speed.Engine.send

    def install(root):
        enable(root)
        rw.r.runner.practice(root, models)
        lock = root / w.sim.P.LOCK
        speed.replace(lock / "mixed-fixture.ts",
                      "const arch = " + json.dumps(specs, allow_nan=False) + "[meta.trial];",
                      "const arch = structuredClone((globalThis as any).monoSpecs[meta.trial]);")
        speed.replace(lock / "engine.ts", "delete spec.practicePolicies;", """
            if (!Array.isArray(spec.monoSpecs) ||
                spec.monoSpecs.length !== spec.practicePolicies.length) throw Error('Missing monolith policies');
            (globalThis as any).monoSpecs=spec.monoSpecs;
            delete spec.monoSpecs;
            delete spec.practicePolicies;""")

    def submit(engine, kind, command, cwd, env, data):
        return send(engine, kind, command, cwd, env, dict(data, practicePolicies=models, monoSpecs=specs))

    with patch.object(speed, "enable_streams", install), patch.object(speed.Engine, "send", submit):
        worker(folder, block, pool, history)


def select(rows, pool):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["actor"]].append(row)
    if set(grouped) != set(range(15)) or any(len(g) != 40 for g in grouped.values()):
        raise ValueError("Unmatched training budgets")
    current, results = [], {}
    for i, arm in enumerate(ARMS):
        totals = [round(fsum(rw.reward(row, arm.split("-")[0]) for row in grouped[j]), 12)
                  for j in range(5*i, 5*i+5)]
        slot = totals.index(max(totals))
        winner = pool[1+5*i+slot]
        current.append(winner)
        results[arm] = dict(slot=slot, totals=totals, policy=a.checkpoint_id(winner["arch"]))
    return current, results


def evaluate(panel, root, label, design, current, origin, base, arms=ARMS):
    frozen = [base] + current
    w.frozen(root/(label+".json"), frozen)
    name = "validation-mono-open-"+label
    pool = [origin, dict(base, arch=dict(name="six", opening="learned"))] + current
    encounters = panel("validation", name, design["opening"], design["encounters"],
                       2, pool, [(0, i) for i in range(1, 5)], opening=True)
    scores = {}
    for i, arm in enumerate(["incumbent"]+arms):
        group = [x for x in encounters if x["actor"] == i]
        scores[arm] = dict(all=en.score(group))
        for kind in en.SCENES:
            scores[arm][kind] = en.score([x for x in group if x["scene"]["kind"] == kind])
    w.finish(root/name, dict(games=len(encounters), scores=scores))
    ids = [4, 5, 6]
    pool = frozen + [w.specialist(origin, i) for i in (1, 2)] + [frozen[0]]
    count = design["count"]
    rows = panel("validation", "validation-mono-match-"+label, design["matched"], count, 4,
                 pool, [(i,k) for i in range(4) for k in ids])
    pairs = [(u,v) for i in range(1,4) for u,v in ((0,i),(i,0))]
    duels = panel("referee", "referee-mono-direct-"+label, design["direct"], design["duels"], 4, frozen, pairs)
    verdicts = {}
    for i, arm in enumerate(arms, 1):
        tested = [dict(x, trial=int(x["trial"] == i)) for x in rows if x["trial"] in (0,i)]
        heads = [dict(x, trial=int(x["trial"] == i), rival=int(x["rival"] == i))
                 for x in duels if i in (x["trial"],x["rival"])]
        v = w.ref.judge(tested, heads, ids)
        verdicts[arm] = v
    board = w.board(rows, 4)
    runner = w.board([x for x in rows if x["rival"] == 5], 4)
    w.finish(root/("validation-mono-match-"+label), dict(games=len(rows), scores=board, runner=runner))
    w.finish(root/("referee-mono-direct-"+label), dict(games=len(duels), verdicts=verdicts))
    if not design["generation"]:
        if any(scores[arm] != scores[arms[0]] for arm in arms) or board[1:] != [board[1]]*3:
            raise ValueError("Unequal starting policies")
    direct = {}
    for i, arm in enumerate(arms, 1):
        ends = [x["end"] if x["trial"] == i else
                {"win": "death", "death": "win", "escape": "opponentEscape",
                 "opponentEscape": "escape"}.get(x["end"], x["end"])
                for x in duels if i in (x["trial"], x["rival"])]
        direct[arm] = dict(games=len(ends), kills=ends.count("win"),
                           deaths=ends.count("death")+ends.count("double"), timeout=ends.count("timeout"))
    return dict(label=label, opening=scores, direct=direct, design=design, scores=board, runner=runner,
                hunter=w.board([x for x in rows if x["rival"] == 4], 4),
                directScores=w.board(duels, 4),
                digests=[a.checkpoint_id(p) for p in frozen], evaluation=verdicts)


def prepare(root, source, plan):
    import overnight as night
    long_run = plan["preset"] == night.KEY
    if plan["generations"] != (night.GENERATIONS if long_run else 12) or plan["preset"] not in (KEY, night.KEY):
        raise ValueError("Unexpected monolith budget")
    state = a.read(source / "state.json")
    base, origin = state["champion"], state["origin"]
    if (a.checkpoint_id(base) != state["digest"] or a.checkpoint_id(origin) != state["initial"]
            or state["source"] != w.version()):
        raise ValueError("Source checkpoint mismatch")
    number = plan["number"]
    initial, method = rw.c.start(base, root, 993 if number == 996 else number)
    designs = ([night.schedule(number, k) for k in range(night.REPLICAS)] if long_run
               else [schedule(number, k) for k in range(2)])
    manifest = dict(plan=dict(plan, openings=60 if long_run else 20), parent=state["digest"], origin=state["initial"],
                    source=state["source"], runner=w.sim.P.sha(Path(__file__)),
                    encounter=w.sim.P.sha(Path(en.__file__)), reward=w.sim.P.sha(Path(rw.__file__)), learning=w.sim.P.sha(Path(l.__file__)), architecture=w.sim.P.sha(Path(ar.__file__)),
                    checkpoint=rw.c.CHECKPOINT, policy=rw.c.POLICY, method=method, designs=designs)
    if long_run:
        manifest.update(overnight=w.sim.P.sha(Path(night.__file__)), arms=night.ARMS,
                        interval=night.INTERVAL, budgetSeconds=night.SECONDS)
    # Reserve all schedules before either controller can send work.
    starts = set()
    for design in designs:
        groups = [(x, 20) for x in design["training"]]
        if long_run:
            groups = [(x+k, 30) for x in design["training"] for k in (0,40,80)]
        for check in design["panels"]:
            groups.extend([(check["opening"], check["encounters"]),
                           (check["matched"], check["count"]), (check["direct"], check["duels"])])
        for seed, size in groups:
            span = set(range(seed, seed + size))
            if starts & span:
                raise ValueError("Overlapping seed schedules")
            starts.update(span)
    original = root / "manifest.json"
    serial = "96f08467d8528286b8e870b8e9d3c29311cfab8dadcac31c57258b170252e34e"
    parallel = "bf423ae4112d5f01007219f129aad65945e0dea2da94ca00ad36368e930a7671"
    if not long_run and original.exists() and a.read(original).get("runner") in (serial, parallel):
        saved = a.read(original)["runner"]
        w.frozen(original, dict(manifest, runner=saved))
        if (root / "parallel-manifest.json").exists():
            w.frozen(root / "parallel-manifest.json", dict(manifest, runner=parallel))
        w.frozen(root / "compatible-manifest.json", manifest)
    else:
        w.frozen(original, manifest)
    w.frozen(root / "initial.json", initial)
    return base, origin, initial, manifest


def run(root, source, plan, workers, size, stop, replica=None, prepared=None):
    base, origin, initial, manifest = prepared or prepare(root, source, plan)
    import overnight as night
    designs = manifest["designs"]
    long_run = plan["preset"] == night.KEY
    arms, goals, interval = (night.ARMS, night.GOALS, night.INTERVAL) if long_run else (ARMS, GOALS, 4)
    report = dict(plan=manifest["plan"], manifest=manifest, phase="practice", arms=arms,
                  workers=workers, rounds=[], checkpoints=[], timings=[], goals=goals)
    output = root / f"seed-{replica}" if replica else root
    path = output / "review.json"
    seen = set()

    def panel(phase, name, seed, count, chunk, pool, pairs, opening=False):
        seeds = set(range(seed, seed+count))
        if seen.intersection(seeds):
            raise ValueError("Reused opening")
        seen.update(seeds)
        report.update(phase=phase, stage=name)
        a.write(path, report)
        if stop():
            raise a.Paused
        folder = root / name
        batches = (en if opening or phase == "practice" else ar).blocks(seed, count, chunk)
        cached = {b[2]+j for b in batches if a.destination(folder, b).exists() for j in range(b[3])}
        started = time()
        start = monotonic()
        rows = w.play(folder, batches, pool, pairs, workers, stop, held=True)
        seconds = monotonic()-start
        fresh = [x for x in rows if x["seed"] not in cached]
        ticks = sum(x["ticks"] for x in fresh)
        timing = folder / "timing.json"
        if not timing.exists():
            a.write(timing, dict(phase=phase, name=name, started=started, seconds=seconds, fights=len(fresh),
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
            if opening:
                sc = en.scene(row["seed"])
                if sc != row["scene"] or row["requested"] != (sc["request"] if sc["kind"] == "logout" else None):
                    raise ValueError("Incorrect encounter or logout timing")
        return [en.as_attacker(x) for x in rows] if opening else rows

    with a.exclusive(output):
        if path.exists() and a.read(path)["phase"] == "review":
            return
        try:
            with rw.r.runner.Scheduler(size) as scheduler, patch.object(a, "simulate", scheduler.simulate):
                for rep, d in enumerate(designs, 1):
                    if replica and replica != rep:
                        continue
                    report.update(replicate=rep, generation=0)
                    current = [initialize(initial, "supplies-first" if long_run else arm) for arm in arms]
                    for g in range(plan["generations"]+1):
                        report["generation"] = g
                        label = f"{rep}-{g:02d}"
                        if g and long_run:
                            current, record = night.train(panel, root, label, d["training"][g-1],
                                                          current, origin, base, rep)
                            report["rounds"].append(record)
                        elif g:
                            seed = d["training"][g-1]
                            pool = [q for p in current for q in proposals(p, seed)]
                            pool.insert(0, origin)
                            name = "round-mono-"+label
                            rows = panel("practice", name, seed, 20, 2, pool,
                                         [(0, i) for i in range(1, 16)], opening=True)
                            current, selection = select(rows, pool)
                            record = dict(label=label, games=len(rows), selection=selection)
                            w.finish(root/name, record)
                            w.frozen(root/name/"winners.json", current)
                            report["rounds"].append(record)
                        if g % interval == 0:
                            result = evaluate(panel, root, label, d["panels"][g//interval],
                                              current, origin, base, arms)
                            report["checkpoints"].append(result)
                for phase, goal in goals.items():
                    if sum(t["fights"]+t["cached"] for t in report["timings"] if t["phase"] == phase) != (goal//len(designs) if replica else goal):
                        raise ValueError("Incomplete monolith budget")
                report.update(phase="review", outcome="benchmarked", stage=None)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(path, report)


def merge(root, *, final=False, error=None, replicas=2):
    """Only the dispatcher publishes the study report. Never sum overlapping time."""
    reports = [a.read(p) for i in range(1, replicas+1) if (p := root / f"seed-{i}/review.json").exists()]
    if not reports:
        return
    live = [r for r in reports if r["phase"] not in ("review", "paused", "failed")]
    report = dict((live or reports)[0])
    report["lineages"] = [dict(seed=r["replicate"], generation=r["generation"],
                                phase=r["phase"], stage=r.get("stage")) for r in reports]
    for key in ("rounds", "checkpoints", "timings"):
        report[key] = [v for r in reports for v in r[key]]
    if report.get("plan", {}).get("preset") == "overnight":
        import overnight
        report["leaders"] = overnight.leaders(report["checkpoints"])
        report["window"] = a.read(root / "window.json")
    timings = report["timings"]
    # Archived serial panels have no absolute start and never overlapped.
    elapsed = sum(t["seconds"] for t in timings if "started" not in t)
    right = 0
    for t in sorted((t for t in timings if "started" in t), key=lambda t: t["started"]):
        left = t["started"]
        end = left + t["seconds"]
        elapsed += max(0, end-max(left, right))
        right = max(right, end)
    ticks = sum(t["ticks"] for t in timings)
    report["meter"] = dict(ticks=ticks, seconds=elapsed, tps=ticks/elapsed if elapsed else 0,
                           fights=sum(t["fights"] for t in timings))
    report.pop("outcome", None)
    if error or any(r["phase"] == "failed" for r in reports):
        report.update(phase="failed", error=error or next(r["error"] for r in reports if r["phase"] == "failed"))
    elif final:
        if len(reports) == replicas and all(r["phase"] == "review" for r in reports):
            report.update(phase="review", outcome="benchmarked", stage=None)
        else:
            report.update(phase="paused")
    elif not live:
        report.update(phase="practice")
    a.write(root / "review.json", report)
    return report
