"""Repeat the published five-gate protocol on an independent holdout."""

import argparse
import json
from pathlib import Path

import unified_referee as prior
from unified_referee import DUEL, MODEL, read, shared

FIRST = 4_173_000_000
OUT = prior.ROOT / "v14-browser-recheck"
DESIGN = {
    panel: [(cell, seed - prior.START + FIRST, n) for cell, seed, n in blocks]
    for panel, blocks in prior.DESIGN.items()
}
STUDY = shared.Study(DESIGN, prior.frozen, prior.duel_inputs, OUT, prior.movement)


def audit():
    used = read(MODEL.with_name("training.json"))["seeds"]
    prior.audit(used)
    shared.audit(
        used,
        start=FIRST,
        design=DESIGN,
        development=prior.DEVELOPMENT,
        extra=prior.STUDY.holdout.union(
            shared.HOLDOUT, read(shared.MODEL.with_name("training.json"))["seeds"]
        ),
    )
    if len(STUDY.holdout) != 768:
        raise ValueError("Unexpected holdout size")


def run(scratch, packets):
    evidence = shared.base.packet_evidence(packets.read_text())
    shared.simulate(scratch.resolve(), STUDY)
    rows, kits = shared.collect(scratch.resolve(), STUDY)
    if any(
        r["policySafety"] != 50
        for r in rows
        if r["panel"] == DUEL and r["arm"] == "v14"
    ):
        raise ValueError("Duel preference mismatch")
    results = shared.artifacts(rows, kits, evidence, STUDY)
    OUT.mkdir(exist_ok=True)
    for file, data in results.items():
        (OUT / file).write_bytes(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--packets", type=Path)
    args = parser.parse_args()
    audit()
    if args.run:
        if not args.packets:
            parser.error("Client test log required")
        run(args.run, args.packets)
    print(json.dumps(shared.verify(STUDY), indent=2))
