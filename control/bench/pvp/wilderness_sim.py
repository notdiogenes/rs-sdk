"""Disposable Wilderness simulator. Both seats use the same controller path."""

import gzip
import json
from pathlib import Path
import tempfile
import shutil
from unittest.mock import patch

import autonomous as a
import mechanics
import training_lineup as kits
import v15_agency as agency

HERE = Path(__file__).resolve().parent
P = a.b.parity
TEMPLATE = (HERE / "wilderness.ts.in").read_text()
# Freeze the role-specific backbones once. The fixture itself always permits escape.
DM = P.fixtures("wilderness", "deathmatch22", 0, 1)
BASE = DM[1]["v13-base"]
OPTIONS = DM[0][0]["mixed"]["policy"]


def stage(root, pool):
    engine = mechanics.stage(root, dict(pool=pool, temperature=1.0))
    lock = root / P.LOCK
    (lock / "wilderness.ts").write_text(TEMPLATE)
    a.b.bench.edit(
        lock / "mixed-fixture.ts",
        [
            (
                "import { arenaRouteContact }",
                "import { wilderness } from './wilderness.js';\nimport { arenaRouteContact }",
            ),
            (
                "const fighter = (defending ? fullCombat : oldFull)(config);",
                """
    const meta = {...test.meta, trial:defending ? test.meta.trial : test.meta.foeIndex};
    const common = {...config, mode:'deathmatch', backbone: """
                + json.dumps(BASE)
                + """, policy:"""
                + json.dumps(OPTIONS)
                + """};
    const fight = fullCombat({...common, ...options('v16.4',{...meta,escape:false},true,probe)});
    const chase = fullCombat({...common, ...options('v16.4',{...meta,escape:true},false,probe)});
    const escape = fullCombat({...config, ...options('v15',meta,true,probe), mode:'escape'});
    const fighter = wilderness([fight,chase,escape], test.policies[meta.trial], probe.metrics);
    let entered=false;""",
            ),
            (
                "if (!session && !test.simultaneous && defending && counts.contact < 0) return null;",
                """
            // Begin with an ordinary attack from the aggressor. No policy can run before contact.
            entered ||= hit || v.targetDamage !== undefined;
            if (!entered) return defending ? null : {attack:other.slot};""",
            ),
        ],
    )
    # Snapshot each fighter's decision at the start of a separation. The
    # simulator still needs to observe combat, 11 clear ticks and actual logout.
    a.b.bench.edit(
        lock / "pvp.ts",
        [
            # GameMap.init loads the entire 64-row northern square. Stacked
            # fighters can step past DEEP + 6 without leaving that square.
            # Keep all other visibility, plane and map guards intact.
            (
                "p.z > DEEP.z + 6",
                "p.z > (mixed?.autonomous && mixed.verifyEscape ? (DEEP.z | 63) : DEEP.z + 6)",
            ),
            (
                "const windows = mixed?.autonomous",
                "let leaving: number[] | undefined; const windows = mixed?.autonomous",
            ),
            (
                "const clearSeats = [0, 1].filter(i => windows[i]!.clearTicks === ESCAPE_CLEAR_TICKS);",
                """if (normal !== 'draw') leaving = undefined;
            else leaving ??= [0,1].filter(i =>
                (i === match.side ? sample!.full : sample!.rivalFull).parity.withdrawing);
            const clearSeats = (leaving?.length ? leaving : [0,1]).filter(i =>
                windows[i]!.clearTicks === ESCAPE_CLEAR_TICKS);
            if (clearSeats.length) Object.assign(sample!, {leaving});""",
            ),
            (
                "if (!normal && (fixture?.probeAt === undefined ? escapeWindow.clearTicks === delay",
                "if (!normal && (!windows || sample!.clearSeats) && (fixture?.probeAt === undefined ? escapeWindow.clearTicks === delay",
            ),
        ],
    )
    # Retain the learned spell alternatives from the separate pursuit search.
    shutil.copyfile(HERE / "pursuit_spells.ts.in", lock / "pursuit-spells.ts")
    a.b.bench.edit(
        lock / "mixed-fixture.ts",
        [
            (
                "wait:search.wait,stats:watch.metrics",
                "wait:search.wait,spells:search.spells,stats:watch.metrics",
            ),
            (
                "samples:[],routes:0",
                "samples:[],spellWindows:0,spellChanges:0,routes:0",
            ),
        ],
    )
    path = lock / "full-combat.ts"
    a.b.bench.edit(
        path,
        [
            (
                "import { locomotion",
                "import { spellPolicy } from './pursuit-spells.js';\nimport { locomotion",
            ),
            (
                "const refine=config.window",
                "const spells=config.window?.spells && spellPolicy(config,config.window.spells,config.window.stats); const refine=config.window",
            ),
        ],
    )
    source = path.read_text()
    hook = "const choice=refine && !stopped ? refine(v,draft,Math.max(0,ready-t),selfLeft>0):draft;"
    if source.count(hook) != 2:
        raise ValueError("Changed spell dispatch")
    path.write_text(
        source.replace(
            hook,
            hook.replace("const choice=", "const prior=")
            + "const choice=spells && !stopped ? spells(t,v,prior,Math.max(0,ready-t)):prior;",
        )
    )
    return engine


def fixtures(cell, first, n, policies, pairs, held):
    games, nets = P.fixtures("wilderness", cell, first, n)
    result = []
    for g in games:
        seed, side = g["seed"], g["side"]
        m = g["mixed"]
        m.pop("fleet")
        m.update(autonomous=True, policies=policies)
        label, left, right = (
            a.panel.held(seed, True) if held else mechanics.practice(seed, False)
        )
        if left:
            m["defender"], m["attacker"] = (right, left) if side else (left, right)
        for k in ("defender", "attacker"):
            kit = m[k]
            kits.clean(kit, seed)
            if kits.SWORD in kit["worn"].values() or any(
                i == kits.SWORD for i, _ in kit["pack"]
            ):
                raise ValueError("Excluded weapon")
        for trial, rival in pairs:
            meta = dict(
                trial=trial,
                foeIndex=rival,
                arm="v15",
                rival="v15",
                escape=True,
                collect=False,
                temperature=1,
                loadout=label,
                stream=0,
            )
            result.append(
                dict(
                    g, candidate=str(trial), rival=str(rival), mixed=dict(m, meta=meta)
                )
            )
    return result, nets


def ending(r):
    end = agency.outcome(r, True)[0]
    if r["outcome"] == "logout":
        leaving = r["sample"]["leaving"]
        if not leaving:
            return "mutual"
        if not set(r["sample"]["clearSeats"]).issubset(leaving):
            raise ValueError("Logout without withdrawal")
    return end


def simulate(root, folder, block, policies, pairs, held):
    with patch.dict(P.learn.run.__globals__, ROOT=root):
        path, games = P.bt.batch(
            folder,
            "wilderness",
            [block],
            lambda *args: fixtures(*args, policies, pairs, held),
            1,
        )
    rows = []
    with gzip.open(path) as f:
        for g, r in zip(games, map(json.loads, f), strict=True):
            if (r["seed"], r["side"], r["arm"], r["rival"]) != (
                g["seed"],
                g["side"],
                g["candidate"],
                g["rival"],
            ):
                raise ValueError("Unmatched fight")
            sample = r["sample"]
            end = ending(r)
            me, foe = sample["full"], sample["rivalFull"]
            for actor in (me, foe):
                if (
                    actor["targetErrors"]
                    or actor.get("unconfirmed")
                    or not sum(actor["parity"]["intent"])
                ):
                    raise ValueError(
                        (
                            "Invalid Wilderness contact",
                            r["seed"],
                            end,
                            actor["parity"]["intent"],
                        )
                    )
            if any(
                actor["parity"]["swordTicks"] or actor["parity"]["sword"]
                for actor in (me, foe)
            ):
                raise ValueError("Excluded sword used")
            data = me["parity"]
            m = g["mixed"]
            loadout = P.digest([m["defender"], m["attacker"]])
            rows.append(
                dict(
                    seed=r["seed"],
                    side=r["side"],
                    trial=int(r["arm"]),
                    rival=int(r["rival"]),
                    level=int(block[0][-2:]),
                    kit=m["meta"]["loadout"],
                    loadout=loadout,
                    end=end,
                    intent=data["intent"],
                    changes=data["intentChanges"],
                    returns=data["returns"],
                    opponentIntent=foe["parity"]["intent"],
                    terminal=r["outcome"],
                    withdrawal=sample.get("leaving"),
                    logout=sample.get("logoutProof"),
                    ticks=r["ticks"],
                    opening=sample["frames"][0][:4],
                )
            )
    return rows


def worker(folder, z, pool, history, design):
    from multiprocessing.util import Finalize
    import speed

    # Each process owns a disposable copy and reuses Bun within this stage.
    global cache
    if cache is None:
        scratch = tempfile.TemporaryDirectory(dir=folder)
        root = Path(scratch.name)
        stage(
            root,
            [
                dict(a.seq.policy(p["combat"]), w=p["w"], spells=p["spells"])
                for p in pool
            ],
        )
        speed.enable_streams(root)
        speed.venue = "wilderness"
        engine = speed.Engine()
        speed.engines = [engine]
        speed.bench.LocalGame._spawn = speed.field_spawn
        Finalize(None, engine.close, exitpriority=1)
        Finalize(None, scratch.cleanup, exitpriority=0)
        cache = scratch
    _, cell, seed, count = z
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path = Path(tmp)
        pairs = history["direct"] if seed >= history["threshold"] else history["pairs"]
        rows = simulate(
            Path(cache.name),
            path,
            (cell, seed, count),
            [p["intent"] for p in pool],
            pairs,
            history["held"],
        )
        batch = a.destination(path, z)
        P.save(batch, rows)
        batch.replace(a.destination(folder, z))


cache = None
