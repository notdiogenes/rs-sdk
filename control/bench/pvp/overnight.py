"""Equal-budget overnight continuation of the verified Study 020 monolith."""
from collections import Counter, defaultdict
from math import fsum
import monolith as m

KEY = "overnight"
ARMS = ["readiness", "mixed", "mixed-freeze"]
REPLICAS = 4
GENERATIONS = 64
INTERVAL = 8
SECONDS = 8 * 3600
GOALS = dict(practice=460800, validation=52224, referee=9216)
# v15 scores hold spells in row 4. Only the first-decision feature changes.
HOLD = 4 * 33 + 32


def schedule(number, rep):
    if type(number) is not int or not 1 <= number <= 999 or rep not in range(REPLICAS):
        raise ValueError("Invalid overnight reservation")
    start = 3850000000 + number * 80000 + rep * 20000
    panels = []
    for i, g in enumerate(range(0, GENERATIONS+1, INTERVAL)):
        seed = start + 12000 + 800*i
        scale = 4 if g == GENERATIONS else 1
        panels.append(dict(generation=g, opening=seed, matched=seed+240, direct=seed+480,
                           encounters=40*scale, count=32*scale, duels=16*scale))
    return dict(training=[start+160*i for i in range(1, GENERATIONS+1)], panels=panels)


def prefer_freeze(parent):
    spec = parent["arch"]
    weights = list(spec["weights"])
    weights[HOLD] += 2.0
    return dict(parent, arch=dict(spec, weights=weights))


def select(rows, pool):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["actor"]].append(row)
    if set(grouped) != set(range(15)):
        raise ValueError("Missing proposal")
    for i, games in grouped.items():
        scenes = Counter(x["scene"]["kind"] for x in games if "scene" in x)
        if len(games) != 120 or scenes != {s: 24 if i < 5 else 12 for s in m.en.SCENES}:
            raise ValueError("Unbalanced overnight training")
    winners, results = [], {}
    for i, arm in enumerate(ARMS):
        totals = [round(fsum(m.rw.reward(row, "supplies") for row in grouped[j]), 12)
                  for j in range(5*i, 5*i+5)]
        slot = totals.index(max(totals))
        winner = pool[5*i+slot]
        winners.append(winner)
        games = grouped[5*i+slot]
        results[arm] = dict(slot=slot, totals=totals, policy=m.a.checkpoint_id(winner["arch"]),
                            opening=m.en.score([x for x in games if "scene" in x]),
                            combat=dict(Counter(x["end"] for x in games if "scene" not in x)))
    return winners, results


def train(panel, root, label, seed, current, origin, base, rep):
    if label.endswith("-01"):
        current = [*current[:2], prefer_freeze(current[2])]
    pool = [q for p in current for q in m.proposals(p, seed)]
    rows = []
    # All arms use identical pre-contact starts. Stagger the two remaining
    # panels between replicas to keep both workloads in the shared pool.
    order = ["control", "combat"] if rep % 2 else ["combat", "control"]
    for part in ["shared", *order]:
        if part == "combat":
            name = "round-night-combat-" + label
            games = panel("practice", name, seed+80, 30, 3, pool[5:]+[base],
                          [(j, 10) for j in range(10)])
            rows.extend(dict(x, actor=x["trial"]+5) for x in games)
        else:
            shared = part == "shared"
            name = "round-mono-" + part + "-" + label
            active = pool if shared else pool[:5]
            games = panel("practice", name, seed if shared else seed+40, 30,
                          3 if shared else 5, [origin]+active,
                          [(0, j+1) for j in range(len(active))], opening=True)
            rows.extend(games)
        m.w.finish(root/name, dict(games=len(games)))
    winners, selection = select(rows, pool)
    m.w.frozen(root/("round-mono-shared-"+label)/"winners.json", winners)
    return winners, dict(label=label, games=len(rows), selection=selection)


def leaders(checkpoints):
    """Index saved checkpoints for later review. Never feed holdouts into training."""
    best = {}
    for result in checkpoints:
        for i, arm in enumerate(ARMS, 1):
            data = result["opening"][arm]
            scores = {key: (v["kills"], v["n"]) for key,v in data.items()}
            for key in ("runner", "hunter", "scores"):
                b = result[key][i]
                scores[key] = (b["outcomes"].get("win", 0), b["games"])
            duel = result["direct"][arm]
            scores["direct"] = (duel["kills"], duel["games"])
            for key, (kills, games) in scores.items():
                table = best.setdefault(arm, {})
                old = table.get(key)
                if old is None or kills * old["games"] > old["kills"] * games:
                    table[key] = dict(label=result["label"], kills=kills, games=games,
                                      digest=result["digests"][i])
    return best
