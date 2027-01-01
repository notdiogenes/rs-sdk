"""Isolated pursuit research. No updates to the weapon search or release."""

import argparse
from collections import Counter
from itertools import product
from pathlib import Path
import shutil
import signal
import sys
import tempfile
from unittest.mock import patch

import numpy as np

if __name__ == "__main__":
    sys.path.insert(0, str(Path.cwd()))
import autonomous as a

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import training_lineup as lineup
import v164_recheck as judge
import v164_equipment as gear

b = a.b
ROOT = b.ROOT / "runs" / "pursuit"
SOURCE = Path(__file__).with_name("pursuit_spells.ts.in")
PARENT = dict(w=a.PARENT["w"], spells=[0.0] * 67)
RIVALS = ("v15.3", "v16.3")
VENUES = ("arena", "wilderness")
LEVELS = ("22", "30")
ROUNDS = 4


def stage(root, model):
    engine = judge.stage(root, model)
    for folder in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        shutil.copyfile(SOURCE, folder / "pursuit-spells.ts")
        edits = [
            (
                "import { locomotion",
                "import { spellPolicy } from './pursuit-spells.js';\nimport { locomotion",
            ),
            (
                "const refine=config.window",
                "const spells=config.window?.spells && spellPolicy(config,config.window.spells,config.window.stats); const refine=config.window",
            ),
        ]
        choice = "const choice=refine && !stopped ? refine(v,draft,Math.max(0,ready-t),selfLeft>0):draft;"
        # The two dispatch paths (guided and ordinary) have the same hook.
        path = folder / "full-combat.ts"
        b.bench.edit(path, edits)
        current = path.read_text()
        if current.count(choice) != 2:
            raise ValueError("Pursuit dispatch changed")
        path.write_text(
            current.replace(
                choice,
                choice.replace("const choice=", "const previous=")
                + "\n            const choice=spells && !stopped ? spells(t,v,previous,Math.max(0,ready-t)):previous;",
            )
        )
    # Observer-only evidence. Neither server variables nor the outcome enter
    # the policy. Count actual outgoing requests and server root transitions.
    b.bench.edit(
        root / b.parity.LOCK / "mixed-fixture.ts",
        [
            (
                "wait:search.wait,stats:watch.metrics",
                "wait:search.wait,spells:search.spells,stats:watch.metrics",
            ),
            (
                "samples:[],routes:0",
                "samples:[],spellWindows:0,spellChanges:0,requests:0,immuneRequests:0,casts:{},routes:0",
            ),
            ("let pending, gear=", "let frame=-1,immune=false;let pending, gear="),
            (
                "base.frame(now);",
                """frame++;
        const roots=metrics.rooted;
        base.frame(now);
        if(metrics.rooted>roots)metrics.firstRoot??=frame;
        const until=Number(foe.getVar(42));
        immune=until>0 && until>=now-5;""",
            ),
            (
                "base.action(a);",
                """base.action(a);
        if('cast' in a){
            metrics.casts[a.component]=(metrics.casts[a.component]??0)+1;
            if([1572,1582,1592,12861,12881,12871,12891].includes(a.component)){
                metrics.requests++;
                metrics.firstRequest??=Math.max(0,frame);
                if(immune)metrics.immuneRequests++;
            }
        }""",
            ),
        ],
    )
    return engine


def blocks(start, n, batch=8):
    if n % batch or start % 8:
        raise ValueError("Invalid pursuit rotation")
    return [
        (v, "escape" + l, start + i * n + k, batch)
        for i, (v, l) in enumerate(product(VENUES, LEVELS))
        for k in range(0, n, batch)
    ]


def schedule(cycle, *, benchmark=False):
    # Dedicated 1,024-seed reservations below the autonomous weapon range.
    if not (0 <= cycle < 2799 or (benchmark and cycle == 2799)):
        raise ValueError("Pursuit seed range exhausted")
    start = 4132000000 + cycle * 1024
    return (
        [blocks(start + 32 * i, 8) for i in range(ROUNDS)],
        blocks(start + 128, 16),
        blocks(start + 192, 32, 16),
        blocks(start + 320, 96, 16),
    )


def model(policy):
    for name, n in [("w", 96), ("spells", 67)]:
        if np.shape(policy[name]) != (n,) or not np.isfinite(policy[name]).all():
            raise ValueError("Invalid pursuit policy")
    # Only the hunter's motion and attack/retention fields enter this fixture.
    return dict(
        {k: a.PARENT[k] for k in ("attack", "keep", "motion", "wait")},
        w=policy["w"],
        spells=policy["spells"],
    )


def population(parent, seed):
    rng = np.random.default_rng(seed)
    pool = [parent]
    for keys in [("spells",), ("w",), ("w", "spells")]:
        steps = {
            k: rng.normal(size=len(parent[k])) * (0.16 if k == "w" else 0.07)
            for k in keys
        }
        for sign in (1, -1):
            pool.append(
                dict(
                    parent,
                    **{
                        k: (np.asarray(parent[k]) + sign * d).round(8).tolist()
                        for k, d in steps.items()
                    },
                )
            )
    return pool


def fights(block, pool, opponents, held, original=False):
    def pairs(escape, training):
        if not escape or training:
            raise ValueError("Only frozen runners allowed")
        return [(opp, b.CANDIDATE) for opp in opponents]

    with patch.object(b, "stage", judge.stage if original else stage), patch.object(
        b, "matches", pairs
    ), patch.object(b, "RIVALS", opponents), patch.object(
        b.prior, "outfits", lambda seed, _: gear.outfits(seed, held)
    ):
        groups = b.run(
            [block], [a.PARENT] if original else [model(p) for p in pool], False
        )
    return [row for row in groups[0] if row["arm"] == b.CANDIDATE]


def validate(block, rows, count, opponents, held):
    venue, cell, first, n = block
    expected = set(product(range(first, first + n), (0, 1), opponents, range(count)))
    starts = {}
    for r in rows:
        seed, side = r["seed"], r["side"]
        expected.remove((seed, side, r["rival"], r["trial"]))
        label, x, y = gear.outfits(seed, held)
        opening = r["kit"], r["opening"]
        if (
            r["panel"] != venue
            or r["cell"] != "pursuit" + cell[-2:]
            or r["arm"] != b.CANDIDATE
            or not r["escape"]
            or r["loadout"] != label
            or r.get("fork")
            or starts.setdefault((seed, side), opening) != opening
            or x
            and r["kit"] != b.parity.digest([y, x] if side else [x, y])
            or r["score"] != r["win"]
            or r["win"]
            and (r["timeout"] or r["away"] or r["dead"] or r["result"] != "ko")
            or any(
                r[k]
                for k in (
                    "collect",
                    "samples",
                    "grad",
                    "errors",
                    "premature",
                    "violations",
                    "unconfirmed",
                )
            )
            or venue == "wilderness"
            and r["skull"]
        ):
            raise ValueError(("Invalid pursuit fight", seed, side))
    if expected:
        raise ValueError("Missing pursuit starts")


def worker(folder, z, pool, history, design):
    opponents, held = history
    rows = fights(z, pool, opponents, held)
    validate(z, rows, len(pool), opponents, held)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path = a.destination(Path(tmp), z)
        b.parity.save(path, rows)
        path.replace(a.destination(folder, z))


def diagnostics(rows):
    casts = Counter()
    for r in rows:
        casts.update(r["casts"])

    def mean(key):
        values = [r[key] for r in rows if key in r]
        return round(sum(values) / len(values), 2) if values else None

    return dict(
        fights=len(rows),
        kos=sum(r["win"] for r in rows),
        timeouts=sum(r["timeout"] for r in rows),
        escapes=sum(r["away"] for r in rows),
        noRequestEscapes=sum(bool(r["away"] and not r["requests"]) for r in rows),
        requested=sum(r["requests"] > 0 for r in rows),
        rooted=sum(r["rooted"] > 0 for r in rows),
        opening=sum(r.get("firstRequest") == 0 for r in rows),
        firstRequest=mean("firstRequest"),
        firstRoot=mean("firstRoot"),
        koAfterOpening=sum(r["win"] for r in rows if r.get("firstRequest") == 0),
        immuneRequests=sum(r["immuneRequests"] for r in rows),
        requests=sum(r["requests"] for r in rows),
        spells=dict(casts),
        windows=sum(r["spellWindows"] for r in rows),
        changes=sum(r["spellChanges"] for r in rows),
        byVenue={v: sum(r["win"] for r in rows if r["panel"] == v) for v in VENUES},
        byLevel={
            l: sum(r["win"] for r in rows if r["cell"].endswith(l)) for l in LEVELS
        },
    )


def best(scores, screen=False):
    # Preserve the first entry on ties. Diagnostics never affect selection.
    def passes(row, control):
        return (
            row["kos"] > control["kos"]
            and row["timeouts"] <= control["timeouts"]
            and all(
                row[k][s] >= n
                for k in ("byVenue", "byLevel")
                for s, n in control[k].items()
            )
        )

    indices = [
        j
        for j, r in enumerate(scores)
        if not screen or j >= 2 and all(passes(r, c) for c in scores[:2])
    ]
    return max(
        indices, key=lambda j: (scores[j]["kos"], -scores[j]["timeouts"]), default=None
    )


def panel(folder, design, pool, opponents, held, workers, stop):
    if stop():
        raise a.Paused
    # The same immutable batch ledger is used on restart and fresh runs.
    if len({s for _, _, start, n in design for s in range(start, start + n)}) != sum(
        z[3] for z in design
    ):
        raise ValueError("Repeated pursuit seed")
    saved = a.load_stage(folder)
    with patch.object(a, "worker", worker):
        a.simulate(folder, design, pool, (opponents, held), workers, stop=stop)
    rows = []
    for z in design:
        group = a.train.read(a.destination(folder, z))
        validate(z, group, len(pool), opponents, held)
        rows.extend(group)
    scores = [
        diagnostics([r for r in rows if r["trial"] == j]) for j in range(len(pool))
    ]
    if not all(s["windows"] for s in scores):
        raise ValueError("No eligible spell decisions")
    if saved is None:
        a.save_stage(folder, dict(games=len(rows), scores=scores))
    elif saved["scores"] != scores or saved["games"] != len(rows):
        raise ValueError("Changed pursuit ledger")
    return scores, rows


def referee(matched, runner, control=0):
    # A chase is asymmetric. Compare both hunters against the same frozen
    # escape policies. There is no Duel pursuit or hunter-vs-hunter result.
    def pair(rows):
        return [
            dict(r, trial=int(r["trial"] == 1))
            for r in rows
            if r["trial"] in (control, 1)
        ]

    field = pair(matched)
    targets = pair(runner)
    if len(field) != 1024 or len(targets) != 1536:
        raise ValueError("Incomplete pursuit holdout")
    stats = {"matched": judge.compare(field), "runner": judge.compare(targets)}
    for key in (
        *VENUES,
        *LEVELS,
        *RIVALS,
        "native",
        "unseen",
        "reconstructed",
        "competing",
    ):
        subset = [
            r
            for r in field
            if key in (r["panel"], r["cell"][-2:], r["rival"], r["loadout"])
        ]
        if not subset:
            raise ValueError("Missing pursuit comparison")
        stats[key] = judge.compare(subset)

    def retained(keys):
        return all(stats[k]["success"]["delta"] >= 0 for k in keys)

    checks = dict(
        positivePairedLowerBound=stats["matched"]["success"]["interval975"][0] > 0,
        noVenueOrLevelLoss=retained((*VENUES, *LEVELS)),
        noOpponentLoss=retained(RIVALS),
        noKitLoss=retained(("native", "unseen", "reconstructed", "competing")),
        liveRunnerAdvantage=stats["runner"]["success"]["delta"] > 0,
        noExtraTimeouts=all(
            stats[k]["timeout"]["delta"] <= 0 for k in ("matched", "runner")
        ),
    )
    return dict(checks=checks, passed=all(checks.values()), comparison=stats)


def qualify(folder, design, candidate, champion, workers, stop):
    # Never feed scores or gradients from these two panels back to training.
    pool = [PARENT, candidate]
    if champion != PARENT:
        pool.append(champion)
    stats, matched = panel(
        folder / "matched", design[2], pool, RIVALS, True, workers, stop
    )
    direct, runner = panel(
        folder / "runner", design[3], pool, ("v15",), True, workers, stop
    )
    reports = {"v16.5": referee(matched, runner)}
    if len(pool) > 2:
        reports["incumbent"] = referee(matched, runner, 2)
    return dict(
        passed=all(r["passed"] for r in reports.values()),
        reports=reports,
        candidate=a.checkpoint_id(candidate),
        matched=stats,
        runner=direct,
    )


def cycle(root, n, champion, workers, stop, *, benchmark=False):
    folder = root / f"cycle-{n:06d}"
    design = schedule(n, benchmark=benchmark)
    history = [champion]
    for i, group in enumerate(design[0]):
        a.status(root, cycle=n, phase="search", generation=i + 1, rounds=ROUNDS)
        pool = population(history[-1], group[0][2])
        scores, _ = panel(
            folder / f"round-{i+1:02d}",
            group,
            pool,
            (RIVALS[i % len(RIVALS)],),
            False,
            workers,
            stop,
        )
        history.append(pool[best(scores)])
    # Keep the two validation controls explicit even before the first change.
    pool = [PARENT, champion]
    for p in history[1:]:
        if p not in pool:
            pool.append(p)
    a.status(root, cycle=n, phase="validation")
    scores, _ = panel(
        folder / "validation", design[1], pool, RIVALS, True, workers, stop
    )
    selected = best(scores, True)
    result = dict(
        cycle=n,
        parent=a.checkpoint_id(champion),
        selected=selected,
        outcome="screened-out",
        validation=scores,
    )
    a.write(folder / "screen.json", result)
    if selected is None:
        return result, champion
    candidate = pool[selected]
    a.write(folder / "candidate.json", candidate)
    a.status(root, cycle=n, phase="pursuit referee")
    verdict = qualify(folder, design, candidate, champion, workers, stop)
    a.write(folder / "qualification.json", verdict)
    result.update(
        candidate=verdict["candidate"],
        checks={k: r["checks"] for k, r in verdict["reports"].items()},
        outcome="retained" if verdict["passed"] else "rejected",
    )
    return result, candidate if verdict["passed"] else champion


def version():
    return a.checkpoint_id(
        [
            a.versions(),
            a.PARENT,
            b.parity.sha(Path(__file__)),
            b.parity.sha(SOURCE),
            b.parity.sha(Path(lineup.__file__)),
        ]
    )


def run(root, workers, cycles, stop):
    with a.exclusive(root), lineup.lineup():
        (root / "STOP").unlink(missing_ok=True)
        file = root / "state.json"
        source = version()
        if file.exists():
            state = a.read(file)
            if state["source"] != source or state["digest"] != a.checkpoint_id(
                state["champion"]
            ):
                raise ValueError("Pursuit source or champion changed")
        else:
            if any(root.glob("cycle-*")):
                raise ValueError("Missing pursuit state")
            state = dict(
                source=source,
                next=0,
                champion=PARENT,
                digest=a.checkpoint_id(PARENT),
                retained=0,
            )
            a.write(file, state)
        completed = 0
        try:
            while not stop() and (not cycles or completed < cycles):
                n = state["next"]
                if not lineup.enabled(root / f"cycle-{n:06d}"):
                    raise ValueError("Unversioned pursuit lineup")
                report, new = cycle(root, n, state["champion"], workers, stop)
                if version() != source:
                    raise ValueError("Pursuit code changed")
                a.write(root / f"cycle-{n:06d}" / "summary.json", report)
                state.update(
                    next=n + 1,
                    champion=new,
                    digest=a.checkpoint_id(new),
                    retained=state["retained"] + int(report["outcome"] == "retained"),
                )
                a.write(file, state)
                completed += 1
        except a.Paused:
            pass
        except Exception as error:
            a.status(root, phase="error", cycle=state["next"], error=str(error)[:300])
            raise
        a.status(root, phase="paused" if stop() else "complete", cycle=state["next"])


def benchmark(folder, workers):
    # A reserved, reproducible end-to-end run, outside the training ledger.
    if folder.exists():
        raise ValueError("Use an empty benchmark destination")
    folder.mkdir(parents=True)
    import time

    started = time.monotonic()
    result, _ = cycle(folder, 2799, PARENT, workers, lambda: False, benchmark=True)
    duration = time.monotonic() - started
    directory = folder / "cycle-002799"
    a.write(directory / "summary.json", result)
    stages = {
        f.parent.name: a.load_stage(f.parent)
        for f in sorted(directory.glob("*/result.json"))
    }
    count = sum(d["games"] for d in stages.values())
    record = dict(
        outcome=result["outcome"],
        candidate=result.get("candidate"),
        workers=workers,
        seconds=round(duration, 2),
        fights=count,
        fps=round(count / duration, 2),
        stageDigests={k: a.checkpoint_id(v["scores"]) for k, v in stages.items()},
    )
    a.write(folder / "benchmark.json", record)
    print(record)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("run", "stop", "status", "benchmark"))
    parser.add_argument("--workers", type=int, choices=range(1, 7), default=2)
    parser.add_argument("--cycles", type=int, default=0)
    args = parser.parse_args()
    if args.cycles < 0:
        parser.error("Invalid cycle limit")
    if args.command == "benchmark":
        with lineup.lineup():
            benchmark(ROOT.parent / "pursuit-benchmark", args.workers)
        return
    flag = ROOT / "STOP"
    if args.command == "stop":
        ROOT.mkdir(exist_ok=True, parents=True)
        flag.touch()
        return
    if args.command == "status":
        file = ROOT / "status.json"
        print(file.read_text() if file.exists() else "No pursuit run yet")
        return
    interrupted = False

    def pause(*_):
        nonlocal interrupted
        interrupted = True

    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, pause)
    run(ROOT, args.workers, args.cycles, lambda: interrupted or flag.exists())


if __name__ == "__main__":
    main()
