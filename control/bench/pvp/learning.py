"""Paired learning curves for two standalone initializations and tick routing."""
from pathlib import Path
from unittest.mock import patch

import numpy as np

import architecture as ar

w, a, r = ar.w, ar.a, ar.r
KEY = "learning"
ARMS = ("scratch", "distilled", "every")
ROUNDS = 12
WIDTH = 32
CHECKS = (0, 4, 8, 12)


def schedule(number, repeat):
    if not 1 <= number <= 999 or repeat not in (0, 1):
        raise ValueError("Invalid seed reservation")
    first = 3500000000 + number * 8192 + repeat * 4096
    return dict(teacher=first, training=[first+64*i for i in range(1, ROUNDS+1)],
                panels=[dict(generation=g, matched=first+3072+i*256,
                             direct=first+3200+i*256, count=64 if g == ROUNDS else 32)
                        for i, g in enumerate(CHECKS)])


# Identical inputs at demonstration and inference. History is the actor's own.
OBS = """
import { supplies } from './combat-loadout.js';
import { weaponStyle } from './combat-read.js';
import { items, spells } from './combat-items.js';
export function memory() {
    let last = -100, meal = -100, prev = 0, gap = 0;
    function observe(t, v) {
        const kit = supplies(v,v);
        const threat = v.incomingStyle ?? weaponStyle(v.foe.weapon ?? -1);
        const d = v.foe.distance;
        const x = [
            1, v.hp/v.maxHp, +(v.foe.hp != null), (v.foe.hp ?? 0)/(v.foe.maxHp || 99),
            Math.min(d/12,1), +(d === 1), +(d === 0), +!!v.caught,
            +!!v.ancient, v.points/99, Math.min(kit.healing/80,1),
            ...['melee','ranged','magic'].map(s=>+(threat===s)),
            ...[8,16,32].map(p=>+!!((v.overhead??0)&p)),
            ...[0,1,2,3,4,5,6].map(i=>+(prev===i)),
            Math.min(8,t-last)/8, Math.min(4,t-meal)/4,
            +!!kit.ranged.length,+!!kit.magic.length,+!!kit.melee.length,
            (v.energy??0)/100, +!!v.impact, Math.max(-1,Math.min(1,(d-gap)/2))
        ];
        gap = d;
        if(x.length !== 32 || !x.every(Number.isFinite)) throw Error('Bad observation');
        return x;
    }
    function record(t,v,o) {
        const p = o.primary, extra = o.extras.filter(Boolean);
        const id = extra.find(e=>items[e.equip]?.[0]===3)?.equip ?? v.weapon;
        const spell = p && 'cast' in p && spells.find(s=>s.component===p.component);
        prev = !p ? 0 : 'attack' in p ? (weaponStyle(id??-1)==='ranged'?2:1) :
            'cast' in p ? (spell?.freeze?4:3) : 'eat' in p ? 5 : 6;
        if(prev>=1 && prev<=4) last=t;
        if(prev===5) meal=t;
        return [prev, ...[12,13,14,10,11].map(k=>+(v.active.includes(k)||extra.some(e=>e.pray===k))),
            +extra.some(e=>e.special),+extra.some(e=>[4,7].includes(items[e.equip]?.[0]))];
    }
    return {observe,record};
}
"""


def worker(folder, block, pool, history):
    original, ending, simulate = w.sim.stage, w.sim.ending, w.sim.simulate
    teach = pool[0].get("arch", {}).get("teacher")
    lessons = []

    def stage(root, engines):
        result = ar.stage(root, engines, pool, original)
        lock = root / w.sim.P.LOCK
        (lock / "memory.ts").write_text(OBS)
        edit = a.b.bench.edit
        # Close the existing verified footprint to automatic follow/stack steps.
        # Preserve the engine's out-of-arena assertion for every participant.
        edit(lock / "pvp.ts", [
            ("import { isLineOfSight, isLineOfWalk }", "import { changeLandCollision, isLineOfSight, isLineOfWalk }"),
            ("await World.start(false, false);", """await World.start(false, false);
            const wall = (x,z) => changeLandCollision(x,z,0,true);
            const right = east ? 3200 : 3136;
            for(let z=3517; z<=3776; z++) {
                wall(z>=3712 ? 3057 : 3071,z);
                wall(right,z);
            }
            for(let x=3057; x<=right; x++){
                wall(x,3517);
                wall(x,3776);
                if(x<3072) wall(x,3711);
            }"""),
        ])
        if teach:
            edit(lock / "wilderness.ts", [
                ("export function wilderness", "import { memory } from './memory.js';\nexport function wilderness"),
                ("let previous:", "const sensor=memory(); let previous:"),
                ("const orders = actors.map", "const features=arch.teacher && sensor.observe(t,v); const orders = actors.map"),
                ("return orders[choice];", """if(arch.teacher) (stats.lesson??=[]).push(
                    [...features,...sensor.record(t,v,orders[choice]),+stats.withdrawing,...x]);
                return orders[choice];"""),
            ])
        else:
            edit(lock / "v15.ts", [
                ("const WIDTH = 20;", "import { memory } from './memory.js';\nconst WIDTH = 20;"),
                ("if ((w.length !== V15_SIZE", """const single = w.length === 458;
    const sensor = memory();
    const width = single ? 32 : WIDTH;
    if ((!single && w.length !== V15_SIZE"""),
                ("const sequence = w.length !== V15_SIZE", "const sequence = !single && w.length !== V15_SIZE"),
                ("const ctx = [", "const ctx = single ? sensor.observe(t,v) : ["),
                ("i < WIDTH;", "i < width;"), ("row * WIDTH", "row * width"),
                ("w[14 * WIDTH", "w[14 * width"),
                ("const a = out.primary;", "if(single) sensor.record(t,v,out); const a = out.primary;"),
            ])
        return result

    def capture(raw):
        lessons.append(raw["sample"]["full"]["parity"]["lesson"])
        return ending(raw)

    def annotate(*args):
        rows = simulate(*args)
        for row, examples in zip(rows, lessons, strict=True):
            row["lesson"] = examples
        return rows

    with patch.object(w.sim, "stage", stage), patch.object(
            w.sim, "ending", capture if teach else ending), patch.object(
            w.sim, "simulate", annotate if teach else simulate):
        w.sim.worker(folder, block, pool, history, None)


def initialize(base, seed, rows):
    # Same random draw and architecture. Only the second arm sees teacher labels.
    rng = np.random.default_rng(seed)
    raw = rng.normal(0, .08, 14*WIDTH+10)
    data = np.asarray([x for row in rows for x in row["lesson"]], dtype=float)
    if data.shape[1] != WIDTH+33 or not np.isfinite(data).all():
        raise ValueError("Invalid demonstrations")
    x, y = data[:, :WIDTH], data[:, WIDTH:]
    action = y[:, 0].astype(int)
    target = np.column_stack([np.eye(7)[action], y[:, 1:8]])
    model = raw[:-10].reshape(14, WIDTH).copy()
    leave = np.zeros(24)
    # Primary softmax and independent secondary Bernoulli outputs.
    for _ in range(240):
        logits = x @ model.T
        prob = 1/(1+np.exp(-logits.clip(-40,40)))
        exp = np.exp(logits[:, :7]-logits[:, :7].max(axis=1, keepdims=True))
        prob[:, :7] = exp/exp.sum(axis=1, keepdims=True)
        model += .65*((target-prob).T @ x/len(x) - .0008*model)
        if y[:, 8].any():
            context = y[:, 9:]
            p = 1/(1+np.exp(-(context @ leave).clip(-40,40)))
            leave += .3*(context.T @ (y[:, 8]-p)/len(x) - .0008*leave)
    learned = np.r_[model.ravel(), raw[-10:]]
    def mono(weights, output):
        return dict(base, arch=dict(name="mono", weights=weights.round(8).tolist(),
                                    leave=output.round(8).tolist(), learning=True))
    policies = [mono(raw, np.zeros(24)), mono(learned, leave),
                dict(base, arch=dict(name="every", learning=True))]
    return policies, dict(frames=len(x), actions=np.bincount(action, minlength=7).tolist(),
                          withdrawals=int(y[:, 8].sum()),
                          inSampleAccuracy=float(((x @ model[:7].T).argmax(1)==action).mean()))


def candidates(policy, seed, g):
    if policy["arch"]["name"] == "every":
        return ar.proposals(policy, seed, g % 4)
    rng = np.random.default_rng(seed)
    arch = policy["arch"]
    result = [policy]
    for scale in (.055, .13):
        delta = rng.normal(size=458)*scale
        logout = rng.normal(size=24)*scale
        for sign in (1, -1):
            updated = dict(arch, weights=(arch["weights"]+sign*delta).round(8).tolist(),
                           leave=(arch["leave"]+sign*logout).round(8).tolist())
            result.append(dict(policy, arch=updated))
    return result


def evaluate(panel, root, label, design, frozen, origin):
    w.frozen(root/(label+".json"), frozen)
    ids = [4, 5, 6]
    pool = frozen + [w.specialist(origin, i) for i in (1, 2)] + [frozen[0]]
    count = design["count"]
    rows = panel("validation", "validation-"+label, design["matched"], count, 2,
                 pool, [(i,k) for i in range(4) for k in ids])
    pairs = [(u,v) for i in range(1,4) for u,v in ((0,i),(i,0))]
    duels = panel("referee", "referee-"+label, design["direct"], count//2, 1, frozen, pairs)
    verdicts = {}
    for i, arm in enumerate(ARMS, 1):
        tested = [dict(x, trial=int(x["trial"] == i)) for x in rows if x["trial"] in (0,i)]
        heads = [dict(x, trial=int(x["trial"] == i), rival=int(x["rival"] == i))
                 for x in duels if i in (x["trial"],x["rival"])]
        v = w.ref.judge(tested, heads, ids)
        if i < 3:
            v["vsEvery"] = ar.comparison(rows, 3, i, ids)
        verdicts[arm] = v
    board = w.board(rows, 4)
    runner = w.board([x for x in rows if x["rival"] == 5], 4)
    w.finish(root/("validation-"+label), dict(games=len(rows), scores=board, runner=runner))
    w.finish(root/("referee-"+label), dict(games=len(duels), verdicts=verdicts))
    return dict(label=label, design=design, scores=board, runner=runner,
                digests=[a.checkpoint_id(p) for p in frozen], evaluation=verdicts)


def run(root, source, plan, workers, size, stop):
    if plan["generations"] != ROUNDS or plan["preset"] != KEY:
        raise ValueError("Unexpected learning budget")
    state = a.read(source / "state.json")
    base, origin = state["champion"], state["origin"]
    if (a.checkpoint_id(base) != state["digest"] or a.checkpoint_id(origin) != state["initial"]
            or state["source"] != w.version()):
        raise ValueError("Source checkpoint mismatch")
    designs = [schedule(plan["number"], i) for i in range(2)]
    manifest = dict(plan=dict(plan, openings=16), parent=state["digest"], origin=state["initial"],
                    source=state["source"], runner=w.sim.P.sha(Path(__file__)),
                    architecture=w.sim.P.sha(Path(ar.__file__)), designs=designs)
    total = sum(p["count"] for d in designs for p in d["panels"])
    report = dict(plan=manifest["plan"], manifest=manifest, phase="practice", arms=ARMS,
                  workers=workers, rounds=[], checkpoints=[], teachers=[],
                  goals=dict(practice=2*(96+1440*ROUNDS), validation=24*total, referee=6*total))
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
                for rep, d in enumerate(designs, 1):
                    report.update(replicate=rep, generation=0)
                    teacher = dict(base, arch=dict(name="six", teacher=True, learning=True))
                    name = f"round-{rep}-teacher"
                    seed = d["teacher"]
                    rows = panel("practice", name, seed, 16, 1, [teacher]+ar.rivals(base, seed, 0),
                                 [(0, k) for k in (1, 2, 3)])
                    current, stats = initialize(base, seed, rows)
                    w.finish(root/name, dict(games=len(rows), **stats))
                    report["teachers"].append(stats)
                    for g in range(ROUNDS+1):
                        report["generation"] = g
                        label = f"{rep}-{g:02d}"
                        if g:
                            seed = d["training"][g-1]
                            pool = [q for p in current for q in candidates(p, seed, g-1)]
                            pool += ar.rivals(base, seed, (g-1)%4)
                            name = "round-"+label
                            rows = panel("practice", name, seed, 16, 1, pool,
                                         [(i,k) for i in range(15) for k in (15,16,17)])
                            scores = w.board(rows, 15)
                            selection = {}
                            for i, arm in enumerate(ARMS):
                                k = w.ranking(scores, range(5*i,5*i+5))
                                current[i] = pool[k]
                                selection[arm] = dict(slot=k-5*i, digest=a.checkpoint_id(pool[k]),
                                                      score=scores[k]["points"])
                            record = dict(label=label, games=len(rows), selection=selection)
                            w.finish(root/name, dict(record, scores=scores))
                            w.frozen(root/name/"winners.json", current)
                            report["rounds"].append(record)
                        if g in CHECKS:
                            result = evaluate(panel, root, label, d["panels"][CHECKS.index(g)],
                                              [base]+current, origin)
                            report["checkpoints"].append(result)
                report.update(phase="review", outcome="benchmarked", stage=None)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(path, report)
