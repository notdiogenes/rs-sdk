"""Frozen replay gates and league controls on a new three-release panel."""

import zero_transfer_referee as prior
from zero_transfer_referee import bt, read, seeds, z

BASE = z.BASE.parent / "zero-replay"
DESIGN = [bt.blocks(3_750_000_000 + 500 * b, 64) for b in range(2)]
STAGES = {
    "controls": ("timed", "contrast", "oldred", "oldblue"),
    "gates": ("keep", "prune", "random"),
    "league": ("red", "blue"),
}
GROUPS = {name: (name,) for actors in STAGES.values() for name in actors}
PAIRS = (
    ("timed", "keep"),
    ("timed", "prune"),
    ("timed", "random"),
    ("timed", "red"),
    ("timed", "blue"),
    ("contrast", "keep"),
    ("oldred", "red"),
    ("oldblue", "blue"),
    ("keep", "prune"),
    ("random", "prune"),
)


def check_split(design):
    held = seeds(design)
    if (
        len(held) != 512
        or any(n != 64 for group in design for _, _, n in group)
        or held & seeds(prior.DESIGN)
        or any(3_760_000_000 <= s < 3_780_000_000 for s in held)
    ):
        raise ValueError("Replay panel overlaps previous runs or development")
    # The transfer audit accepts sixteen seeds per stratum.
    for offset in range(0, 64, 16):
        prior.check_split([[(cell, first + offset, 16) for cell, first, _ in group] for group in design])
    prior.check_development(held, prior.BASE)
    return held


def check_development(held, base):
    used = {p["row"]["seed"] for p in read(base / "probes.json.gz")}
    for i in range(4):
        used.update(r["seed"] for r in read(base / f"round-{i}.json.gz"))
    if used & held:
        raise ValueError("Replay holdout reused in development")


def freeze_stage(name, base):
    if name not in STAGES:
        raise ValueError("Unknown replay stage")
    previous = read(prior.BASE / "referee" / "study.json")
    controls, hashes = prior.freeze_stage("controls", prior.BASE)
    if any(hashes[k] != previous["actors"][k] for k in ("timed", "plain0")):
        raise ValueError("Changed Timed or Plain proposal")
    if name == "controls":
        models = {"timed": controls["timed"]}
        for arm in ("contrast", "oldred", "oldblue"):
            original = arm.removeprefix("old")
            actors, checksums = prior.freeze_stage(original, prior.BASE)
            if checksums[original] != previous["actors"][original]:
                raise ValueError("Changed transfer control")
            models[arm] = actors[original]
    else:
        models = {arm: read(base / f"{arm}.json") for arm in STAGES[name]}
    if any(net["proposal"] != hashes["plain0"] for arm, net in models.items() if arm in STUDY.gates):
        raise ValueError("Changed Plain proposal")
    return prior.validate(models, STUDY)


def verify(base):
    import zero_replay

    return zero_replay.verify(base)


STUDY = prior.Study(
    DESIGN,
    STAGES,
    GROUPS,
    PAIRS,
    ("timed", "oldred", "oldblue", "red", "blue"),
    ("contrast", "keep", "prune", "random"),
    check_split,
    check_development,
    freeze_stage,
    verify,
    "Escape score, Deathmatch wins and combined win percentage points for ten contrasts.",
)


if __name__ == "__main__":
    prior.main(STUDY, BASE, __doc__)
