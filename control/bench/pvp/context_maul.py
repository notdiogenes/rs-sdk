"""Replay every validation Duel with a maul decision, without changing controller actions."""

from context_train import OUT, VALID, b, path, prior, read, outfits, select, stage
from unittest.mock import patch
import json, sys


def key(x):
    return x["seed"], x["side"], x["rival"]


def instrument(root, model):
    engine = stage(root, model)
    b.bench.edit(
        root / b.parity.DUEL,
        [
            (
                "if(!own)return;\n            const m=watch.metrics;",
                """if(!own)return;
            const m=watch.metrics;
            (m.contextTrace??=[]).push([m.traceTick,j,held,x[6],x[7],button]);""",
            ),
            (
                "watch.frame(World.currentTick,vb);",
                """watch.metrics.traceTick=t;
        if(vb.weapon===4153)(watch.metrics.maulTicks??=[]).push(t);
        watch.frame(World.currentTick,vb);""",
            ),
            (
                "watch.action(action);",
                "if(action.equip===4153)(watch.metrics.maulRequests??=[]).push(t); watch.action(action);",
            ),
        ],
    )
    return engine


def run(simulate):
    wanted = {
        key(r): r
        for z in VALID[4:]
        for r in read(path(z))
        if r["trial"] == 1 and r.get("weaponLog", {}).get("choice7")
    }
    dest = OUT / "maul.json.gz"
    if simulate:
        model = select()
        expand = b.expand

        def subset(*args):
            return [
                g
                for g in expand(*args)
                if key(dict(g, rival=g["meta"]["rival"])) in wanted
            ]

        with patch.object(b, "stage", instrument), patch.object(
            b, "expand", subset
        ), patch.object(
            b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
        ), patch.object(
            b.prior, "outfits", outfits
        ):
            rows = b.run([("duel", "duel", VALID[4][2], 24)], [model], False)[0]
        b.parity.save(dest, rows)

    cases = []
    for r in read(dest):
        orig = wanted.pop(key(r))
        if any(
            r[k] != orig[k]
            for k in ("actions", "kit", "opening", "win", "ticks", "weaponLog")
        ):
            raise ValueError("Replay mismatch")
        ticks = r.get("maulTicks", [])
        choices = [x for x in r["contextTrace"] if x[1] == 7]
        held = [x for x in r["contextTrace"] if x[2] == 4153]
        cases.append(
            dict(
                key=list(key(r)),
                adjacentChoices=[x[1] for x in held if x[3] and x[4]],
                choices=len(choices),
                requests=len(r.get("maulRequests", [])),
                wornTicks=len(ticks),
                decisionsWhileWorn=len(held),
                reselected=sum(x[1] == 7 for x in held),
                adjacentAttackWhileWorn=sum(x[3] * x[4] for x in held),
                buttons=sum(x[-1] for x in choices),
            )
        )
    if wanted:
        raise ValueError("Missing replays")
    return cases


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"]):
        raise SystemExit("run or verify")
    result = run(bool(args))
    dest = OUT / "maul.json"
    if args:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif result != json.loads(dest.read_text()):
        raise ValueError("Trace mismatch")
    print(result)
