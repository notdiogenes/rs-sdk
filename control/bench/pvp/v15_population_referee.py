"""Independent frozen evaluation. No trainer imports or model selection."""

import argparse
import gzip
import json
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import v15_agency_referee as previous
from browser_qualifier import ROOT, bt, read, starts

SOURCE = ROOT / "v15-population"
OUT = ROOT / "v15-population-referee"
FIRST = 4_294_810_000
PANELS = (
    "arena",
    "browser",
    "legacyArena",
    "legacyBrowser",
    "south",
    "contact",
    "depthArena",
    "depthBrowser",
)
DEPTHS = (6, 24, 96, None)
N = 16
ARMS = ("step0", "step8")


def design(panel):
    cells = (
        previous.old.CELLS if panel in ("arena", "browser") else previous.old.CELLS[:2]
    )
    return bt.blocks(FIRST + PANELS.index(panel) * N, N, cells)


def check_seeds(training):
    seen = previous.historical_seeds()
    for root in (previous.OUT, previous.SOURCE):
        seen.update(
            r["seed"]
            for r in json.loads(gzip.decompress((root / "starts.json.gz").read_bytes()))
        )
    held = starts({p: design(p) for p in PANELS})
    if (
        len(set(held)) != 20 * N
        or set(held) & training
        or (set(held) | training) & seen
    ):
        raise ValueError("Overlapping seeds")
    return set(held)


def audit():
    baseline, _ = previous.audit()
    report = read(SOURCE / "training.json")
    bank = read(SOURCE / "model.json")
    raw = (SOURCE / "starts.json.gz").read_bytes()
    rows = json.loads(gzip.decompress(raw))
    seeds = {r["seed"] for r in rows}
    if (
        len(seeds) != 320
        or len(rows) != 4096
        or report["starts"] != len(rows)
        or previous.sha(raw) != report["sha256"]
        or previous.sha((SOURCE / "model.json").read_bytes()) != report["model"]
        or previous.sha((previous.SOURCE / "model.json").read_bytes())
        != report["source"]
        or bank["step0"] != baseline["step8"]
        or set(bank) != {f"step{i}" for i in range(9)}
        or any(
            len(w) != 1811 or w[-1] != 0.45 or w[:290] != bank["step0"][:290]
            for w in bank.values()
        )
    ):
        raise ValueError("Invalid training provenance")
    check_seeds(seeds)
    anchors = {"v13", "v14", "reversal", "open0", "open4", "open8"}
    for step in range(1, 9):
        block = [r for r in rows if r["step"] == step]
        counts = Counter(r["rival"] for r in block)
        if (
            len(counts) != 8
            or not anchors <= set(counts)
            or set(counts.values()) != {64}
            or counts != report["stages"][step - 1]["opponents"]
            or any(k.startswith("step") and int(k[4:]) >= step for k in counts)
        ):
            raise ValueError("Bad archive")
    return {"v14": baseline["v14"], **bank}, report["model"]


def schedule(models, panel, cell, first, n):
    if not panel.startswith("depth"):
        return previous.schedule(models, panel, cell, first, n)
    venue = "arena" if panel == "depthArena" else "browser"
    chunk, nets = previous.old.prior.schedule(
        models, venue, "v14", cell, first, n, arms=ARMS
    )
    games = []
    for g in chunk:
        g["encounter"]["recordResources"] = True
        for d in DEPTHS:
            m = dict(g["mixed"], development=True)
            if d is not None:
                m["curriculumDepth"] = d
            games.append(dict(g, mixed=m))
    return games, nets


def score(g, r, panel):
    if not panel.startswith("depth"):
        return previous.score(g, r, panel)
    m = g["mixed"]
    if (
        not m["hunter"]
        or m["opponent"] != "v14"
        or m.get("pursuing")
        or not m["development"]
    ):
        raise ValueError("Invalid diagnostic")
    row = previous.old.score(g, r, timeout_ticks=320)
    frames = r["sample"]["frames"]
    depth = frames[0][1] - 3520
    if depth != m.get("curriculumDepth", 233 if row["cell"].endswith("30") else 169):
        raise ValueError("Depth mismatch")
    dead = r["dead"][r["side"]]
    row.update(
        panel=panel,
        depth=depth,
        dead=int(dead),
        path=[
            [
                i,
                frames[i][0],
                frames[i][1] - 3520,
                frames[i][2],
                frames[i][3] - 3520,
                frames[i][16],
                frames[i][18],
                frames[i][17],
                frames[i][20],
            ]
            for i in sorted(set(range(0, len(frames), 12)) | {len(frames) - 1})
        ],
    )
    return row


def collect(folder, models, panel, reuse):
    layout = design(panel)
    if not reuse:
        bt.batch(
            folder / panel,
            panel,
            layout,
            lambda *args: schedule(models, panel, *args),
            2,
        )
    p = folder / panel / str(layout[0][1])
    games, nets = [], {}
    for cell, first, n in layout:
        part, network = schedule(models, panel, cell, first, n)
        for g in part:
            g["agents"] = [cell + "-" + a if a else a for a in g["agents"]]
        games.extend(part)
        nets.update({cell + "-" + k: v for k, v in network.items()})
    with gzip.open(p.with_suffix(".json.gz")) as stream:
        if json.loads(json.dumps({"games": games, "networks": nets})) != json.load(
            stream
        ):
            raise ValueError("Fixture changed")
    with gzip.open(p.with_suffix(".gz")) as stream:
        return [
            score(g, r, panel)
            for g, r in zip(games, map(json.loads, stream), strict=True)
        ]


def run(folder, reuse):
    models, digest = audit()

    def evaluate(panel):
        part = collect(folder, models, panel, reuse)
        print(panel, len(part), flush=True)
        return part

    with ThreadPoolExecutor(max_workers=2) as pool:
        rows = [r for part in pool.map(evaluate, PANELS) for r in part]
    main = [r for r in rows if not r["panel"].startswith("depth")]
    probes = [r for r in rows if r["panel"].startswith("depth")]
    if (
        len(main) != 1984
        or len(probes) != 1024
        or len({r["seed"] for r in rows}) != 320
    ):
        raise ValueError("Missing episodes")
    blob = gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    report = {
        "starts": len(main),
        "diagnostics": len(probes),
        "seeds": 320,
        "model": digest,
        "sha256": previous.sha(blob),
        "panels": previous.summary(main),
        "depths": compare(probes),
    }
    OUT.mkdir(exist_ok=True)
    (OUT / "starts.json.gz").write_bytes(blob)
    (OUT / "qualification.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )


def snapshots(group):
    result = {}
    for tick in (12, 24, 48, 96):
        points = [
            (r["path"][0], r["path"][tick // 12])
            for r in group
            if r["path"][-1][0] >= tick
        ]
        if not points:
            continue

        def mean(values, points=points):
            return round(sum(values) / len(points), 3)

        result[str(tick)] = {
            "observed": len(points),
            "towardEdge": mean(s[2] - t[2] for s, t in points),
            "hp": mean(t[5] for s, t in points),
            "gap": mean(max(abs(t[1] - t[3]), abs(t[2] - t[4])) for s, t in points),
            "food": mean(t[7] for s, t in points),
        }
    return result


def compare(rows):
    groups = defaultdict(list)
    for r in rows:
        groups[r["panel"] + "/" + str(r["depth"])].append(r)
    result = {}
    for key, group in groups.items():
        panel = {}
        for arm in ARMS:
            block = [r for r in group if r["arm"] == arm]
            n = 32 if block[0]["depth"] > 96 else 64
            if len(block) != n or len({(r["seed"], r["side"]) for r in block}) != n:
                raise ValueError("Unmatched depth")
            panel[arm] = {
                k: sum(r[k] for r in block)
                for k in (
                    "win",
                    "dead",
                    "away",
                    "ownExit",
                    "logout",
                    "timeout",
                    "noDecisions",
                    "cast",
                )
            }
            panel[arm].update(starts=n, trajectory=snapshots(block))
        panel["paired"] = previous.old.prior.ref.paired(
            group, measured="step8", references=("step0",)
        )
        result[key] = panel
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--reuse", action="store_true")
    args = parser.parse_args()
    run(args.folder.resolve(), args.reuse)
