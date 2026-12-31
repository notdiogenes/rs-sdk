"""Fresh Referee panel after population self-play."""

from unittest.mock import patch
import json, sys
import sequence_referee as prior
from sequence_referee import ref, b, seeds, observer, read
import selfplay_train as train

PREVIOUS = tuple(prior.DESIGN)

MATCH = observer.fields(4130000000, 48)
DIRECT = observer.fields(4131000000, 16)
FROZEN = b.prev.prev.pursuit(4130030000, 8, 22) + b.prev.prev.pursuit(4130040000, 8, 30)
DESIGN = MATCH + FROZEN + DIRECT
OUT = train.OUT
FOLDER = OUT / "referee"


def panel():
    training = sum(train.TRAIN, [])
    blocks = training + train.VALID + DESIGN
    old = (
        list(PREVIOUS)
        + sum(prior.training.TRAIN, [])
        + prior.training.VALID
        + ref.DESIGN
        + ref.TRAIN
        + ref.VALID
        + prior.earlier.DESIGN
        + prior.earlier.training.TRAIN
        + prior.earlier.training.VALID
    )
    if len(seeds(blocks)) != sum(z[3] for z in blocks) or seeds(blocks) & seeds(old):
        raise ValueError("Reused seed")

    def kits(s, held):
        # Native starts have no randomized inventory to hash.
        if s in validation:
            label, x, y = ref.held(s, held)
            return (label, x, y) if x else (label,)
        return train.training_kits(s, held)

    validation = seeds(train.VALID)
    return patch.multiple(
        ref,
        TRAIN=training,
        VALID=train.VALID,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        OUT=OUT,
        select=train.select,
        stage=train.stage,
        outfits=kits,
    )


def run(index):
    with panel():
        ref.run(index)


def report():
    with patch.multiple(
        prior,
        panel=panel,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        OUT=OUT,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
    ):
        result = prior.report()
    by_kit = {}
    both = {}
    with panel(), ref.context():
        identity = observer.judge.identity
        seen = {
            identity(k)
            for t in seeds(ref.TRAIN + ref.VALID)
            for k in ref.outfits(t, True)[1:]
        }
        for z in DESIGN:
            for r in read(observer.path(z)):
                if "foeIndex" in r or "optionCounts" in r:
                    raise ValueError("Self-play in Referee")
                if z in MATCH and r["trial"]:
                    for e in r.get("seq", []):
                        # Mask bits 2 and 3 are ordinary longsword and whip.
                        if e[1] == "select" and e[3] & 12 == 12:
                            both.setdefault(z[0], [0] * 8)[e[2]] += 1
                if z in MATCH and r["seed"] % 8 < 6:
                    kit = ref.held(r["seed"], True)[1 + r["side"]]
                    status = "seen" if identity(kit) in seen else "new"
                    by_kit.setdefault(status, []).append(r)
    result["bothAvailable"] = both
    result["kitExposure"] = {k: observer.compare(rows) for k, rows in by_kit.items()}
    for f in (
        b.ROOT / "selfplay_train.py",
        b.ROOT / "selfplay_referee.py",
        train.seq.OUT / "training.json",
    ):
        result["hashes"][str(f.relative_to(b.parity.REPO))] = b.parity.sha(f)
    return result


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["run"]:
        run(0)
        run(1)
    elif args not in ([], ["report"]):
        raise SystemExit("run, report or verify")
    result = report()
    f = FOLDER / "comparison.json"
    if args:
        f.write_text(json.dumps(result, indent=2) + "\n")
    elif b.parity.read(f) != result:
        raise ValueError("Referee mismatch")
    print(result["checks"])
