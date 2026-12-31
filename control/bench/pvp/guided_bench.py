"""Local game engine adapter shared by development and held-out evaluation."""

import json
import tempfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import freeze_parity_referee as parity

ROOT = parity.ROOT
STAFF = dict(parity.STAFF, pack=[[4151, 1], [561, 60], [557, 80], [385, 2]])
# Only the independent observer has access to server freeze and attack timers.
OBS = """
function measure(p, foe) {
    const base = parity(p, foe);
    const m = Object.assign(base.metrics, { damage:0, hits:0, attackCycles:0, windows:0, readyAdjacent:0, repeated:0, spent:0 });
    let eligible = false, lastReady = 0;
    return {metrics:m, action: base.action, frame(now,v) {
        base.frame(now);
        m.damage+=v.targetDamage??0;
        m.hits+=+(v.targetDamage>0);
        const ready=Number(p.getVar(58))-now;
        const adjacent=v.foe.distance===1;
        const open=adjacent && Number(foe.getVar(42))>now+3 && Number(p.getVar(42))<now && ready>1;
        if(open && !eligible) m.windows++;
        eligible=open;
        if(adjacent && ready<=0 && Number(foe.getVar(42))+5<now) m.readyAdjacent++;
        if(ready>lastReady && ready>0) m.attackCycles++;
        lastReady=ready;
        m.repeated=+(m.snare>1);
        m.spent=60-p.invTotal(93,561);
    }};
}
"""


def edit(path, pairs, extra=""):
    s = path.read_text()
    for a, b in pairs:
        if s.count(a) != 1:
            raise ValueError((path, a, s.count(a)))
        s = s.replace(a, b)
    path.write_text(s + extra)


def stage(root, policy):
    engine = parity.stage(root, parity.REPO, True)
    settings = json.dumps(policy)
    edit(
        root / parity.LOCK / "mixed-fixture.ts",
        [
            (
                "const config = {",
                "const config = { guided: defending ? " + settings + " : undefined,",
            ),
            (
                "backbone: base!, weights: test.weights!, routeTrace",
                "guided: "
                + settings
                + ", backbone: base!, weights: test.weights!, routeTrace",
            ),
            ("const probe=parity(p,other)", "const probe=measure(p,other)"),
            ("probe.frame(World.currentTick)", "probe.frame(World.currentTick,v)"),
        ],
        OBS,
    )
    edit(
        root / parity.DUEL,
        [
            ("const watch=parity(b,a)", "const watch=measure(b,a)"),
            ("watch.frame(World.currentTick)", "watch.frame(World.currentTick,vb)"),
            (
                "candidateCombat((mode, safety) => unifiedPolicy(mode, safety, game.weights))",
                "candidateCombat((mode, safety) => ({...unifiedPolicy(mode,safety,game.weights), guided:"
                + settings
                + "}))",
            ),
            (
                "const opening = [",
                "if (defender.pack.some(([id,n]) => id===561 && n===60)) for (const p of pair) p.setLevel(6,50);\n    const opening = [",
            ),
        ],
        OBS,
    )
    edit(
        root / parity.LOCK / "pvp.ts",
        [
            (
                "confirm(p,outfitted(i)!,i===match!.side && !mixed?.simultaneous);",
                "confirm(p,outfitted(i)!,i===match!.side && !mixed?.simultaneous); if(outfitted(i).pack.some(([id,n])=>id===561&&n===60)) p.setLevel(6,50);",
            )
        ],
    )
    return engine


def fixture_builder(original, blocks):
    labels = {
        (cell, first): p
        for p, cell, first, n in blocks
        if p in ("short", "immediate", "arena-staff")
    }

    def fixtures(panel, cell, first, n):
        if panel == "arena":
            panel = labels.get((cell, first), panel)
        arena = panel in ("short", "immediate", "arena-staff")
        games, nets = original(
            "arena" if arena else "wilderness" if panel == "wild-staff" else panel,
            cell,
            first,
            n,
        )
        for game in games:
            if panel in ("arena-staff", "wild-staff"):
                game["mixed"].update(defender=STAFF, attacker=STAFF)
            if panel in ("short", "immediate"):
                game["mixed"]["southProbe"] = panel
        return games, nets

    return fixtures


def simulate(policy, blocks, *, entangle=False):
    # One isolated process per controller. The old simulator selects its engine
    # by module root. Restore it even on a failed audit.
    module = parity.learn.run.__globals__
    previous = module["ROOT"], parity.STAFF, parity.fixtures
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        engine = stage(root, policy)
        module["ROOT"], parity.STAFF, parity.fixtures = (
            root,
            STAFF,
            fixture_builder(parity.fixtures, blocks),
        )

        def run(entry):
            panel, *block = entry
            rows = list(
                parity.duels(engine, block)
                if panel == "duel"
                else parity.field(
                    root,
                    (
                        "arena"
                        if panel in ("arena-staff", "short", "immediate")
                        else panel
                    ),
                    block,
                )
            )
            for row in rows:
                row["panel"] = panel
                if panel in ("short", "immediate"):
                    row["score"] = row["win"]
            if len(rows) != 2 * block[2]:
                raise ValueError("Missing seats")
            if not entangle and (block[0] == "staff" or panel.endswith("-staff")) and any(
                r["entangle"]
                or r["bind"]
                or not 0 <= r["spent"] <= 60
                or r["spent"] % 3
                for r in rows
            ):
                raise ValueError(
                    str(
                        [
                            r
                            for r in rows
                            if r["entangle"] or r["bind"] or r["spent"] % 3
                        ]
                    )[:800]
                )
            if not entangle and block[0] == "staff":
                print(
                    "Max requests, max paid",
                    max(r["snare"] for r in rows),
                    max(r["spent"] // 3 for r in rows),
                    flush=True,
                )
            print(
                policy,
                entry,
                len(rows),
                sum(r["win"] for r in rows),
                sum(r["snare"] for r in rows),
                sum(r["stacked"] > 0 for r in rows),
                flush=True,
            )
            return rows

        try:
            with ThreadPoolExecutor(2 if len(blocks) > 3 else 3) as pool:
                return sum(pool.map(run, blocks), [])
        finally:
            module["ROOT"], parity.STAFF, parity.fixtures = previous
