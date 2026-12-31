"""Local fixtures for learning movement and attack choices. Preserve the v16 executors."""

from concurrent.futures import ThreadPoolExecutor
import copy
import gzip
import json
from itertools import product
from pathlib import Path
import random
import tempfile

import v16_bench as base
from v16_bench import ROOT, bench, parity

OUT = ROOT / "v161"
V16 = parity.read(base.OUT / "model.json")["weights"]
ARMS = ("v15.3", "v16", "v16.1")
RIVALS = ARMS[:2]
SIZE = 220


# In field simulations each actor has its own independent observer. Duel's
# observer belongs to the Browser seat only. Never pass server timers back.
def stage(root, model):
    engine = base.stage(root, {"v16": V16, "v16.1": model["attack"]})
    for path in (root / parity.LOCK / "mixed-fixture.ts", root / parity.DUEL):
        duel = path == root / parity.DUEL
        bench.edit(
            path,
            [
                (
                    "version==='v16'||version==='clone'",
                    "version==='v16'||version==='v16.1'",
                ),
                (
                    "const record=own &&",
                    "const record=" + ("own" if duel else "true") + " &&",
                ),
                ("student && meta.collect ?", "version==='v16.1' && meta.collect ?"),
                (
                    "v16:student || record ?",
                    """motion:version==='v16.1'?{
              temperature:meta.temperature,weights:"""
                    + json.dumps(model["motion"])
                    + """,
              random:random===undefined ? undefined : (random^0x95b714ae)>>>0,
              record:"""
                    + ("own?watch.motion:undefined" if duel else "watch.motion")
                    + """}:undefined,
            v16:student || record ?""",
                ),
                (
                    "samples:[],damage:",
                    "samples:[],windows:0,changes:0,walks:0,moved:0,grad:[],damage:",
                ),
                ("let pending, gear=", "let prevX=p.x,prevZ=p.z;let pending, gear="),
                (
                    "return {metrics,record(s){",
                    """return {metrics,motion(change,g){
                metrics.windows++; metrics.changes+=+change;
                if(g)for(let j=0;j<g.length;j++)metrics.grad[j]=(metrics.grad[j]??0)+g[j];
            },record(s){""",
                ),
                ("base.action(a);", "base.action(a); if(a.walk)metrics.walks++;"),
                (
                    "base.frame(now);",
                    "base.frame(now);metrics.moved+=+(prevX!==p.x||prevZ!==p.z);prevX=p.x;prevZ=p.z;",
                ),
            ],
        )
    # Make the simulator's loaded map boundary explicit in the path query.
    bench.edit(
        root / parity.LOCK / "pvp.ts",
        [
            (
                "{ walk:isLineOfWalk, sight:isLineOfSight },clients[i],mixed",
                """{ walk:(l,x,z,X,Z)=> Z<=DEEP.z+6 && Z>=3518 && X>=(Z>=3712?3058:3072) && X<=3199 && isLineOfWalk(l,x,z,X,Z), sight:isLineOfSight },clients[i],mixed""",
            )
        ],
    )
    return engine


def outfits(seed, held):
    rng = random.Random(seed)
    if seed % 4 == 2:
        return "reconstructed", copy.deepcopy(base.KIT), copy.deepcopy(base.KIT)
    if seed % 4 == 3:
        return "native", None, None

    def kit():
        # Different weapon and armour pools. Compare canonical identities
        # ignoring inventory order and stack sizes, not just the seed.
        pick = rng.choice
        gear = (
            [
                pick([1305, 4151]),
                pick([1185, 1201]),
                pick([1159, 1163]),
                pick([1704, 1708]),
                2414,
            ]
            if not held
            else [
                pick([1333, 1231]),
                pick([1199, 1183]),
                pick([1157, 1161]),
                pick([1725, 1731]),
                1019,
            ]
        )
        gear += [pick([2503, 3140]), 4091, 3105]
        ancient = bool(rng.randrange(2))
        if ancient:
            gear.append(4675)
            runes = [[560, 160], [555, 240], [565, 80]]
        else:
            gear.append(1383)
            runes = [[561, 80], [557, 100], [562, 40], [556, 160]]
        if rng.randrange(2):
            runes.append([pick([806, 809]) if held else pick([810, 811]), 90])
        pack = [[i, 1] for i in gear] + runes + [[385, rng.randint(1, 3)]]
        rng.shuffle(pack)
        return dict(worn={}, pack=pack, prayer=70, ancient=ancient)

    return ("unseen" if held else "random"), kit(), kit()


def matches(escape, training):
    if training:
        return [("v16.1", "v16.1")]
    pairs = list((a, b) for a in ARMS for b in RIVALS)
    if escape:
        pairs.extend((b, "v16.1") for b in RIVALS)
    return pairs


def expand(games, escape, training, model):
    out = []
    for game in games:
        seed, side = game["seed"], game["side"]
        label, one, two = outfits(seed, not training and "tune" not in model)
        tuning = "tune" in model
        pairs = (
            matches(escape, training)
            if not tuning
            else (
                [("v16.1", "v16"), ("v16", "v16.1")] if escape else [("v16.1", "v16")]
            )
        )
        for (arm, rival), temp in product(
            pairs, model.get("tune", [model.get("temperature", 1)])
        ):
            g = copy.deepcopy(game)
            m = g.get("mixed", g)
            if one:
                m["defender"], m["attacker"] = (one, two) if side == 0 else (two, one)
            m["meta"] = dict(
                arm=arm,
                rival=rival,
                collect=training,
                loadout=label,
                temperature=temp,
                stream=random.Random(2 * seed + side).getrandbits(32),
            )
            out.append(g)
    return out


def field(venue, cell, start, n, training, model):
    escape = cell.startswith("escape")

    def schedule(c, s, count):
        games, nets = parity.fixtures(venue, c, s, count)
        if escape:
            fighters, dm = parity.fixtures(venue, "deathmatch" + c[-2:], s, count)
            nets["hunter"] = dm["v13-base"]
            for g in games:
                g["mixed"].update(
                    hunter=True,
                    rivalBackbone=c + "-hunter",
                    rival=fighters[0]["mixed"]["policy"],
                )
        return expand(games, escape, training, model), nets

    with tempfile.TemporaryDirectory() as tmp:
        path, games = parity.bt.batch(Path(tmp), venue, [(cell, start, n)], schedule, 2)
        records = parity.prior.shared.prior.collect(
            path, games, "anchor" if venue == "arena" else "browser", {}
        )
        with gzip.open(path) as f:
            for g, r, data in zip(games, records, map(json.loads, f), strict=True):
                m = g["mixed"]
                sample = data["sample"]
                common = dict(
                    panel=venue,
                    cell=cell,
                    seed=g["seed"],
                    side=g["side"],
                    opening=sample["frames"][0][:4],
                    kit=parity.digest([m["defender"], m["attacker"]]),
                    ticks=data["ticks"],
                    timeout=int(r["result"] == "timeout"),
                    result=r["result"],
                    violations=r["violations"],
                    unconfirmed=r["unconfirmedContact"],
                    skull=r["skull"],
                    premature=r["premature"],
                )
                a = sample["full"]
                errors = a["targetErrors"] + sample["rivalFull"]["targetErrors"]
                yield dict(
                    **common,
                    **a["parity"],
                    errors=errors,
                    actions=a["actionDigest"],
                    win=r["win"],
                    dead=r["dead"],
                    away=r["disengaged"],
                    score=r["utility"] / 10
                )
                if escape and (training or m["meta"]["arm"] in RIVALS):
                    h = sample["rivalFull"]
                    meta = dict(
                        h["parity"],
                        arm=m["meta"]["rival"],
                        rival=m["meta"]["arm"],
                        stream=m["meta"]["stream"] ^ 0x6AB275F3,
                    )
                    ko = int(
                        r["dead"]
                        and not r["win"]
                        and r["result"] == "ko"
                        and not data["dead"][1 - g["side"]]
                    )
                    yield dict(
                        **dict(common, cell="pursuit" + cell[-2:]),
                        **meta,
                        errors=errors,
                        actions=h["actionDigest"],
                        win=ko,
                        dead=int(data["dead"][1 - g["side"]]),
                        away=r["disengaged"],
                        score=ko
                    )


def run(blocks, model, training):
    module = parity.learn.run.__globals__
    orig = module["ROOT"]
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        engine = stage(root, model)
        module["ROOT"] = root

        def simulate(b):
            v, c, s, n = b
            rows = list(
                parity.duels(
                    engine, (c, s, n), lambda g: expand(g, False, training, model)
                )
                if v == "duel"
                else field(v, c, s, n, training, model)
            )
            print(
                b,
                len(rows),
                sum(r["windows"] for r in rows),
                sum(r["changes"] for r in rows),
                flush=True,
            )
            return rows

        try:
            with ThreadPoolExecutor(2) as pool:
                return list(pool.map(simulate, blocks))
        finally:
            module["ROOT"] = orig


CALIBRATION = base.schedule(3682000000, 8, 22) + base.schedule(3682010000, 8, 30)
TEMPERATURES = (0.3, 0.55, 1.0)
