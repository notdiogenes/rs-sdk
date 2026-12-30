"""Compare joint and single-mode continuations in both PvP modes against Timed v12."""

import zero_budget_referee as budget
import zero_population_referee as population
import zero_stage_referee as stage
from zero_prayer_referee import seeds
from zero_stage_referee import N, bt, read

BASE = budget.BASE.parent / "zero-specialist"
DESIGN = [bt.blocks(3_690_000_000 + 500 * block, 32) for block in range(2)]
BRANCHES = ("joint", "escape", "deathmatch")
BUDGETS = ("Double", "Quadruple")
LOCATIONS = {branch + suffix: (branch, suffix.lower()) for branch in BRANCHES for suffix in BUDGETS}
STAGES = ("plain", *LOCATIONS)
PAIRS = (
    *(("plain", name) for name in STAGES[1:]),
    *(("joint" + suffix, branch + suffix) for branch in BRANCHES[1:] for suffix in BUDGETS),
    *((branch + "Double", branch + "Quadruple") for branch in BRANCHES),
)
CONTROLS = {"plain": "plain", "jointDouble": "double", "jointQuadruple": "quadruple"}


def check_split(design):
    held = population.check_split(design)
    if held & seeds(population.DESIGN):
        raise ValueError("Specialist holdout overlaps the population panel")
    population.check_training(held, population.BASE)
    return held


def freeze_stage(name, base):
    if name not in STAGES:
        raise ValueError("Unknown specialist checkpoint")
    if name == "plain":
        models, hashes = population.freeze_stage(name, population.BASE)
    else:
        branch, suffix = LOCATIONS[name]
        actors, values = stage.freeze(base / branch, (suffix,))
        models = {f"{name}{i}": actors[f"{suffix}{i}"] for i in range(N)}
        hashes = {"timed": values["timed"], **{f"{name}{i}": values[f"{suffix}{i}"] for i in range(N)}}
    for net in models.values():
        if (
            set(net) != {"version", "weights"}
            or net["version"] != "zero-1"
            or len(net["weights"]) != 2085
            or not all(-100 < w < 100 for w in net["weights"])
        ):
            raise ValueError("Expected a frozen 24-unit policy")
    if name in CONTROLS:
        # The joint controls must reproduce the original population run. Only
        # check actor identity here. Every outcome comes from the new panel.
        previous = read(population.BASE / "referee" / "study.json")["weights"]
        if hashes["timed"] != previous["timed"] or any(
            hashes[f"{name}{i}"] != previous[f"{CONTROLS[name]}{i}"] for i in range(N)
        ):
            raise ValueError("Changed population control")
    return models, hashes


def check_manifest(replicas, hashes):
    if (
        len(replicas) != N
        or len(set(hashes.values())) != 1 + len(STAGES) * N
        or any(
            r["init"] != 45000 + i or any(r[name] != hashes[f"{name}{i}"] for name in STAGES)
            for i, r in enumerate(replicas)
        )
    ):
        raise ValueError("Changed or duplicated weights or replica order")


def freeze(base):
    import zero_specialist

    held = check_split(DESIGN)
    for branch in BRANCHES:
        population.check_training(held, base / branch)
    models, hashes = {}, {}
    for name in STAGES:
        actors, values = freeze_stage(name, base)
        models.update(actors)
        hashes.update(values)
    check_manifest(zero_specialist.verify(base)["replicas"], hashes)
    return models, hashes


STUDY = budget.Study(
    DESIGN,
    STAGES,
    PAIRS,
    "Two mode scores and combined win rate in percentage points, thirteen joint and specialist contrasts.",
    check_split,
    freeze_stage,
    freeze,
)


if __name__ == "__main__":
    budget.main(STUDY, BASE, __doc__)
