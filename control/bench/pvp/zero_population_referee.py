"""Compare persistent opponent populations and Plain at matched budgets against Timed v12."""

import zero_budget_referee as budget
from zero_stage_referee import N, bt, read

BASE = budget.BASE.parent / "zero-population"
DESIGN = [bt.blocks(3_680_000_000 + 500 * block, 32) for block in range(2)]
HISTORICAL = {"historicalDouble": "double", "historicalQuadruple": "quadruple"}
STAGES = ("plain", *HISTORICAL, "double", "quadruple")
PAIRS = (
    ("historicalDouble", "double"),
    ("historicalQuadruple", "quadruple"),
    ("plain", "double"),
    ("plain", "quadruple"),
    ("double", "quadruple"),
)


def check_training(held, base):
    for i in range(N):
        chunks = read(base / f"extensions-{i}.json.gz")
        if any(row["seed"] in held for chunk in chunks for row in chunk["rows"]):
            raise ValueError("Population holdout overlaps training")


def check_split(design):
    held = budget.check_split(design)
    previous = budget.systems.prior.seeds(budget.DESIGN)
    if held & previous or any(3_683_000_000 <= s < 3_687_000_000 for s in held):
        raise ValueError("Population holdout overlaps the budget panel or diagnostic replays")
    check_training(held, budget.BASE)
    return held


def freeze_stage(name, base):
    if name not in STAGES:
        raise ValueError("Unknown population checkpoint")
    if name in ("double", "quadruple"):
        return budget.freeze_stage(name, base)

    # Play the original checkpoints on this study's seeds. Do not reuse outcomes.
    source = HISTORICAL.get(name, name)
    models, hashes = budget.freeze_stage(source, budget.BASE)
    previous = read(budget.BASE / "referee" / "study.json")["weights"]
    if any(previous[k] != value for k, value in hashes.items()):
        raise ValueError("Historical checkpoint changed")
    return (
        {f"{name}{i}": models[f"{source}{i}"] for i in range(N)},
        {"timed": hashes["timed"], **{f"{name}{i}": hashes[f"{source}{i}"] for i in range(N)}},
    )


def freeze(base):
    import zero_population

    held = check_split(DESIGN)
    check_training(held, base)
    models, hashes = {}, {}
    for name in STAGES:
        actors, values = freeze_stage(name, base)
        models.update(actors)
        hashes.update(values)
    if len(set(hashes.values())) != 1 + len(STAGES) * N:
        raise ValueError("Missing or duplicated population actor")
    current = {k: v for k, v in hashes.items() if not k.startswith("historical")}
    budget.check_manifest(zero_population.verify(base)["replicas"], current)
    return models, hashes


STUDY = budget.Study(
    DESIGN,
    STAGES,
    PAIRS,
    "Two mode scores and combined win rate in percentage points, five population contrasts.",
    check_split,
    freeze_stage,
    freeze,
)


if __name__ == "__main__":
    budget.main(STUDY, BASE, __doc__)
