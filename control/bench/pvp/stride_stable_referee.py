"""Fresh holdout for the pruned Stride continuation, using the same gates."""

import gzip
import json

import stride_next_referee as parent
from stride_referee import (
    FIRST,
    ROOT,
    SECOND,
    Release,
    browser,
    duel_inputs,
    read,
    shared,
)

OUT = ROOT / "stride-stable-referee"
MODEL = ROOT / "stride-stable/model.json"
RELEASE = Release(
    MODEL,
    OUT,
    4_130_000_000,
    "64020f2bb58826bd44c451d961f331253e7a021fa588ba0ed4c9631beb3ad32d",
    "db130208ecd5cad39ad594c14b8a63665b376c6673f4db13aefe683adc0939f4",
)
DEVELOPMENT = range(4_135_000_000, 4_140_000_000)
EARLIER = FIRST, SECOND, parent.previous.RELEASE, parent.RELEASE


def audit():
    parent.audit_release(RELEASE, DEVELOPMENT, EARLIER)


def historical_failures():
    timeouts = read(parent.STUDY.out / "timeouts.json")
    seeds = parent.historical_failures().union(r["seed"] for r in timeouts)
    for path in parent.MODEL.parent.glob("*.json.gz"):
        with gzip.open(path) as stream:
            seeds.update(r["seed"] for r in json.load(stream) if r["timeout"])
    return seeds


def frozen():
    return parent.load_candidate(RELEASE, DEVELOPMENT, historical_failures(), parent)


def fixtures(first):
    return duel_inputs(first, RELEASE)


STUDY = shared.Study(
    RELEASE.browser, frozen, fixtures, OUT / "browser", browser.movement
)
PROTOCOL = parent.Protocol(RELEASE, STUDY, parent.RELEASE.sha256, "STRIDE_STABLE")


def verify():
    return parent.verify(PROTOCOL)


if __name__ == "__main__":
    audit()
    parent.main(PROTOCOL)
