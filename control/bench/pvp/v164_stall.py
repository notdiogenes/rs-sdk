"""Replay both seats of a stalled training opening. Never feed diagnostics to either actor."""

from unittest.mock import patch
import json, sys
from v164_recheck import stage, BASE, OUT, b, read, learn

SEED = 3781013008


def observe(root, model):
    engine = stage(root, model)
    b.bench.edit(
        root / b.parity.LOCK / "mixed-fixture.ts",
        [("samples:[],routes:0", "samples:[],trace:[],routes:0")],
    )
    for source in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        b.bench.edit(
            source / "window.ts",
            [
                ("let lastX:", "let frames=0; let lastX:"),
                (
                    "lastZ = Z;",
                    """lastZ = Z;
            if (++frames % 100 === 0) policy.stats.trace.push({
                frame:frames, hunter:[v.x,v.z],runner:[X,Z],sight:config.map.sight(0,v.x,v.z,X,Z),
                requested:draft.primary,routes:policy.stats.routes
            });""",
                ),
            ],
        )
    return engine


def diagnostic(sim):
    dest = OUT / "stall.json"
    if sim:
        with patch.object(learn.train, "stage", observe):
            rows = learn.train.collect(
                [("wilderness", "escape22", SEED, 1)], [BASE, dict(BASE, wait=2)]
            )
        dest.write_text(json.dumps(rows, indent=2) + "\n")
    rows = b.parity.read(dest)
    control = read(OUT / "round-1.json.gz")
    for side in (0, 1):
        (old,) = [
            r
            for r in control
            if r["seed"] == SEED and r["side"] == side and not r["trial"]
        ]
        first, second = sorted(
            (r for r in rows if r["side"] == side), key=lambda x: x["trial"]
        )
        if any(first[k] != v for k, v in old.items()):
            raise ValueError("Incumbent drift")
        if not first["timeout"] or second["timeout"] or not second["routes"]:
            raise ValueError("Unresolved stall")
        tail = first["trace"][-20:]
        if len(tail) != 20 or any(
            r["sight"]
            or "attack" not in (r["requested"] or {})
            or r["hunter"] != tail[0]["hunter"]
            or r["runner"] != tail[0]["runner"]
            for r in tail
        ):
            raise ValueError("Expected repeated blocked attacks")
        print(
            side,
            [
                (r["result"], r["ticks"], r["win"], r["routes"], r["damage"])
                for r in (first, second)
            ],
        )


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"]):
        raise SystemExit("run or no arguments")
    diagnostic(bool(sys.argv[1:]))
