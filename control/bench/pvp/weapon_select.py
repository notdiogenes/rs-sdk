"""Disjoint model selection before the untouched Referee panel."""

from weapon_train import OUT, b, prior, stage, score, fit, PARENT, read, GRID
from v165_retry_referee import observer
from unittest.mock import patch
import json, sys

BLOCKS = observer.fields(4030020000, 12)


def finalists():
    fit()
    training = b.parity.read(OUT / "training.json")
    plans = []
    for phase in ("grid", "timing"):
        for entry in sorted(training[phase][1:], key=score, reverse=True):
            p = entry["policy"]
            if p not in plans:
                plans.append(p)
                break
    for id in (1231, 1305, 4151):
        entries = [r for r in training["grid"][1:] if r["policy"]["regular"] == id]
        p = max(entries, key=score)["policy"]
        if p not in plans:
            plans.append(p)
    # Hold the learned regular choice fixed and allow deliberate conservation.
    off = dict(regular=training["selected"]["regular"], special=0, timing=[1, 0, 0])
    if off not in plans:
        plans.append(off)
    return [PARENT] + [dict(PARENT, weapons=p) for p in plans]


def path(block):
    return OUT / f"validation-{block[2]}.json.gz"


def run(index):
    schedule = BLOCKS[:4] if index == 0 else BLOCKS[4:]
    pool = finalists()
    with patch.object(b, "stage", stage), patch.object(
        b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
    ), patch.object(b.prior, "outfits", prior.competing):
        for i in range(0, len(schedule), 2):
            pair = schedule[i : i + 2]
            for block, rows in zip(pair, b.run(pair, pool, False), strict=True):
                b.parity.save(path(block), rows)


def select(write=False):
    pool = finalists()
    allrows = []
    for block in BLOCKS:
        venue, cell, first, n = block
        rows = read(path(block))
        expected = {
            (i, s, j, o)
            for i in range(len(pool))
            for s in range(first, first + n)
            for j in (0, 1)
            for o in b.RIVALS
        }
        seen = {}
        for x in rows:
            i, s, j, o = [x[k] for k in ("trial", "seed", "side", "rival")]
            expected.remove((i, s, j, o))
            case = x["kit"], x["opening"]
            if (
                x["panel"] != venue
                or x["cell"] != cell
                or seen.setdefault((s, j), case) != case
                or any(
                    x[k]
                    for k in (
                        "violations",
                        "errors",
                        "unconfirmed",
                        "collect",
                        "premature",
                    )
                )
                or (venue == "wilderness" and x["skull"])
                or (i == 0 and x.get("weaponLog"))
            ):
                raise ValueError("Invalid validation fight")
        if expected:
            raise ValueError("Incomplete validation")
        allrows.extend(rows)
    board = []
    for i, model in enumerate(pool):
        g = [x for x in allrows if x["trial"] == i]
        board.append(
            dict(
                index=i,
                policy=model.get("weapons"),
                starts=len(g),
                wins=sum(r["win"] for r in g),
                timeouts=sum(r["timeout"] for r in g),
                byVenue={
                    k: sum(x["win"] for x in g if x["panel"] == k)
                    for k in ("arena", "duel", "wilderness")
                },
            )
        )
    winner = max(board[1:], key=score)
    chosen = pool[winner["index"]]
    report = dict(
        board=board,
        selected=winner["index"],
        parent=b.parity.digest(PARENT),
        candidate=b.parity.digest(chosen),
        fights=len(allrows),
    )
    dest = OUT / "validation.json"
    if write:
        dest.write_text(json.dumps(report, indent=2) + "\n")
    elif report != b.parity.read(dest):
        raise ValueError("Validation mismatch")
    print(board, winner, flush=True)
    return chosen


if __name__ == "__main__":
    if sys.argv[1:] == ["run"]:
        run(0)
        run(1)
        select(True)
    elif sys.argv[1:] in ([], ["report"]):
        select(bool(sys.argv[1:]))
    else:
        raise SystemExit("run, report or verify")
