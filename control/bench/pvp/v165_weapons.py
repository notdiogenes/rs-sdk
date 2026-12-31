"""Trace the original orders at the qualified Duel selector boundary."""

import json, sys
from unittest.mock import patch
from v165_browser import b, read, stage, prior, archive, OUT, BLOCKS


def traced(root, model, retry=False):
    engine = stage(root, model)
    b.bench.edit(
        root / b.parity.LOCK / "options.ts",
        [
            (
                "if(!policy)return o;",
                """
        (m.gearTrace??=[]);
        const request=o.extras.find(a=>a && 'equip' in a && [1305,4151].includes(a.equip));
        {
            const kit=supplies(v,v);
            m.gearTrace.push({t,held:v.weapon,order:request?.equip,cleave:!!o.extras.some(a=>a?.cleave),energy:v.energy,
                attack:v.levels?.[0],whip:v.canWear(4151),sword:v.canWear(1305),weapons:kit.melee,
                pack:v.pack.filter(s=>[4151,1305].includes(s[1])),primary:o.primary,expert:m.expert});
            globalThis.weaponFrame=m.gearTrace.at(-1);
        }
        if(!policy)return o;""",
            )
        ],
    )
    b.bench.edit(
        root / b.parity.DUEL,
        [
            (
                "gear.push(a.equip);metrics.requests++;",
                "gear.push(a.equip);metrics.requests++; if(metrics.gearTrace?.length)(metrics.gearTrace.at(-1).emitted??=[]).push(a.equip);",
            )
        ],
    )
    b.bench.edit(
        root / b.parity.DUEL,
        [
            (
                "p.inbox.push(() => new OpHeldHandler().handle(new OpHeld('equip' in a ? 2 : 1, id, slot, 3214), p));",
                """const trace = globalThis.weaponOwner===p ? globalThis.weaponFrame : undefined;
        p.inbox.push(() => {
            const prior = p.invGetSlot(94,3)?.id, delayed = !!p.delayed, present = p.invGetSlot(93,slot)?.id;
            const accepted = new OpHeldHandler().handle(new OpHeld('equip' in a ? 2 : 1, id, slot, 3214), p);
            if (id===4151 && trace && trace.emitted?.includes(4151) && trace.held===(prior??-1))
                trace.packet={prior,delayed,present,accepted,after:p.invGetSlot(94,3)?.id};
            return accepted;
        });""",
            )
        ],
    )
    b.bench.edit(
        root / b.parity.DUEL,
        [
            (
                "dispatch(b, a, action);",
                "globalThis.weaponOwner=b;dispatch(b, a, action);globalThis.weaponOwner=undefined;",
            )
        ],
    )
    if retry:
        b.bench.edit(
            root / b.parity.LOCK / "loadout.ts",
            [("failed.add(id);", "if(id!==4151)failed.add(id);")],
        )
    return engine


def simulate(blocks, retry=False):
    model = b.parity.read(OUT / "model.json")
    with patch.object(
        b, "stage", lambda root, model: traced(root, model, retry)
    ), patch.object(
        b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
    ), patch.object(
        b.prior, "outfits", prior.outfits
    ):
        return b.run(blocks, [model["hunter"]], False)


def key(r):
    return (r["seed"], r["side"], r["rival"])


def inspect(retry=False):
    wanted = {}
    for z in BLOCKS:
        for x in read(archive.FOLDER / f"duel-duel-{z[2]}.json.gz"):
            if x["trial"] and x["loadout"] == "competing" and x["sword"]:
                wanted[key(x)] = x
    expand = b.expand

    def subset(*args):
        return [
            g for g in expand(*args) if key(dict(g, rival=g["meta"]["rival"])) in wanted
        ]

    with patch.object(b, "expand", subset):
        rows = sum(
            simulate(
                [("duel", "duel", BLOCKS[0][2], sum(z[3] for z in BLOCKS))], retry
            ),
            [],
        )
    for r in rows:
        if wanted.pop(key(r))["actions"] != r["actions"] and not retry:
            raise ValueError("Changed actions")
    if wanted:
        raise ValueError("Missing replays")
    return rows


def report(groups):
    baseline, retry = groups
    cases = []
    for r, y in zip(baseline, retry, strict=True):
        if key(r) != key(y) or r["opening"] != y["opening"] or r["kit"] != y["kit"]:
            raise ValueError("Unpaired opening")
        frames = r["gearTrace"]
        i = next(i for i, x in enumerate(frames) if 1305 in x.get("emitted", []))
        j = max(j for j, x in enumerate(frames[:i]) if 4151 in x.get("emitted", []))
        start, end = frames[j], frames[i]
        failed = next(x for x in frames[j:] if not x["whip"])
        cases.append(
            dict(
                seed=r["seed"],
                side=r["side"],
                rival=r["rival"],
                expert=start["expert"],
                whipTick=start["t"],
                rejected=start["packet"],
                excludedTick=failed["t"],
                swordTick=end["t"],
                attack=end["attack"],
                stillPacked=any(s[1] == 4151 for s in end["pack"]),
                swordInDraft=end.get("order") == 1305,
            )
        )

    def totals(rows):
        return {
            k: sum(r[k] for r in rows)
            for k in [
                "win",
                "timeout",
                "sword",
                "whip",
                "cleave",
                "requests",
                "violations",
                "errors",
            ]
        }

    return dict(
        starts=len(cases), qualified=totals(baseline), retry=totals(retry), cases=cases
    )


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no arguments for replay")
    paths = [OUT / f"trace-{i}.json.gz" for i in range(2)]
    if args == ["run"]:
        for i, p in enumerate(paths):
            b.parity.save(p, inspect(bool(i)))
    result = report(list(map(read, paths)))
    dest = OUT / "weapons.json"
    if args:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Weapon report mismatch")
    print(result["qualified"], result["retry"])
