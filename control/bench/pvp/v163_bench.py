"""Separate runner and hunter policies, with a fixed opponent per training opening."""

from itertools import product
from unittest.mock import patch
import json
import v161_bench as prior
import v162_bench as prev
from v161_bench import ROOT, parity, bench, base

OUT = ROOT / "v163"
CANDIDATE = "v16.3"
CONTROL = "v16.2"
PARENT = parity.read(prev.OUT / "model.json")
ROLES = ("escape", "pursuit")
RIVALS = ("v16.1", CONTROL)
ARMS = ("v15.3", "v16", *RIVALS, CANDIDATE)
ROUNDS = 6
DRAWS = 3


def initial():
    return {
        role: dict(attack=PARENT["attack"], motion=PARENT["motion"]) for role in ROLES
    }


def stage(root, model):
    engine = prev._original_stage(root, prev.PARENT)
    for p in (root / parity.LOCK / "mixed-fixture.ts", root / parity.DUEL):
        bench.edit(
            p,
            [
                (
                    "function options(version,meta,own,watch){",
                    "function options(version,meta,own,watch){ const learned="
                    + json.dumps(model["roles"])
                    + "; const parent="
                    + json.dumps(PARENT)
                    + """;
            const candidate=version==='v16.3';
            const branch=candidate?learned[own && meta.escape?'escape':'pursuit']:version==='v16.2'?parent:undefined;
            if(branch)version='v16.1';""",
                ),
                ("version==='v16.1' && meta.collect ?", "candidate && meta.collect ?"),
                (
                    "temperature:meta.temperature,weights:",
                    "temperature:branch?1:0.3,weights:branch?.motion??",
                ),
                (
                    "{weights,record,random}",
                    "{weights:branch?.attack??weights,record,random}",
                ),
            ],
        )
    return engine


def matches(escape, training):
    if training:
        return [(CANDIDATE, CONTROL), (CONTROL, CANDIDATE)]
    pairs = list(product(ARMS, RIVALS))
    if escape:
        pairs.extend((a, b) for a in RIVALS for b in ARMS if b not in RIVALS)
    return pairs


def expand(games, escape, training, model):
    out = []
    if training and not escape:
        raise ValueError("Expected runner and hunter")
    for i in range(DRAWS if training else 1):
        for game in prev._original_expand(games, escape, training, model):
            meta = game.get("mixed", game)["meta"]
            meta.update(
                escape=escape,
                trial=i,
                stream=prev.stream(game["seed"], game["side"], i),
            )
            out.append(game)
    return out


def run(blocks, roles, training=False):
    with patch.multiple(
        prior, stage=stage, expand=expand, matches=matches, RIVALS=RIVALS
    ):
        return prior.run(blocks, dict(roles=roles, temperature=1.0), training)


def schedule(i):
    return prev.pursuit(3721000000 + i * 10000, 12, 22 if i % 2 else 30)
