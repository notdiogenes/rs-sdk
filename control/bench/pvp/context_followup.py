"""Sample genuine intermediate states by sharing randomized opening actions across all arms."""

import json, sys
from unittest.mock import patch
import context_train as first
from context_train import (
    b,
    prior,
    PARENT,
    OUT,
    read,
    observer,
    candidate,
    outfits,
    records,
    summary,
)

TRAIN = observer.fields(4070000000, 12)
VALID = observer.fields(4071000000, 12)

base_stage = first.stage


def stage(root, model):
    engine = base_stage(root, model)
    b.bench.edit(
        root / b.parity.LOCK / "context-weapons.ts",
        [
            (
                "const option = alternatives[best],",
                """best=head.prefix(best,mask);
        const option = alternatives[best],""",
            )
        ],
    )
    for path in (root / b.parity.DUEL, root / b.parity.LOCK / "mixed-fixture.ts"):
        b.bench.edit(
            path,
            [
                (
                    "...search.weapons.context,record(j,x,mask,held,button){",
                    """...search.weapons.context,
        remaining:1+((meta.stream>>>7)%5),
        prefix(best,mask){
            this.shared=this.remaining-->0;
            if(!this.shared)return best;
            const arm=(meta.stream>>>16)%8;
            return mask&(1<<arm)?arm:0;
        },
        record(j,x,mask,held,button){
            if(this.shared){(watch.metrics.prefix??=[]).push(j);return;}
            if(!meta.trial){
                if(!watch.metrics.branch)watch.metrics.branch=[x,mask];
                return;
            }""",
                )
            ],
        )
    return engine


def run(blocks):
    controls = candidate([[0] * first.WIDTH for _ in range(7)])
    with patch.object(first, "stage", stage), patch.object(first, "OUT", LATER):
        first.simulate(blocks, [controls] + first.PROBES[1:])


LATER = OUT / "followup"


def later_rows():
    with patch.object(first, "OUT", LATER):
        g = records(TRAIN, 8)
    for pair in g:
        if any(
            x.get("prefix") != pair[0].get("prefix")
            or x.get("firstContext") != pair[0].get("branch")
            for x in pair[1:]
        ):
            raise ValueError("Different intervention point")
    return g


def models():
    combined = records(first.TRAIN, 8) + later_rows()
    return [PARENT] + [first.fit(combined, l) for l in (0.1, 3, 50)]


def validate(blocks):
    pool = models()
    with patch.object(first, "OUT", LATER):
        first.simulate(blocks, pool)


def select(write=False):
    pool = models()
    with patch.object(first, "OUT", LATER):
        val = records(VALID, len(pool))
    board = [summary(val, i) for i in range(len(pool))]
    winner = max(
        range(1, len(pool)), key=lambda i: (-board[i]["timeouts"], board[i]["wins"])
    )
    g = later_rows()
    states = [p[0]["branch"][0] for p in g if p[0].get("branch")]
    model = pool[winner]
    result = dict(
        parent=b.parity.digest(PARENT),
        actions=first.ACTIONS,
        contexts=len(states),
        maulHeld=sum(x[17] for x in states),
        partialEnergy=sum(x[4] < 1 for x in states),
        probes=[summary(g, j) for j in range(8)],
        l2=[None, 0.1, 3, 50],
        validation=board,
        winner=winner,
        weights=model["weapons"]["context"]["weights"],
        candidate=b.parity.digest(model),
    )

    dest = LATER / "training.json"
    if write:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Selection mismatch")
    print(
        result["contexts"],
        result["maulHeld"],
        result["partialEnergy"],
        [s["wins"] for s in board],
        winner,
        flush=True,
    )
    return model


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or verify")
    if args == ["train"]:
        run(TRAIN)
        validate(VALID)
    select(bool(args))
