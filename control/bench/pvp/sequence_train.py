"""Paired, finite-duration weapon options. All interventions end before scoring a fight."""

import json, sys
from collections import Counter
from unittest.mock import patch
import numpy as np
import context_train as first
from context_train import b, PARENT, observer, read

OUT = first.OUT.parent / "sequence"
W = 39
IDS = [0, 1231, 1305, 4151, 1231, 1305, 4151, 4153]
TRAIN = [observer.fields(4090000000 + i * 1000000, 24) for i in range(2)]
VALID = observer.fields(4092000000, 16)
ZERO = [[0] * W for _ in range(7)]


def stage(root, model):
    engine = first.stage(root, model)
    lock = root / b.parity.LOCK
    file = lock / "context-weapons.ts"
    b.bench.edit(
        file,
        [
            (
                "const option = alternatives[best],",
                """if (head.sequence) best=selectOption(head.sequence,x,mask,held);
    const option = alternatives[best],""",
            ),
            (
                "export type ContextHead = {",
                """import {selectOption} from './sequence-weapons.js';
export type ContextHead = {""",
            ),
        ],
    )
    b.bench.edit(
        lock / "mixed-fixture.ts",
        [
            (
                "throw Error('Invalid mixed fighter reset');",
                """throw Error('Invalid mixed fighter reset');
    if (kit.strata) {
        p.setVar(300,kit.strata.energy*10);

    }""",
            ),
        ],
    )
    for f in (lock / "mixed-fixture.ts", root / b.parity.DUEL):
        b.bench.edit(
            f,
            [
                (
                    "context:{...search.weapons.context,record(j",
                    """context:{...search.weapons.context,
            sequence:{...search.weapons.sequence,
                opening:meta.openingArm,delay:meta.openingDelay,
                clock:()=>watch.metrics.frames??0,
                trace:(name,...vals)=>{
                    if(own)(watch.metrics.seq??=[]).push([watch.metrics.frames,name,...vals]);
                }
            },record(j""",
                ),
                (
                    "base.action(a); if(a.walk)",
                    """if(a.special||a.equip)
            (metrics.sent??=[]).push([metrics.frames,a.special?'button':'equip',a.special?worn(3):a.equip]);
        base.action(a); if(a.walk)""",
                ),
                (
                    "metrics.damage+=v.targetDamage??0;",
                    """metrics.damage+=v.targetDamage??0;
        metrics.frames=(metrics.frames??0)+1;
        const incoming=v.hits.reduce((n,h)=>n+(h.type==='damage_taken'?h.damage:0),0);
        if(!beforeGear||beforeGear[3]!==worn(3)||metrics.lastEnergy!==Number(p.getVar(300))||incoming||v.targetDamage)
          (metrics.observed??=[]).push([metrics.frames,worn(3)??-1,Number(p.getVar(300)),v.targetDamage??0,incoming]);""",
                ),
            ],
        )
    # For evaluation, use the existing server roll auditor in both simulators.
    if not any(
        "trial" in m.get("weapons", {}).get("sequence", {}) for m in model["pool"]
    ):
        b.bench.edit(
            lock / "combat-audit.ts",
            [
                # Match combatAudit.finish for non-damaging binds in listen().
                (
                    "return { rolls, valid: !error && !first && rolls.every(r => r.accurate === (r.damage !== undefined)) };",
                    """
                const invalid=rolls.find(r=>(r.accurate && !(r.style==='bind' && r.max===0)) !== (r.damage!==undefined));
                return {rolls,error,first,invalid,valid:!error&&!first&&!invalid};""",
                ),
                (
                    "} else if (name === '[proc,pvp_melee_damage]'",
                    """    if (dagger || cleave || maul || whip) {
                source.sequenceHits?.push([source.invGetSlot(94,3)?.id,rolls.at(-1)]);
            }
        } else if (name === '[proc,pvp_melee_damage]'""",
                ),
            ],
        )
        for f in (lock / "mixed-fixture.ts", root / b.parity.DUEL):
            b.bench.edit(
                f,
                [
                    (
                        "let beforeGear; const worn=",
                        "metrics.specialRolls=p.sequenceHits=[]; let beforeGear; const worn=",
                    )
                ],
            )
        b.bench.edit(
            root / b.parity.DUEL,
            [
                (
                    "import { seedRolls,",
                    """import {combatAudit} from '../../tools/lockstep/combat-audit.js';
import { seedRolls,""",
                ),
                (
                    "for (; [a, b].every",
                    """const finishRolls=combatAudit([a,b],1,true).listen();
    for (; [a, b].every""",
                ),
                (
                    "    endRolls();",
                    """    const auditResult=finishRolls();
    if(!auditResult.valid) throw Error('Duel audit failure '+JSON.stringify([seed,auditResult.error,auditResult.first,auditResult.invalid]));
    endRolls();""",
                ),
            ],
        )
    return engine


def policy(w=ZERO, margin=0, trial=None):
    seq = dict(policy=w, margin=margin)
    if trial is not None:
        seq.update(trial=trial)
    return dict(
        PARENT, weapons=dict(context=dict(weights=[[0] * 27] * 7), sequence=seq)
    )


def outfits(s, held):
    label, x, y = first.outfits(s, True)
    if s < 4092000000:
        for i, k in enumerate([x, y]):
            k["strata"] = dict(energy=[0, 25, 50, 75, 100][(s // 4 + i) % 5])
    return label, x, y


def expand(games, escape, training, model):
    rows = original(games, escape, training, model)
    for g in rows:
        meta = g.get("mixed", g)["meta"]
        seed = g["seed"]
        m = (seed + g["side"] * 2) % 8
        arm = [1, 2, 3, 7][m % 4] if m < 4 else 0
        meta.update(openingArm=arm, openingDelay=0 if arm else m - 4)
    if eligible is not None:
        rows = [
            g
            for g in rows
            if (g["seed"], g["side"], g.get("mixed", g)["meta"]["rival"]) in eligible
        ]
    return rows


eligible = None
original = b.expand


def simulate(blocks, pool, prefix=""):
    OUT.mkdir(exist_ok=True)
    with patch.multiple(
        b,
        stage=stage,
        expand=expand,
        matches=lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS],
    ), patch.object(b.prior, "outfits", outfits):
        for i in range(0, len(blocks), 2):
            pair = blocks[i : i + 2]
            for z, rows in zip(pair, b.run(pair, pool, False), strict=True):
                b.parity.save(OUT / (prefix + path(z).name), rows)


def path(z):
    return OUT / f"{z[0]}-{z[2]}.json.gz"


def probes(w=ZERO):
    return [policy(w, trial=i) for i in range(8)]


def screen(i, half):
    blocks = TRAIN[i][4:] if half else TRAIN[i][:4]
    simulate(blocks, [probes()[0]], "screen-")


def key(r):
    return r["seed"], r["side"], r["rival"]


def branch(r):
    return next((e for e in r.get("seq", []) if e[1] == "branch"), None)


def checked(r):
    if any(
        r[k] for k in ("unconfirmed", "violations", "errors", "collect", "premature")
    ) or (r["panel"] == "wilderness" and r["skull"]):
        raise ValueError("Faulty execution")
    return r


def screens(block):
    v, c, start, n = block
    result = {}
    expected = {
        (s, d, a) for s in range(start, start + n) for d in range(2) for a in b.RIVALS
    }
    for r in read(OUT / ("screen-" + path(block).name)):
        expected.remove(key(checked(r)))
        if branch(r):
            result[key(r)] = r
    if expected:
        raise ValueError("Missing starts")
    return result


def explore(i, half):
    global eligible
    blocks = TRAIN[i][4:] if half else TRAIN[i][:4]
    w = fit(groups(0), 10) if i else ZERO
    eligible = {k for z in blocks for k in screens(z)}
    try:
        simulate(blocks, probes(w))
    finally:
        eligible = None


def history(r):
    point = branch(r)
    if not point:
        raise ValueError("Missing branch")
    t = point[0]
    return [
        r["kit"],
        r["opening"],
        point,
        [a for a in r.get("seq", []) if a[1] == "prefix"],
        [a for a in r.get("observed", []) if a[0] <= t],
        [a for a in r.get("sent", []) if a[0] < t],
    ]


def groups(i):
    out = []
    for z in TRAIN[i]:
        base = screens(z)
        ordered = {k: {} for k in base}
        for r in read(path(z)):
            k = key(checked(r))
            if r["trial"] in ordered[k] or history(r) != history(base[k]):
                raise ValueError(f"Unpaired branch {k}")
            ordered[k][r["trial"]] = r
        for group in ordered.values():
            if set(group) != set(range(8)):
                raise ValueError("Missing continuation")
            out.append([group[j] for j in range(8)])
    return out


def features(x):
    ready = x[6] * x[7]
    return [
        *x,
        ready,
        *[h * ready for h in x[14:18]],
        *[int(x[4] >= e) for e in (0.25, 0.5, 0.75)],
        ready * x[4],
        x[3] * ready,
        x[1] * ready,
        x[2] * int(x[3] < 0.35),
    ]


def outcome(r):
    t = branch(r)[0]
    # Reward the next 12 frames of net damage plus the terminal result.
    net = sum(
        d - incoming for tick, _, _, d, incoming in r["observed"] if t < tick <= t + 12
    )
    return float(r["win"]) + net / 198


def bins(x):
    return (
        next((j for j, h in enumerate(x[14:18]) if h), 4),
        min(4, int(4 * x[4])),
        min(3, int(4 * x[1])),
        0 if x[5] == 0 else 1 if x[5] <= 3 / 7 else 2,
    )


def fit(samples, l2):
    coef = []
    for j in range(1, 8):
        data = [
            (branch(g[0])[2], outcome(g[j]) - outcome(g[0]))
            for g in samples
            if branch(g[0])[3] & (1 << j)
        ]
        counts = [Counter(bins(x)[i] for x, _ in data) for i in range(4)]
        wt = np.array(
            [
                np.mean(
                    [
                        np.sqrt(len(data) / len(c) / c[k])
                        for c, k in zip(counts, bins(x))
                    ]
                )
                for x, _ in data
            ]
        )
        X = np.array([features(x) for x, _ in data])
        y = np.array([d for _, d in data])
        lhs = X.T * (wt / wt.mean())
        coef.append(np.linalg.solve(lhs @ X + l2 * np.eye(W), lhs @ y).tolist())
    return coef


def candidates():
    # One step of policy improvement, then repeat with learned continuations.
    first_pass = fit(groups(0), 10)
    updated = groups(1)
    second_pass = fit(updated, 10)
    return [
        PARENT,
        policy(first_pass),
        policy(second_pass),
        policy(fit(updated, 50), 0.015),
    ]


def execution(rows):
    results = {str(k): Counter() for k in IDS[1:]}
    for r in rows:
        for k, roll in r.get("specialRolls", []):
            if str(k) in results:
                d = results[str(k)]
                d["rolls"] += 1
                d["accurate"] += int(roll["accurate"])
                d["rolledDamage"] += roll.get("damage", 0)
        frames = r.get("observed", [])
        for event in r.get("seq", []):
            tick, name, j, *_ = event
            if name in ("select", "ready", "cancel") and j:
                results[str(IDS[j])][name + ("Spec" if j >= 4 else "Normal")] += 1
        for tick, name, k in r.get("sent", []):
            if str(k) not in results:
                continue
            d = results[str(k)]
            d[name] += 1
            if name == "equip" and any(
                tick < u <= tick + 3 and h == k for u, h, *_ in frames
            ):
                d["wornAfterRequest"] += 1
        for prev, cur in zip(frames, frames[1:]):
            t, h, e, damage, _ = cur
            if prev[2] - e <= 190 or str(h) not in results:
                continue
            d = results[str(h)]
            d["spends"] += 1
            d["energyUnits"] += prev[2] - e
            d["sameFrameDamage"] += damage
            d["nextTwoFramesDamage"] += sum(v[3] for v in frames if t < v[0] <= t + 2)
    return results


def overview(i):
    g = groups(i)
    states = [branch(a[0]) for a in g]
    return dict(
        screened=sum(z[3] * 4 for z in TRAIN[i]),
        branches=len(g),
        fights=8 * len(g),
        bins=[
            dict(sorted(Counter(str(bins(s[2])[k]) for s in states).items()))
            for k in range(4)
        ],
        ready=[
            sum(
                int(s[4] == IDS[j] and s[2][6] and s[2][7] and bool(s[3] & (1 << j)))
                for s in states
            )
            for j in range(4, 8)
        ],
        interventions=[
            dict(
                action=first.ACTIONS[j],
                legal=len(rows),
                wins=sum(r["win"] for r in rows),
                execution=execution(rows),
            )
            for j in range(8)
            for rows in [[a[j] for a in g if branch(a[0])[3] & (1 << j)]]
        ],
    )


def validate(part):
    simulate(VALID[4:] if part else VALID[:4], candidates())


def select(write=False):
    pool = candidates()
    with patch.object(first, "OUT", OUT):
        val = first.records(VALID, len(pool))
    scores = []
    for j in range(len(pool)):
        rows = [g[j] for g in val]
        if any(
            branch(r) or any(e[1] == "prefix" for e in r.get("seq", [])) for r in rows
        ):
            raise ValueError("Training leakage")
        scores.append(dict(first.summary(val, j), execution=execution(rows)))
    winner = max(
        range(1, len(pool)), key=lambda j: (-scores[j]["timeouts"], scores[j]["wins"])
    )
    model = pool[winner]
    data = dict(
        parent=b.parity.digest(PARENT),
        rounds=[overview(i) for i in range(2)],
        validation=scores,
        winner=winner,
        sequence=model["weapons"]["sequence"],
        candidate=b.parity.digest(model),
    )
    f = OUT / "training.json"
    if write:
        f.write_text(json.dumps(data, indent=2) + "\n")
    elif b.parity.read(f) != data:
        raise ValueError("Training mismatch")
    print(
        "validation", [(s["wins"], s["timeouts"]) for s in scores], winner, flush=True
    )
    return model


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["train"]:
        for i in (0, 1):
            for part in (0, 1):
                screen(i, part)
                explore(i, part)
    if args in (["train"], ["validate"]):
        for part in (0, 1):
            validate(part)
    elif args not in ([], ["report"]):
        raise SystemExit("train, validate, report or verify")
    select(bool(args))
