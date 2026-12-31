"""Larger Duel panel with fresh field, role and direct comparisons."""

import json, sys
from unittest.mock import patch
import v164_consensus as train
import v164_transfer_referee as transferref
import v164_robust_referee as last
import v164_intent_referee as previous
import v164_paired_referee as prev
from v164_consensus import b, BASE, read, paired, observer, prior, OUT
from v164_equipment import seeds, judge
from v164_long_referee import kits

MATCH = observer.fields(3980000000, 64)[:4] + [
    ("duel", "duel", 3980020000 + 64 * j, 64) for j in range(6)
]
FROZEN = b.prev.prev.pursuit(3980030000, 8, 22) + b.prev.prev.pursuit(3980040000, 8, 30)
DIRECT = observer.fields(3981000000, 16)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"
PREVIOUS = tuple(prev.DESIGN + previous.DESIGN + last.DESIGN + transferref.DESIGN)


def check():
    training = set()
    seen = set()
    for i in [*range(8), *range(100, 108), *range(200, 204)]:
        s = 3921000000 + i * 10000
        starts = set(range(s, s + (48 if i >= 200 else (16 if i % 100 < 4 else 32))))
        training.update(starts)
        if i < 4:
            seen.update(kits(starts, False))
        else:
            seen.update(
                judge.identity(k)
                for seed in starts
                if seed % 8 < 6
                for k in (train.variant if i >= 200 else train.duel.variant)(seed)[1:]
            )
    fields = seeds(sum([train.blocks(i) for i in range(4)], []))
    training.update(fields)
    seen.update(kits(fields, False))
    test = seeds(DESIGN)
    older = seeds(PREVIOUS)
    if (training | test) & older or training & test or seen & kits(test, True):
        raise ValueError("Qualification overlap")
    with patch.object(prev, "DESIGN", DESIGN):
        _, info = base_check()
    previous = seeds(
        list(PREVIOUS)
        + list(prev.PREVIOUS_DESIGN)
        + prev.first.DESIGN
        + prev.first.past.DESIGN
        + observer.DESIGN
    )
    info["previousTestKits"] = len(kits(test, True) & kits(previous, True))
    return [BASE, train.fit(False)], info


base_check = prev.check


def context():
    return patch.multiple(
        observer,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        stage=train.stage,
    )


def run(index):
    pool, _ = check()
    FOLDER.mkdir(exist_ok=True)
    schedule = (
        [MATCH[:2], MATCH[2:4], FROZEN[:2], FROZEN[2:], DIRECT[:2], DIRECT[2:4]]
        if index == 0
        else [MATCH[4:6], MATCH[6:8], MATCH[8:], DIRECT[4:]]
    )
    with context():
        for blocks in schedule:
            observer.evaluate(blocks, pool)


def report():
    with patch.multiple(
        prev,
        DESIGN=DESIGN,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        context=context,
        check=check,
    ):
        with patch.object(prev, "OUT", OUT):
            routing = prev.audit()
        with patch.object(prev, "audit", lambda: routing):
            result = prev.report()
    files = [
        *OUT.glob("round*.json.gz"),
        OUT / "model.json",
        b.ROOT / "v164_duel.py",
        b.ROOT / "v164_intent.py",
        b.ROOT / "v164_intent_referee.py",
        b.ROOT / "v164_robust.py",
        b.ROOT / "v164_robust_referee.py",
        b.ROOT / "v164_transfer.py",
        b.ROOT / "v164_transfer_referee.py",
        b.ROOT / "v164_consensus.py",
        b.ROOT / "v164_consensus_referee.py",
        *train.transfer.OUT.glob("round*.json.gz"),
        train.transfer.OUT / "model.json",
        b.ROOT / "v164_risk.py",
        *train.robust.OUT.glob("round*.json.gz"),
        train.robust.OUT / "model.json",
        *train.intent.OUT.glob("round*.json.gz"),
        train.intent.OUT / "model.json",
        *train.duel.OUT.glob("round*.json.gz"),
        train.duel.OUT / "model.json",
    ]
    result["hashes"].update(
        {str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)}
    )
    return result


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no arguments for replay")
    if args == ["run"]:
        for i in range(2):
            run(i)
    result = report()
    dest = FOLDER / "comparison.json"
    if args:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Replay mismatch")
    print(result["checks"], result["passed"])
