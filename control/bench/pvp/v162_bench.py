"""Matched pursuit experiments with the v16.1 attack policy frozen."""

from itertools import product
from unittest.mock import patch
import json
import random

import v161_bench as prior
from v161_bench import parity, bench, ROOT, base

OUT = ROOT / "v162"
PARENT = parity.read(prior.OUT / "model.json")
CANDIDATE = "v16.2"
CONTROL = "v16.1"
RIVALS = ("v15.3", "v16", CONTROL)
ARMS = RIVALS + (CANDIDATE,)
DRAWS = 3
_original_stage = prior.stage
_original_expand = prior.expand


def stage(root, model):
    engine = _original_stage(root, PARENT)
    for p in (root / parity.LOCK / "mixed-fixture.ts", root / parity.DUEL):
        bench.edit(
            p,
            [
                (
                    "function options(version,meta,own,watch){",
                    """function options(version,meta,own,watch){
            const candidate=version==='v16.2';
            if(candidate)version='v16.1';""",
                ),
                ("version==='v16.1' && meta.collect ?", "candidate && meta.collect ?"),
                (
                    "temperature:meta.temperature,weights:",
                    "temperature:candidate?meta.temperature:"
                    + str(PARENT["temperature"])
                    + ",weights:candidate?"
                    + json.dumps(model["motion"])
                    + ":",
                ),
                ("{weights,record,random}", "{weights,record,random:undefined}"),
            ],
        )
    return engine


def matches(escape, training):
    if training:
        return [(CONTROL, CANDIDATE)]
    pairs = list(product(ARMS, RIVALS))
    return pairs + ([(a, CANDIDATE) for a in RIVALS] if escape else [])


def stream(seed, side, trial):
    return random.Random((seed * 2 + side) * DRAWS + trial).getrandbits(32)


def expand(games, escape, training, model):
    if not training and "temps" not in model:
        return _original_expand(games, escape, False, model)
    if not escape:
        raise ValueError("Only hunters train")
    out = []
    for i, temp in enumerate(model.get("temps", [1] * DRAWS)):
        for game in _original_expand(games, True, True, model):
            meta = game["mixed"]["meta"]
            meta.update(
                collect=training,
                temperature=temp,
                trial=i,
                stream=stream(game["seed"], game["side"], i),
            )
            out.append(game)
    return out


def run(blocks, model, training=False):
    if model["attack"] != PARENT["attack"]:
        raise ValueError("Attack weights changed")
    # Scope the adapter to this invocation. Both workers use identical fixtures.
    with patch.multiple(
        prior, stage=stage, expand=expand, matches=matches, RIVALS=RIVALS
    ):
        return prior.run(blocks, model, training)


def pursuit(start, n, level):
    return base.schedule(start, n, level)[2:4]


def schedule(i):
    return pursuit(3701000000 + i * 10000, 24, 22 if i % 2 else 30)


DEVELOPMENT = pursuit(3702000000, 16, 22) + pursuit(3702010000, 16, 30)
TEMPERATURES = (0.3, 0.55, 1.0)
