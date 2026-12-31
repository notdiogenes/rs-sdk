"""Reconstruct server eligibility independently, after learning and scoring."""

from collections import Counter, defaultdict

CLEAR = 11


def trace(window, seat):
    if not window or set(window) - set("01234567") or seat not in (0, 1):
        raise ValueError("Malformed server trace")
    combat = False
    gap = best_gap = clear = peak = locked_ticks = relocations = relocks = 0
    first_gap = first_clear = eligible = None
    for tick, char in enumerate(window):
        code = int(char)
        locked = bool(code & (1 << seat))
        combat |= locked
        separated = combat and bool(code & 4)
        gap = gap + 1 if separated else 0
        best_gap = max(gap, best_gap)
        if separated and first_gap is None:
            first_gap = tick
        if separated and locked:
            locked_ticks += 1
        if separated and not locked:
            clear += 1
            peak = max(peak, clear)
            if first_clear is None:
                first_clear = tick
            if clear == CLEAR and eligible is None:
                eligible = tick
        else:
            if clear:
                if locked:
                    relocks += 1
                else:
                    relocations += 1
            clear = 0
    stage = (
        "eligible"
        if eligible is not None
        else "interrupted"
        if peak
        else "lockedOnly"
        if best_gap
        else "noGap"
        if combat
        else "noLock"
    )
    return {
        "stage": stage,
        "peak": peak,
        "bestGap": best_gap,
        "firstGap": first_gap,
        "firstClear": first_clear,
        "eligible": eligible,
        "lockedTicks": locked_ticks,
        "relocks": relocks,
        "gapLosses": relocations,
    }


def classify(r):
    window, seat = r["window"], r["side"]
    if len(window) != r["ticks"] + 1:
        raise ValueError("Missing tick")
    own = trace(window, seat)
    auto = "step" in r or r.get("trial") == "open"
    seats = [seat] if not auto else [0, 1]
    ready = []
    for i in seats:
        at = (own if i == seat else trace(window, i))["eligible"]
        if at is not None:
            if at != r["ticks"]:
                raise ValueError("Late disconnect")
            ready.append(i)
    proof = (
        {"seat": ready[0], "combatLocked": True, "clearTicks": CLEAR, "accepted": True}
        if ready
        else None
    )
    if (
        r["proof"] != proof
        or r["clearSeats"] != (ready if auto else [])
        or (r.get("terminal", r.get("result")) == "logout") != bool(ready)
    ):
        raise ValueError("Logout proof mismatch")
    return dict(
        own,
        mutual=len(ready) == 2,
        personal=ready == [seat],
        opponentOnly=ready == [1 - seat],
    )


def profile(rows):
    return dict(
        starts=len(rows),
        stages=Counter(r["stage"] for r in rows),
        peaks=Counter(r["peak"] for r in rows),
        sustainedGap=sum(r["bestGap"] >= CLEAR for r in rows),
        shortDespiteLongGap=sum(
            r["bestGap"] >= CLEAR and r["peak"] < CLEAR for r in rows
        ),
        **{
            k: sum(r[k] for r in rows)
            for k in ("personal", "mutual", "opponentOnly", "gapLosses", "relocks")
        },
    )


def branches(rows):
    groups = defaultdict(list)
    for r in rows:
        groups[
            tuple(
                r[k]
                for k in (
                    "step",
                    "venue",
                    "kit",
                    "cell",
                    "depth",
                    "side",
                    "seed",
                    "rival",
                )
            )
        ].append(r)
    counts = Counter()
    negatives = []
    examples = []
    for block in groups.values():
        if sorted(r["branch"] for r in block) != list(range(8)):
            raise ValueError("Incomplete contrast")
        deaths = [r for r in block if r["ending"] in ("death", "double")]
        total = sum(r["reward"] for r in block)
        for r in block:
            if r["personal"]:
                others = [q for q in block if q["branch"] != r["branch"]]
                examples.append(
                    {
                        **{
                            k: r[k]
                            for k in (
                                "step",
                                "seed",
                                "side",
                                "kit",
                                "venue",
                                "rival",
                                "branch",
                                "depth",
                                "firstGap",
                                "firstClear",
                                "eligible",
                            )
                        },
                        "advantage": (8 * r["reward"] - total) / 7,
                        "otherEndings": Counter(
                            q["ending"] + "/" + q["terminal"] for q in others
                        ),
                        "otherStages": Counter(q["stage"] for q in others),
                    }
                )
        for label in ("personal", "mutual"):
            if any(r[label] for r in block):
                counts[label] += 1
                if deaths:
                    counts[label + "VsDeath"] += 1
                    if label == "personal":
                        negatives.extend(deaths)
    return dict(
        profile(rows),
        openings=len(groups),
        withEligibility=counts,
        soloBranches=examples,
        deathBranchesOppositePersonal=profile(negatives),
    )


def paired(rows, reference):
    def indexed(arm):
        subset = [r for r in rows if r["arm"] == arm]
        result = {
            (
                r["kit"],
                r["venue"],
                r["seed"],
                r["cell"],
                r["side"],
                r["gear"],
                tuple(r["start"]),
            ): r
            for r in subset
        }
        if not result or len(result) != len(subset):
            raise ValueError("Missing or duplicate arm")
        return result

    old, new = indexed(reference), indexed("step8")
    if old.keys() != new.keys():
        raise ValueError("Different openings")
    misses = [new[k] for k in old if old[k]["personal"] and not new[k]["personal"]]
    return {
        "pairs": len(old),
        "both": sum(old[k]["personal"] and new[k]["personal"] for k in old),
        "referenceOnly": profile(misses),
        "missEndings": Counter(r["ending"] for r in misses),
        "finalOnly": profile(
            [old[k] for k in old if new[k]["personal"] and not old[k]["personal"]]
        ),
    }


def analyze(training, rows):
    learn = [dict(r, **classify(r)) for r in training if r["cell"].startswith("escape")]
    audited = [
        dict(r, **classify(r)) for r in rows if r["role"] in ("escape", "wilderness")
    ]
    if len(learn) != 2048 or len(audited) != 3584:
        raise ValueError("Missing traces")
    standard = [r for r in audited if r["trial"] == "standard"]
    held = {}
    for r in audited:
        key = "/".join(
            (
                r["trial"],
                r["arm"],
                r["venue"],
                r["kit"],
                str(r.get("depth", "standard")),
            )
        )
        held.setdefault(key, []).append(r)
    return {
        "training": {
            k: branches([r for r in learn if (r["depth"] is None) == (k == "standard")])
            for k in ("standard", "short")
        },
        "standard": {
            arm: profile([r for r in standard if r["arm"] == arm])
            for arm in ("v14", "step0", "step8")
        },
        "paired": {arm: paired(standard, arm) for arm in ("v14", "step0")},
        "panels": {k: profile(g) for k, g in sorted(held.items())},
    }
