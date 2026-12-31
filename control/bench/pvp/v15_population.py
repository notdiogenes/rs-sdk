"""Open Combat continuation. Balanced paired rollouts against a cumulative archive."""

import argparse
import gzip
import hashlib
import json
from collections import Counter
from pathlib import Path

import v15_agency as base

v = base.v
SOURCE = base.OUT / "model.json"
OUT = v.q.ROOT / "v15-population"
FIRST = 4_201_000_000
STEPS = 8
DEPTHS = (6, 24, 96, None)
FIXED = ("v14", "v13", "reversal", "open0", "open4", "open8")


def roster(step):
    # Keep all six anchors. Play the newest entrant plus an older one.
    return FIXED + (
        f"step{step - 1}" if step > 1 else "open2",
        f"step{1 + (step - 3) // 2}" if step > 2 else "open6",
    )


def layout(step):
    return [
        (c, FIRST + step * 10000 + i * 1000, 4 if c.startswith("escape") else 16)
        for i, c in enumerate(v.CELLS)
    ]


def design(cell, first, n, bank, step, *, depths=DEPTHS, masks=(0, 0xAAAAAAAA)):
    games, nets = [], {}
    active = roster(step)
    fixtures = {}
    for venue in base.VENUES:
        chunk, net = v.build(
            cell, first, n, {"learner": bank[f"step{step - 1}"]}, venue, FIXED[:3]
        )
        nets.update(net)
        for g in chunk:
            fixtures.setdefault((venue, g["seed"], g["rival"]), []).append(g)
    for offset in range(n):
        seed = first + offset
        index = (offset + (4 if cell.endswith("22") else 0) + step - 1) % 8
        name = active[index]
        identity = name if name in FIXED[:3] else "v14"
        for j, venue in enumerate(base.VENUES):
            for g in fixtures[venue, seed, identity]:
                m = g["mixed"]
                g["encounter"]["recordResources"] = True
                stream = (4 * seed + 2 * j + g["side"]) & 0xFFFFFFFF
                m.update(development=True)
                if name != identity:
                    m.pop("rivalWeights")
                    m.update(
                        opponent="v15",
                        rivalV15=bank[name],
                        rivalExplore=stream ^ 0x55555555,
                    )
                if m["verifyEscape"]:
                    m["autonomous"] = True
                for depth in depths if m["verifyEscape"] else (None,):
                    for mask in masks:
                        test = dict(m, explore=stream ^ mask)
                        if depth is not None:
                            test["curriculumDepth"] = depth
                        games.append(dict(g, rival=name, mixed=test))
    return games, nets


def initialize():
    bank = {
        k.replace("step", "open"): w for k, w in json.loads(SOURCE.read_bytes()).items()
    }
    bank["step0"] = bank["open8"]
    return bank


def simulate(folder, step, bank):
    return v.q.bt.batch(
        folder / str(step),
        "population",
        layout(step),
        lambda *args: design(*args, bank, step),
        2,
    )


def collect(path, games, masks=(0, 0xAAAAAAAA)):
    rows = base.collect(path, games)
    with gzip.open(path) as stream:
        for i, (row, game, r) in enumerate(
            zip(rows, games, map(json.loads, stream), strict=True)
        ):
            frames = r["sample"]["frames"]
            a = r["sample"]["full"]
            depth = frames[0][1] - 3520
            if depth != (row["depth"] or (233 if row["cell"].endswith("30") else 169)):
                raise ValueError("Wrong spawn")

            def point(t, frames=frames):
                f = frames[t]
                return [
                    t,
                    f[0],
                    f[1] - 3520,
                    f[2],
                    f[3] - 3520,
                    f[16],
                    f[18],
                    f[17],
                    f[20],
                ]

            row.update(
                rival=game["rival"],
                branch=i % len(masks),
                ticks=r["ticks"],
                contact=a["contact"],
                firstOffense=a["firstOffense"],
                terminal=r["outcome"],
                path=[
                    point(t)
                    for t in sorted(set(range(0, len(frames), 12)) | {len(frames) - 1})
                ],
            )
            branch = i % len(masks)
            if branch:
                left = games[i - branch]
                if (
                    game
                    != dict(
                        left,
                        mixed=dict(
                            left["mixed"], explore=left["mixed"]["explore"] ^ masks[branch]
                        ),
                    )
                    or row["path"][0] != rows[i - branch]["path"][0]
                ):
                    raise ValueError("Unmatched branch")
    return rows


def train(folder, output):
    bank = initialize()
    stages = []
    records = []
    for step in range(1, STEPS + 1):
        rows = collect(*simulate(folder, step, bank))
        counts = Counter(r["rival"] for r in rows)
        if counts != {name: 64 for name in roster(step)}:
            raise ValueError("Unbalanced opponents")
        bank[f"step{step}"], stats = base.update(bank[f"step{step - 1}"], rows)
        stages.append(dict(stats, opponents=counts))
        records.extend(dict(r, step=step) for r in base.h.base.strip(rows))
        print(step, stats, flush=True)
        checkpoints = {k: w for k, w in bank.items() if k.startswith("step")}
        output.mkdir(parents=True, exist_ok=True)
        payload = gzip.compress(
            json.dumps(records, separators=(",", ":")).encode(), mtime=0
        )
        model = base.h.prior.encode(checkpoints)
        report = {
            "stages": stages,
            "starts": len(records),
            "source": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            "model": hashlib.sha256(model).hexdigest(),
            "sha256": hashlib.sha256(payload).hexdigest(),
        }
        for file, data in [
            ("starts.json.gz", payload),
            ("training.json", base.h.prior.encode(report)),
            ("model.json", model),
        ]:
            tmp = output / (file + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(output / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=OUT)
    args = parser.parse_args()
    train(args.folder.resolve(), args.output)
