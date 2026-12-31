"""Local lockstep adapter. Both actors use the real deterministic executors."""

import copy
import json
import random
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import guided_bench as bench
from switch_referee import GUIDE, KIT, ROOT, parity

OUT = ROOT / "v16"
RELEASES = ("v15", "v15.1", "v15.2", "v15.3")
# Independent observer sees only actual dispatch and the next server frame.
# Retain the sample before dispatch for on-policy learning. Teacher labels
# require a matching request, worn weapon, slot transitions and a new cycle.
OBS = """
function observer(p,foe,meta) {
    const base=parity(p,foe);
    const metrics=Object.assign(base.metrics,{...meta,choices:[0,0,0,0,0],confirmed:[0,0,0,0,0],samples:[],damage:0,hits:0,cycles:0,cleave:0,sword:0,chain:0});
    let pending, gear=[], special=false, dispatched=false, cycle=0, energy=0;
    const worn=s=>p.invGetSlot(94,s)?.id;
    return {metrics,record(s){
        metrics.choices[s.action]++;
        pending=s;
        cycle=Number(p.getVar(58));
        energy=Number(p.getVar(300));
        if(meta.collect) metrics.samples.push(s);
    },action(a){
        base.action(a);
        if('equip' in a)gear.push(a.equip);
        if('remove' in a)gear.push(-a.remove);
        if(a.special) special=true;
        if(pending && (pending.component===undefined ? 'attack' in a : a.component===pending.component)) dispatched=true;
    },frame(now,v){
        base.frame(now);
        metrics.damage+=v.targetDamage??0;
        metrics.hits+=+(v.targetDamage>0);
        if(worn(3)===1305)metrics.sword=1;
        if(worn(4)===3140)metrics.chain=1;
        if(v.signals?.animation===1058)metrics.cleave++;
        const ready=Number(p.getVar(58));
        if(ready>cycle && ready>now)metrics.cycles++;
        if(pending && dispatched && ready>cycle && ready>now && worn(3)===pending.weapon &&
           (pending.action!==4 || (special && energy-Number(p.getVar(300))>=240)) &&
           gear.every(id=>Array.from({length:14},(_,i)=>worn(i)).includes(Math.abs(id))===(id>0))){
            metrics.confirmed[pending.action]++;
            pending.ok=true;
        }
        pending=undefined; gear=[]; special=dispatched=false; cycle=ready;
    }};
}
"""


def stage(root, weights):
    engine = parity.stage(root, parity.REPO, True)
    common = OBS + """
function options(version,meta,own,watch){
    const student=version==='v16'||version==='clone';
    const guided=version!=='v15';
    const switches=student || version==='v15.3';
    const record=own && (student || version==='v15.3') ? watch.record : undefined;
    const random=student && meta.collect ? (meta.stream ^ (own?0:0x6ab275f3))>>>0 : undefined;
    const checkpoint=WEIGHTS;
    const weights=student?(Array.isArray(checkpoint)?checkpoint:checkpoint[version]):undefined;
    return {loadout:switches || version==='v15.2',switches,guided:guided?GUIDE:undefined,
        v16:student || record ? {weights,record,random} : undefined};
}
""".replace("WEIGHTS", json.dumps(weights)).replace("GUIDE", json.dumps(GUIDE))
    visible = "quest:id=>id===440?Number(A.getVar(440)):undefined, levels:Array.from(A.baseLevels),"
    bench.edit(
        root / parity.LOCK / "mixed-fixture.ts",
        [
            ("const probe=parity(p,other);", ""),
            (
                "const config = {",
                "const probe=observer(p,other,test.meta); const extra=options(defending?test.meta.arm:test.meta.rival,test.meta,defending,probe); const config = {...extra,",
            ),
            (
                "backbone: base!, weights: test.weights!, routeTrace",
                "...extra, backbone: base!, weights: test.weights!, routeTrace",
            ),
            ("probe.frame(World.currentTick)", "probe.frame(World.currentTick,v)"),
            (
                "canWear: () => true,",
                "canWear: () => true," + visible.replace("A.", "p."),
            ),
            (
                "p.setVar(147, 6);",
                "if(kit.pack.some(([id])=>id===1305)) p.setVarBit(358,15); p.setVar(147, 6);",
            ),
        ],
        common,
    )
    bench.edit(
        root / parity.DUEL,
        [
            ("const watch=parity(b,a);", ""),
            (
                "const rival = fullCombat({",
                "const watch=observer(b,a,game.meta); const rival = fullCombat({...options(game.meta.rival,game.meta,false,watch),",
            ),
            ("watch.frame(World.currentTick)", "watch.frame(World.currentTick,vb)"),
            (
                "canWear: () => true, rules: {}",
                "canWear: () => true," + visible.replace("A.", "a.") + "rules: {}",
            ),
            (
                "candidateCombat((mode, safety) => unifiedPolicy(mode, safety, game.weights))",
                "candidateCombat((mode, safety) => ({...unifiedPolicy(mode, safety, game.weights),...options(game.meta.arm,game.meta,true,watch)}))",
            ),
        ],
        common,
    )
    return engine


def outfits(seed, unseen):
    # Disjoint equipment combinations for the transfer panel.
    rng = random.Random(seed)
    kit = copy.deepcopy(KIT)
    if unseen:
        kit["pack"] = [
            [i, n]
            for i, n in kit["pack"]
            if i not in (1163, 1201, 2414, 1704, 2556, 4675)
        ]
        kit["pack"] += [[1159, 1], [1185, 1], [1019, 1], [1708, 1], [811, 60]]
    else:
        if seed % 2:
            kit["pack"] += [[841, 1], [882, 80]]
        if seed % 8 in (0, 1):
            kit["pack"] += [[562, 60], [556, 160]]
    kit["pack"].append([385, rng.randint(1, 3)])
    rng.shuffle(kit["pack"])
    return kit, copy.deepcopy(kit)


def run(blocks, matchups, weights=None, collect=False):
    module = parity.learn.run.__globals__
    orig, fixtures = module["ROOT"], parity.fixtures

    def expand(games, venue):
        out = []
        for game in games:
            seed = game["seed"]
            for arm, rival in matchups:
                g = copy.deepcopy(game)
                m = g if venue == "duel" else g["mixed"]
                if seed % 4 in (0, 1):
                    m["defender"], m["attacker"] = outfits(seed, not collect)
                    kit = "mixed" if collect else "unseen"
                elif seed % 4 == 2:
                    m["defender"], m["attacker"] = copy.deepcopy(KIT), copy.deepcopy(
                        KIT
                    )
                    kit = "reconstruction"
                else:
                    kit = "native"
                m["meta"] = dict(
                    arm=arm,
                    rival=rival,
                    collect=collect,
                    loadout=kit,
                    stream=random.Random(seed * 2 + g["side"]).getrandbits(32),
                )
                out.append(g)
        return out

    def custom(venue, cell, seed, n):
        games, nets = fixtures(venue, cell, seed, n)
        return expand(games, venue), nets

    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        engine = stage(root, weights)
        module["ROOT"], parity.fixtures = root, custom

        def block(spec):
            venue, cell, start, n = spec
            entry = cell, start, n
            rows = list(
                parity.duels(engine, entry, lambda g: expand(g, "duel"))
                if venue == "duel"
                else parity.field(root, venue, entry)
            )
            if len(rows) != 2 * n * len(matchups):
                raise ValueError("Incomplete batch")
            print(
                venue,
                entry,
                len(rows),
                sum(sum(r["confirmed"]) for r in rows),
                flush=True,
            )
            return rows

        try:
            with ThreadPoolExecutor(2) as pool:
                return sum(pool.map(block, blocks), [])
        finally:
            module["ROOT"], parity.fixtures = orig, fixtures


def schedule(start, n, level):
    return [
        (venue, mode + str(level), start + 1000 * i, n)
        for i, (venue, mode) in enumerate(
            [
                ("arena", "deathmatch"),
                ("wilderness", "deathmatch"),
                ("arena", "escape"),
                ("wilderness", "escape"),
            ]
        )
    ] + [("duel", "duel", start + 4000, n)]


def training_blocks(i):
    return schedule(
        3605000000 + i * 10000, 32 if i == 0 else 16, 22 if i % 2 == 0 else 30
    )


def demonstrations():
    OUT.mkdir(exist_ok=True)
    rows = run(training_blocks(0), [("v15.3", "v15.3")], collect=True)
    parity.save(OUT / "teacher.json.gz", rows)
