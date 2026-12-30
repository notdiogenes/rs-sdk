"""Post-freeze diagnostics. None of these starts or labels feed back into selection."""

import argparse
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

from v15_train import OUT, build, q, score

START = 4_291_600_000


def trajectory(r):
    frames = r["sample"]["frames"]
    gaps = [max(abs(f[0] - f[2]), abs(f[1] - f[3])) for f in frames]
    first = next((i for i, d in enumerate(gaps) if d >= 12), len(gaps))
    caught = any(d < 12 for d in gaps[first:])
    return dict(
        reached=int(first < len(gaps)),
        closed=int(caught),
        deathAfterGap=int(r["dead"][r["side"]] and first < len(gaps)),
        deathAfterClosure=int(r["dead"][r["side"]] and caught),
        attemptedAfterGap=int(
            any(a["tick"] > first and a["side"] != r["side"] for a in r["rolls"])
        ),
    )


def run(folder):
    arms = {"v14": None, "v15": q.read(OUT / "model.json")["weights"]}

    def schedule(c, s, n):
        games = []
        for adapter in ("fleet", "native"):
            chunk, nets = build(c, s, n, arms, "arena", ("v13",))
            for g in chunk:
                m = g["mixed"]
                # Original level 30 diagnostic, holding gear, enemy, area spells
                # and initiation fixed. Keep each adapter's own contact checks.
                m.update(simultaneous=False, allowArea=False)
                if adapter == "fleet":
                    m["fleet"] = q.SUPPORT["escape"]
                games.append(g)
        return games, nets

    path, games = q.bt.batch(folder, "parity", [("escape30", START, 32)], schedule, 2)
    collect(path, games)


def collect(path, games):
    paths = {}
    rows = []
    with gzip.open(path) as src:
        for g, r in zip(games, map(json.loads, src), strict=True):
            assert (r["arm"], r["seed"], r["side"], r["rival"]) == (
                g["candidate"],
                g["seed"],
                g["side"],
                "v13",
            )
            a = r["sample"]["full"]
            _, alive, away, _ = score(r, True, 50)
            key = (r["arm"], r["seed"], r["side"])
            frames = [v[:4] for v in r["sample"]["frames"]]
            if "fleet" in g["mixed"]:
                paths[key] = frames
            fleet = paths[key]
            firstLost = next(
                (
                    i
                    for i, (x, z, X, Z) in enumerate(fleet)
                    if max(abs(x - X), abs(z - Z)) > 15
                ),
                None,
            )
            split = next(
                (i for i, (x, y) in enumerate(zip(frames, fleet)) if x != y), None
            )
            rows.append(
                dict(
                    arm=r["arm"],
                    seed=r["seed"],
                    side=r["side"],
                    adapter="fleet" if "fleet" in g["mixed"] else "native",
                    survived=alive,
                    disengaged=away,
                    death=int(r["dead"][r["side"]]),
                    timeout=int(r["outcome"] == "timeout"),
                    orders=a["orders"],
                    contact=a["contact"],
                    first=a["first"],
                    walk=a["walk"],
                    lost=a.get("lost", 0),
                    firstBeyond15=firstLost,
                    firstDifferentPosition=split,
                    **trajectory(r),
                )
            )
    result = aggregate(rows)
    for arm in sorted({r["arm"] for r in rows}):
        pairs = [
            (a, b)
            for a, b in zip(rows[: len(rows) // 2], rows[len(rows) // 2 :], strict=True)
            if a["arm"] == arm and a["survived"] != b["survived"]
        ]
        result[arm + "/discordant"] = dict(
            starts=len(pairs),
            fleetLost=sum(a["lost"] for a, b in pairs),
            sameContact=sum(a["contact"] == b["contact"] for a, b in pairs),
            nativeMoreWalks=sum(a["walk"] < b["walk"] for a, b in pairs),
            divergedAfter15=sum(
                b["firstBeyond15"] is not None
                and b["firstDifferentPosition"] is not None
                and b["firstBeyond15"] < b["firstDifferentPosition"]
                for a, b in pairs
            ),
        )
    (OUT / "parity.json").write_text(
        json.dumps(dict(first=START, summary=result, rows=rows), indent=2) + "\n"
    )
    print(result)


def aggregate(rows):
    groups = defaultdict(Counter)
    paired = defaultdict(dict)
    for r in rows:
        key = (r["arm"], r["seed"], r["side"])
        if r["adapter"] in paired[key]:
            raise ValueError("Duplicate adapter")
        paired[key][r["adapter"]] = r["survived"]
        counts = {
            k: r[k]
            for k in (
                "survived",
                "disengaged",
                "death",
                "timeout",
                "reached",
                "closed",
                "deathAfterGap",
                "deathAfterClosure",
                "attemptedAfterGap",
            )
        }
        for side in ("all", str(r["side"])):
            groups["/".join([r["arm"], r["adapter"], side])].update(starts=1, **counts)
    for (arm, _, _), s in paired.items():
        groups[arm + "/survival"][
            ("both" if s["native"] else "fleet only")
            if s["fleet"]
            else ("native only" if s["native"] else "neither")
        ] += 1
    return dict(groups)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    run(p.parse_args().folder)
