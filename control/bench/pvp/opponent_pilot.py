"""Cloud-only pooled opponent sensitivity pilot, independent of the VPS queue."""

import argparse
from pathlib import Path

import research as r

a, w = r.a, r.w
MODES = ("intent", "joint", "combat")


def pilot(home, mode, workers):
    number = 991 + MODES.index(mode)
    seed = r.BASE + number * 2048
    parent = w.initial(home)
    policies = (
        w.population(parent, seed, 0, 8)
        if mode == "joint"
        else list(
            r.proposals(parent, seed, 0, {"preset": mode, "generations": 8}).values()
        )
    )
    report = {
        "mode": mode,
        "reservation": number,
        "source": w.version(),
        "parent": a.checkpoint_id(parent),
        "panels": [],
    }

    w.frozen(
        home / f"{mode}-manifest.json",
        {**report, "runner": w.sim.P.sha(Path(__file__))},
    )

    def evaluate(fresh, pool):
        offset, starts, size = (4, 32, 4) if fresh else (0, 16, 2)
        opponents = [parent] + [
            w.population(parent, seed + 10000000 + i, 0, 8)[1]
            for i in range(offset, offset + 4)
        ]
        n = len(pool)
        design = [
            (venue, cell, k + i, size)
            for venue, cell, k, count in w.blocks(seed + (256 if fresh else 0), starts)
            for i in range(0, count, size)
        ]
        results = []
        name = mode + ("-fresh" if fresh else "")
        for held in (False, True):
            folder = home / f"{name}-{int(held)}"
            rows = w.play(
                folder,
                design,
                pool + opponents,
                [(i, j) for i in range(n) for j in range(n, n + 5)],
                workers,
                lambda: False,
                held=held,
            )
            info = {
                "name": folder.name,
                "games": len(rows),
                "ticks": sum(x["ticks"] for x in rows),
                "digest": a.checkpoint_id(rows),
            }
            w.finish(folder, info.copy())
            report["panels"].append(info)
            results.append(rows)
        return results

    panels = evaluate(False, policies)
    choices = {}
    for k in range(5):
        scores = [
            w.board(
                [
                    x
                    for x in rows
                    if x["rival"] in (9, 10 + (k if k < 4 else (x["seed"] - seed) % 4))
                ],
                9,
            )
            for rows in panels
        ]
        idx = r.chain_choice("pooled", *scores)
        choices[str(k) if k < 4 else "rotation"] = {
            "winner": idx,
            "train": [s[idx]["points"] - s[0]["points"] for s in scores],
        }
    report["choices"] = choices
    ids = sorted({0, *(x["winner"] for x in choices.values())})
    report["selected"] = ids
    print(mode, choices, flush=True)
    report["fresh"] = []
    if len(ids) > 1:
        for rows in evaluate(True, [policies[i] for i in ids]):
            scores = w.board(rows, len(ids))
            report["fresh"].append(
                {
                    "scores": scores,
                    "effects": r.comparisons(
                        rows, scores, range(len(ids), len(ids) + 5)
                    ),
                }
            )
    a.write(home / f"{mode}.json", report)
    return report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("directory", type=Path)
    cli.add_argument("mode", choices=MODES)
    cli.add_argument("--workers", type=int, default=2)
    args = cli.parse_args()
    if args.workers < 1:
        cli.error("Need at least one worker")
    args.directory.mkdir(parents=True, exist_ok=True)
    with a.exclusive(args.directory / args.mode):
        pilot(args.directory, args.mode, args.workers)
