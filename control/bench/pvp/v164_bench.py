"""Local deterministic population rollouts on the same game openings."""

from itertools import product
from unittest.mock import patch
import json
import v163_bench as prev
from v163_bench import ROOT, parity, bench, prior, base

OUT = ROOT / "v164"
PARENT = parity.read(prev.OUT / "model.json")
HUNTER = PARENT["roles"]["pursuit"]
CANDIDATE = "v16.4"
RIVALS = ("v15.3", "v16.3")
ARMS = ("v15.3", "v16", "v16.1", "v16.2", "v16.3", CANDIDATE)
ROUNDS = 8
WIDTH = 8


def stage(root, model):
    engine = prev.stage(root, PARENT)
    # World.processLogouts can defer accepted requests until a queued action
    # drains. Advance the isolated referee only. No fresh packet or decision.
    bench.edit(
        root / parity.LOCK / "pvp.ts",
        [
            (
                "if (defender.slot === -1) {",
                """let pendingTicks=0;
        while (defender.slot!==-1 && defender.loggingOut && defender.askedToLeave &&
               World.getTotalPlayers()===2 && defender.preventLogoutUntil<=World.currentTick-1) {
            if (++pendingTicks>ESCAPE_CLEAR_TICKS) throw Error("Pending logout did not resolve");
            World.cycle();
        }
        if (pendingTicks) {
            console.log("Deferred logout", seed, pendingTicks, defender.slot);
            Object.assign(sample!.full.parity,{pendingTicks});
            Object.assign(sample!.rivalFull.parity,{pendingTicks});
        }
        if (defender.slot === -1) {""",
            )
        ],
    )
    # Extend the private copy only. Keep the inherited order verbatim if its
    # learned score beats all legal attack scores in the same observation.
    for source in (root / parity.LOCK, root / parity.LOCK.parent / "prior"):
        bench.edit(
            source / "v16.ts",
            [
                (
                    "if (seed === undefined) return scores.indexOf(max);",
                    """if (seed === undefined) {
            if (strategy.keep && x.reduce((s,c,i)=>s+c*strategy.keep[i],0)>=max) {
                strategy.retained?.();
                return -1;
            }
            return scores.indexOf(max);
        }""",
                ),
                (
                    "const weapon = ids[action]!;",
                    "if(action<0)return orders; const weapon = ids[action]!;",
                ),
            ],
        )
    for path in (root / parity.LOCK / "mixed-fixture.ts", root / parity.DUEL):
        bench.edit(
            path,
            [
                (
                    "const candidate=version==='v16.3';",
                    "const pool=" + json.dumps(model["pool"]) + """;
            const active=version==='v16.4';
            const candidate=version==='v16.3'||active;
            const search=active && !(own && meta.escape)?pool[meta.trial]:undefined;""",
                ),
                ("const branch=candidate?", "const branch=search?search:candidate?"),
                (
                    "motion:version==='v16.1'?",
                    "motion:version==='v16.1' && search?.motion!==null?",
                ),
                (
                    "{weights:branch?.attack??weights,record,random}",
                    """{weights:branch?.attack??weights,record,random,
            keep:search?.keep,retained:()=>watch.metrics.retained++}""",
                ),
                ("samples:[],windows:0", "samples:[],retained:0,windows:0"),
            ],
        )
    return engine


def matches(escape, training):
    if training:
        return [(RIVALS[0], CANDIDATE)]
    pairs = list(product(ARMS, RIVALS))
    if escape:
        pairs.extend((a, b) for a in RIVALS for b in ARMS if b not in RIVALS)
    return pairs


def expand(games, escape, training, model):
    out = []
    for trial in range(len(model["pool"])):
        for game in prev.prev._original_expand(games, escape, training, model):
            meta = game.get("mixed", game)["meta"]
            meta.update(escape=escape, collect=False, trial=trial)
            if training:
                meta["arm"] = RIVALS[(game["seed"] // 4 + game["side"]) % 2]
            out.append(game)
    return out


def run(blocks, pool, training=False):
    with patch.multiple(
        prior, stage=stage, expand=expand, matches=matches, RIVALS=RIVALS
    ):
        return prior.run(blocks, dict(pool=pool, temperature=1.0), training)


def schedule(i):
    return prev.prev.pursuit(3741000000 + i * 10000, 8, 22 if i % 2 else 30)


DEV = prev.prev.pursuit(3742000000, 16, 22) + prev.prev.pursuit(3742010000, 16, 30)
