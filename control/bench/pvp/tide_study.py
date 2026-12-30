"""One objective-conditioned candidate. All interventions are terminal outcomes."""

from pathlib import Path

from v14_study import CONTEXTS, RIVALS, f, outfit
from v14_study import schedule as original

__all__ = ["BASE", "CONTEXTS", "DIM", "RIVALS", "f", "schedule", "score", "stratum"]
BASE = Path(__file__).resolve().parent / "tide"
DIM = 167
STRATA = (
    "matched",
    "different",
    "disadvantaged",
    "advantaged",
    "unarmed",
    "depleted",
    "matched",
    "different",
)


def stratum(seed):
    return STRATA[seed % len(STRATA)]


def pair(seed):
    kind = stratum(seed)
    a = outfit(seed)
    b = outfit(seed, 1)
    if kind == "matched":
        return a, a
    if kind == "different":
        return a, b
    if kind in ("disadvantaged", "advantaged"):
        # Paired hardware with an explicit armor, supply and prayer disparity.
        strong = outfit(seed)
        strong["worn"].update({"4": 2503, "7": 2497})
        strong["pack"] = [
            s for s in strong["pack"] if s[0] not in (385, 2503, 2497)
        ] + [[385, 4]]
        strong["prayer"] = 70
        for slot in ("4", "7"):
            a["worn"].pop(slot, None)
        a["pack"] = [
            s for s in a["pack"] if s[0] not in (385, 2503, 2497, 3387, 4093)
        ] + [[385, 1]]
        a["prayer"] = 10
        return (strong, a) if kind == "advantaged" else (a, strong)
    if kind == "unarmed":
        a["worn"] = {}
        a["pack"] = [s for s in a["pack"] if s[0] == 385]
    else:
        a["pack"] = []
        a["prayer"] = 0
    return a, b


def schedule(cell, first, count, models, context, opponents=RIVALS):
    games, nets = original(cell, first, count, models, context, opponents)
    for g in games:
        m = g["mixed"]
        m["verifyEscape"] = cell.startswith("escape")
        if context != "anchor":
            m["defender"], m["attacker"] = pair(g["seed"])
        if context == "browser" and m["actor"] == "v14":
            m["session"]["allowRescue"] = False
    return games, nets


def score(r, escape, safety):
    me, foe = r["dead"][:: 1 - 2 * r["side"]]
    win = int(foe and not me)
    outcome = r["outcome"]
    survived = int(not me and outcome in ("ko", "exit", "logout"))
    away = int(
        outcome == "logout"
        or (outcome == "exit" and r["sample"]["frames"][-1][1] < 3520)
    )
    reward = (safety * survived + (100 - safety) * away) / 100 if escape else win
    return win, survived, away, reward
