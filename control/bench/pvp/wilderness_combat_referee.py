"""Score a frozen candidate on fresh starts. No training imports."""

from collections import Counter, defaultdict
from itertools import product
import numpy as np

# Integer hundredths. No survival bonus for allowing a runner to leave.
VALUE = dict(
    win=100, death=-100, double=-50, escape=35, mutual=0, opponentEscape=0, timeout=-20
)


def score(rows):
    outcomes = Counter(r["end"] for r in rows)
    total = sum(VALUE[k] * n for k, n in outcomes.items())
    return dict(
        games=len(rows),
        points=total,
        outcomes=dict(outcomes),
        changes=sum(r["changes"] for r in rows),
        returns=sum(r["returns"] for r in rows),
        intent=[sum(r["intent"][i] for r in rows) for i in range(3)],
    )


def matched(rows, opponents):
    table = defaultdict(dict)
    for row in rows:
        key = row["seed"], row["side"], row["rival"]
        if (
            key[2] not in opponents
            or row["trial"] not in (0, 1)
            or row["trial"] in table[key]
        ):
            raise ValueError("Unexpected paired start")
        table[key][row["trial"]] = row
    seeds = sorted({k[0] for k in table})
    if not seeds or set(table) != set(product(seeds, (0, 1), opponents)):
        raise ValueError("Missing matched starts")
    groups = {k: defaultdict(int) for k in ("level", "rival", "kit")}
    paired = defaultdict(int)
    for pair in table.values():
        if set(pair) != {0, 1}:
            raise ValueError("Missing candidate or control")
        base, test = pair[0], pair[1]
        if any(base[k] != test[k] for k in ("level", "kit", "opening", "loadout")):
            raise ValueError("Mismatched start")
        diff = VALUE[test["end"]] - VALUE[base["end"]]
        paired[test["seed"]] += diff
        for key in groups:
            groups[key][test[key]] += diff
    return paired, groups


def lower_bound(pairs, levels):
    # Resample whole seeds, keeping both seats and every rival together.
    rng = np.random.default_rng(17438)
    sums = np.zeros(4096)
    for level in (22, 30):
        group = [pairs[s] for s in sorted(pairs) if levels[s] == level]
        if len(group) < 2:
            raise ValueError("Missing depth panel")
        sums += rng.choice(group, (len(sums), len(group))).sum(axis=1)
    return float(np.quantile(sums, 0.0125))


def judge(rows, direct, opponents):
    paired, groups = matched(rows, opponents)
    levels = {r["seed"]: r["level"] for r in rows}
    lower = lower_bound(paired, levels)
    if set(paired) & {r["seed"] for r in direct}:
        raise ValueError("Overlapping direct panel")
    facing = []
    for r in direct:
        if r["rival"] != 1 - r["trial"]:
            raise ValueError("Unpaired direct contest")
        facing.append(dict(r, rival=0))
    duels, _ = matched(facing, [0])
    base, candidate = [score([r for r in rows if r["trial"] == i]) for i in (0, 1)]
    checks = dict(
        positivePairedLowerBound=lower > 0,
        noLevelLoss=min(groups["level"].values()) >= 0,
        noOpponentLoss=min(groups["rival"].values()) >= 0,
        noKitLoss=min(groups["kit"].values()) >= 0,
        headToHead=sum(duels.values()) > 0,
        noExtraTimeouts=candidate["outcomes"].get("timeout", 0)
        <= base["outcomes"].get("timeout", 0),
    )
    return dict(
        checks=checks,
        passed=all(checks.values()),
        baseline=base,
        candidate=candidate,
        lower=lower / len(paired) / 2 / len(opponents) / 100,
        delta={k: dict(v) for k, v in groups.items()},
        directDelta=sum(duels.values()),
        fights=len(rows) + len(direct),
    )
