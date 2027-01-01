"""Matched Wilderness architecture experiment. Only disposable engines are edited."""
import json
from pathlib import Path
from unittest.mock import patch

import numpy as np
import research as r

a, w = r.a, r.w
KEY = "architecture"
ARMS = ("six", "every", "persist", "mono")
BASE = 3381000000


def schedule(number):
    if type(number) is not int or not 1 <= number <= 999:
        raise ValueError("Invalid seed reservation")
    start = BASE + number * 4096
    return [start + 64 * j for j in range(4)], start + 1024, start + 2048


def initial(parent):
    # The pinned simulator carries the independent 14 x 20 action matrix + 10 attributes.
    flat = a.read(Path("v15/model.json"))["weights"]
    if len(flat) != 290 or not np.isfinite(flat).all():
        raise ValueError("Invalid standalone model")
    return [
        dict(parent, arch=dict(name="six")),
        dict(parent, arch=dict(name="every")),
        dict(parent, arch=dict(name="persist", gate=[0.] * 24)),
        dict(parent, arch=dict(name="mono", weights=flat, leave=[0.] * 24)),
    ]


def proposals(parent, seed, generation):
    """Two mirrored pairs per branch, common selector and combat perturbations."""
    result = [parent]
    rng = np.random.default_rng(seed)
    spec = parent["arch"]
    name = spec["name"]
    combat = w.mechanics.population([parent["combat"]], seed, generation, 4, None)
    for scale in (.055, .13):
        routing = rng.normal(size=(3, 24)) * scale
        gate = rng.normal(size=24) * scale
        action = rng.normal(size=290) * scale
        for i, sign in enumerate((1, -1)):
            def add(values, noise):
                return (np.asarray(values) + sign * noise).round(8).tolist()

            change = dict(spec)
            if name == "mono":
                change.update(weights=add(spec["weights"], action), leave=add(spec["leave"], gate))
                child = dict(parent, arch=change)
            else:
                if name == "persist":
                    change["gate"] = add(spec["gate"], gate)
                child = dict(parent, arch=change, intent=add(parent["intent"], routing))
                if scale == .13:
                    child["combat"] = a.weights(combat[i + 1])
            result.append(child)
    return result


def stage(root, engine_pool, policies, original):
    """Bind one panel's immutable policies to its private simulation copy."""
    result = original(root, engine_pool)
    lock = root / w.sim.P.LOCK
    edit = a.b.bench.edit
    specs = json.dumps([p.get("arch", {"name": "six"}) for p in policies], allow_nan=False)
    edit(lock / "mixed-fixture.ts", [
        ("const fight = fullCombat({...common,",
         "const arch = " + specs + """[meta.trial];
    const mono = arch.name === 'mono';
    const fight = mono ? fullCombat({...config, weights:undefined, backbone:undefined,
        pursuit:false, mode:'escape', v15:arch.weights, explore:undefined, fork:undefined})
        : fullCombat({...common,"""),
        ("const chase = fullCombat({...common,", "const chase = mono ? fight : fullCombat({...common,"),
        ("const escape = fullCombat({...config,", "const escape = mono ? fight : fullCombat({...config,"),
        ("test.policies[meta.trial], probe.metrics);", "test.policies[meta.trial], probe.metrics, arch);"),
    ])
    edit(lock / "wilderness.ts", [
        ("stats: any)", "stats: any, arch: any)"),
        ("const scores = weights.map", """const dot = (row: number[]) => row.reduce((s,b,j) => s + b*x[j],0);
            if (arch.name === 'mono') {
                // One action network. The logout output never routes to another controller.
                stats.withdrawing = dot(arch.leave) > 0;
                visits[stats.withdrawing ? 2 : 0]++;
                previous = stats.withdrawing ? 2 : 0;
                distance = gap; z = v.z; enemyZ = target; since++;
                return actors[0].step(t,v);
            }
            const scores = weights.map"""),
        ("decisions++ % 6 === 0 && previous !== undefined",
         """previous !== undefined && (arch.name === 'six' ? decisions % 6 === 0 :
                arch.name === 'every' || (arch.name === 'persist' && dot(arch.gate) >= 0))"""),
        ("visits[choice]++;", "decisions++; visits[choice]++;"),
    ])
    return result


def worker(folder, block, pool, history):
    original = w.sim.stage

    def build(root, engine_pool):
        return stage(root, engine_pool, pool, original)

    with patch.object(w.sim, "stage", build):
        w.sim.worker(folder, block, pool, history, None)


def blocks(start, n, size):
    return [(v, c, k + i, size) for v, c, k, count in w.blocks(start, n)
            for i in range(0, count, size)]


def rivals(base, seed, j):
    enemies = [base]
    for role in (1, 2):
        variant = w.population(base, seed + 10000000 + role, j, 4)[7]
        enemies.append(w.specialist(variant, role))
    return enemies


def comparison(rows, n, m, ids):
    duo = [dict(row, trial=int(row["trial"] == m))
           for row in rows if row["trial"] in (n, m)]
    paired, effects = w.ref.matched(duo, ids)
    levels = {row["seed"]: row["level"] for row in duo}
    return dict(points=sum(paired.values()), delta=effects,
                lower=w.ref.lower_bound(paired, levels) / len(duo) * 2 / 100)


def run(root, source, plan, workers, size, stop):
    if plan["generations"] != 4 or plan["preset"] != KEY:
        raise ValueError("Architecture protocol requires four generations")
    seeds, held, direct = schedule(plan["number"])
    state = a.read(source / "state.json")
    base, origin = state["champion"], state["origin"]
    if (a.checkpoint_id(base) != state["digest"] or a.checkpoint_id(origin) != state["initial"]
            or state["source"] != w.version()):
        raise ValueError("Source checkpoint mismatch")
    current = initial(base)
    plan = dict(plan, openings=16)
    manifest = dict(plan=plan, parent=state["digest"], origin=state["initial"],
                    source=state["source"], runner=w.sim.P.sha(Path(__file__)),
                    branches=[a.checkpoint_id(x) for x in current],
                    training=seeds, evaluation=held, direct=direct)
    report = dict(plan=plan, manifest=manifest, phase="practice", arms=ARMS,
                  workers=workers, rounds=[], goals=dict(practice=7680, validation=2880, referee=1024))
    path = root / "review.json"

    def panel(phase, name, design, pool, pairs):
        report.update(phase=phase, stage=name)
        a.write(path, report)
        if stop():
            raise a.Paused
        return w.play(root / name, design, pool, pairs, workers, stop, held=True)

    with a.exclusive(root):
        w.frozen(root / "manifest.json", manifest)
        if path.exists() and a.read(path)["phase"] == "review":
            return
        try:
            with r.runner.Scheduler(size) as scheduler, patch.object(a, "simulate", scheduler.simulate):
                for j, seed in enumerate(seeds):
                    report["generation"] = j + 1
                    entrants = [q for p in current for q in proposals(p, seed, j)]
                    pool = entrants + rivals(base, seed, j)
                    name = f"round-{j+1:02d}"
                    pairs = [(i, k) for i in range(20) for k in range(20, 23)]
                    rows = panel("practice", name, blocks(seed, 16, 1), pool, pairs)
                    scores = w.board(rows, 20)
                    selection = {}
                    for i, arm in enumerate(ARMS):
                        k = w.ranking(scores, range(5*i, 5*i+5))
                        current[i] = pool[k]
                        selection[arm] = dict(slot=k-5*i, digest=a.checkpoint_id(pool[k]),
                                               score=scores[k]["points"])
                    record = dict(games=len(rows), scores=scores, selection=selection)
                    w.finish(root/name, record.copy())
                    w.frozen(root/name/"winners.json", current)
                    report["rounds"].append(record)
                # Freeze every finalist. No subsequent score selects a policy.
                frozen = [base] + current
                w.frozen(root/"finalists.json", frozen)
                report["finalists"] = [a.checkpoint_id(x) for x in frozen]
                ids = [5, 6, 7]
                pool = frozen + [w.specialist(origin, i) for i in (1, 2)] + [base]
                rows = panel("validation", "validation", blocks(held, 96, 4), pool,
                             [(i, k) for i in range(5) for k in ids])
                board = w.board(rows, 5)
                w.finish(root/"validation", dict(games=len(rows), scores=board))
                pairs = [(u,v) for i in range(1,5) for u,v in ((0,i),(i,0))]
                duels = panel("referee", "referee", blocks(direct, 64, 4), frozen, pairs)
                verdicts = {}
                for i, arm in enumerate(ARMS, 1):
                    tested = [dict(x, trial=int(x["trial"] == i))
                              for x in rows if x["trial"] in (0,i)]
                    heads = [dict(x, trial=int(x["trial"] == i), rival=int(x["rival"] == i))
                             for x in duels if i in (x["trial"], x["rival"])]
                    verdict = w.ref.judge(tested, heads, ids)
                    if i > 1:
                        verdict["vsSix"] = comparison(rows, 1, i, ids)
                    verdict["runner"] = w.board([x for x in tested if x["rival"]==6],2)
                    verdicts[arm] = verdict
                w.finish(root/"referee", dict(games=len(duels), verdicts=verdicts))
                report.update(phase="review", outcome="benchmarked", stage=None,
                              evaluation=verdicts, scores=board)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(path, report)
