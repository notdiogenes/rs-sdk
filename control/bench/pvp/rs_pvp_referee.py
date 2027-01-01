"""Expanded, independent qualification for pinned training releases."""

from functools import partial
from pathlib import Path
import json
import tempfile
from unittest.mock import patch

import autonomous as a
import v164_equipment
import mechanics

BUILTIN = ("v15.3", "v16", "v16.3")
DIRECT = a.observer.fields(0, 64)
CHECKS = {
    "duel",
    "allCombat",
    "noVenueLoss",
    "noKitLoss",
    "headToHead",
    "noExtraTimeouts",
}


def roster(root, cycle):
    models = {"v16.4": v164_equipment.BASE, "patched v16.5": a.PARENT}
    seen = {a.checkpoint_id(p) for p in models.values()}
    for file in sorted(root.glob("cycle-*/breakthrough.json")):
        n = int(file.parent.name.split("-")[1])
        if n >= cycle:
            continue
        saved = a.read(file)
        report, policy = saved["report"], saved["model"]
        digest = a.checkpoint_id(policy)
        if (
            report["cycle"] != n
            or report["outcome"] != "breakthrough"
            or report["candidate"] != digest
            or set(report["checks"]) != CHECKS
            or not all(report["checks"].values())
            or not mechanics.valid(mechanics.original_weights(policy))
            or policy != a.seq.policy(mechanics.original_weights(policy))
        ):
            raise ValueError(f"Invalid autonomous champion from cycle {n}")
        if digest not in seen:
            models[f"champion {n}"] = policy
            seen.add(digest)
    return models


def stage(root, model, *, models):
    # The internal candidate label is itself "v16.4". Only override the
    # opposing seat of matched fights. Never touch a direct or frozen fight.
    engine = a.train.stage(root, model)
    lock = root / a.b.parity.LOCK
    for file in (lock / "mixed-fixture.ts", root / a.b.parity.DUEL):
        a.b.bench.edit(
            file,
            [
                (
                    "const search=active &&",
                    "const historical=!own && ("
                    + json.dumps(models, allow_nan=False)
                    + ")[version];\n"
                    + "const search=historical ? historical : active &&",
                ),
            ],
        )
    return engine


def worker(models, folder, block, pool, history, design):
    matched = block in design[0]
    rivals = (*BUILTIN, *models) if matched else a.b.RIVALS
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path = Path(tmp)
        with a.referee(path, design), patch.object(a.b, "RIVALS", rivals):
            if matched:
                with patch.object(a.observer, "stage", partial(stage, models=models)):
                    a.observer.evaluate([block], pool)
            else:
                a.observer.evaluate([block], pool)
            a.observer.path(block).replace(a.destination(folder, block))


def batches(blocks, size):
    return [
        (v, c, s + k, min(size, n - k))
        for v, c, s, n in blocks
        for k in range(0, n, size)
    ]


def qualify(folder, design, model, workers, stop=lambda: False, *, models):
    match, direct, frozen = design
    rivals = (*BUILTIN, *models)
    # Preserve every seat and seed while limiting the number of fights a
    # worker has to keep in memory as more champions join the panel.
    match = batches(match, max(1, 40 // len(rivals)))
    direct = batches(direct, 16)
    design = match, direct, frozen
    blocks = match + direct + frozen
    with patch.object(a, "worker", partial(worker, models)):
        a.simulate(folder, blocks, [a.PARENT, model], None, workers, design, stop)
    groups = {}
    with a.referee(folder, design):
        for z in blocks:
            rows = a.train.read(a.destination(folder, z))
            with patch.object(a.b, "RIVALS", rivals if z in match else a.b.RIVALS):
                a.panel.validate(z, rows)
            for r in rows:
                if (
                    "foeIndex" in r
                    or "optionCounts" in r
                    or any(e[1] in ("branch", "prefix") for e in r.get("seq", []))
                ):
                    raise ValueError("Training contamination")
                if z in direct:
                    r = dict(r, trial=int(r["arm"] == a.b.CANDIDATE), rival="direct")
                    keys = ["direct", "direct/" + z[0]]
                elif z in frozen:
                    keys = [r["cell"][:-2]]
                else:
                    keys = ["combat", z[0], r["loadout"], "against/" + r["rival"]]
                    if r["loadout"] == "competing" and r["seed"] % 4 < 2:
                        keys.append("maul")
                if r.get("seq") and (z in frozen or not r["trial"]):
                    raise ValueError("Sequence leakage")
                for k in keys:
                    groups.setdefault(k, []).append(r)
    if len(mechanics.original_weights(model)) == mechanics.ROWS:
        groups.update(mechanics.transfer_groups(groups["combat"]))
    stats = {k: a.observer.compare(rows) for k, rows in groups.items()}
    checks = a.observer.gate(stats)
    count = sum(len(groups[k]) for k in ("combat", "direct", "escape", "pursuit"))
    expected = {"direct": 768, "combat": 576 * len(rivals)}
    expected.update({"direct/" + v: 256 for v in a.VENUES})
    expected.update({"against/" + r: 576 for r in rivals})
    if (
        set(checks) != CHECKS
        or count != 2048 + 1152 * len(rivals)
        or len(a.archived.seeds(blocks)) != 704
        or any(
            stats[k][side]["starts"] != n
            for k, n in expected.items()
            for side in ("incumbent", "challenger")
        )
    ):
        raise ValueError("Unexpected expanded Referee coverage")
    return dict(
        candidate=a.checkpoint_id(model),
        baseline=a.checkpoint_id(a.PARENT),
        checks=checks,
        passed=all(checks.values()),
        comparison=stats,
        execution=a.seq.execution([r for r in groups["combat"] if r["trial"]]),
        fights=count,
        seeds=704,
        opponents=list(rivals),
    )


def run_cycle(run, root, state, workers, stop):
    n = state["next"]
    folder = root / f"cycle-{n:06d}"
    file = folder / "referee-plan.json"
    if not file.exists() and (folder / "round-01/inputs.json").exists():
        # The previous launcher reserved a shorter panel. Never mix schedules.
        return run(root, state, workers, stop)
    models = roster(root, n)
    plan = dict(
        version=1,
        cycle=n,
        rounds=state["rounds"],
        opponents=[*BUILTIN, *models],
        digests={name: a.checkpoint_id(p) for name, p in models.items()},
        direct=768,
    )
    if file.exists():
        if a.read(file) != plan:
            raise ValueError("Changed Referee plan")
    else:
        a.write(file, plan)
    # schedule() is shared by the training and recovery seed allocators.
    with patch.object(a.archived, "DIRECT", DIRECT), patch.object(
        a, "qualify", partial(qualify, models=models)
    ):
        return run(root, state, workers, stop)
