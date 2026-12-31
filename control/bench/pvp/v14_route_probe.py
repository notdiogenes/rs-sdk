"""Matched Escape route ablations. Keep both objectives and gear unchanged."""

import gzip
import json
import tempfile
from collections import defaultdict
from pathlib import Path

import v15_roles_referee as ref

OUT = ref.ROOT / "v14-route-probe"
FIRST = 4_172_000_000


def variants(weights):
    if len(weights) != 230:
        raise ValueError("Expected unified v14")
    yield "released", weights
    for head, name in enumerate(("noDirect", "noDetour")):
        w = weights.copy()
        # Remove both the base route score and its context residual.
        for start, width in [(59, 18), (167, 8)]:
            i = start + head * width
            w[i : i + width] = [0] * width
        yield name, w
    yield "noCorridor", weights[:-1] + [0]


def schedule(models, panel, cell, first, n, *, contact=False):
    if panel in ("south", "delayed"):
        games, nets = ref.schedule(models, "south", ("v14", "liveEscape"), cell, first, n)
        games = [g for g in games if g["candidate"] == "liveEscape"]
        if panel == "delayed":
            for g in games:
                g["mixed"]["southProbe"] = "short"
    else:
        games, nets = ref.prior.schedule(
            models, panel, "v14", cell, first, n, arms=("v14",)
        )
    result = []
    for g in games:
        if g["mixed"].get("pursuing"):
            raise ValueError("Unexpected objective override")
        arms = (
            variants(models["v14"])
            if not contact
            else [(k, models["v14"]) for k in ("released", "contact")]
        )
        for name, w in arms:
            nets[name] = nets[g["candidate"]]
            result.append(
                dict(
                    g,
                    candidate=name,
                    mixed=dict(g["mixed"], weights=w, contactRoutes=name == "contact"),
                    agents=[name if a == g["candidate"] else a for a in g["agents"]],
                )
            )
    return result, nets


def run(contact=False):
    models, _ = ref.prior.references()
    rows = []
    panels = ("south", "arena", "browser") + (("delayed",) if contact else ())
    for i, panel in enumerate(panels):
        with tempfile.TemporaryDirectory() as tmp:
            path, games = ref.bt.batch(
                Path(tmp),
                panel,
                ref.bt.blocks(FIRST + 20000 * contact + i * 32, 16, ref.CELLS[:2]),
                lambda *args: schedule(models, panel, *args, contact=contact),
                1,
            )
            with gzip.open(path) as f:
                for g, raw in zip(games, map(json.loads, f), strict=True):
                    row = ref.score(g, raw)
                    rows.append(
                        dict(
                            row,
                            panel=panel,
                            survived=int(
                                not raw["dead"][g["side"]]
                                and raw["outcome"] != "timeout"
                            ),
                        )
                    )
    OUT.mkdir(exist_ok=True)
    (OUT / ("contact.json.gz" if contact else "starts.json.gz")).write_bytes(
        gzip.compress(json.dumps(rows).encode(), mtime=0)
    )
    return rows


def summarize(rows, contact=False):
    groups = defaultdict(list)
    for r in rows:
        groups[(r["panel"], r["arm"], r["cell"])].append(r)
    if len(groups) != (16 if contact else 24) or any(
        len(g) != 32 or len({(r["seed"], r["side"]) for r in g}) != 32
        for g in groups.values()
    ):
        raise ValueError("Incomplete route comparison")
    for key, g in sorted(groups.items()):
        print(
            *key,
            {
                k: sum(r[k] for r in g)
                for k in ("west", "win", "away", "survived", "timeout")
            },
        )


if __name__ == "__main__":
    summarize(run())
    summarize(run(True), True)
