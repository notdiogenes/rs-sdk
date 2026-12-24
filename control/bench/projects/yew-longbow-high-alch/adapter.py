"""End-to-end disposable-account fixtures for the requested bankstanding run."""
import json

from suite import require

MELEE = dict.fromkeys(("Attack", "Strength", "Defence", "Hitpoints"), 99)
SCRIPT = "control/tasks/high-alch-yew-longbows.ts"
AUDIT = "[rs-activity-audit] "
BOW, NATURE, COINS, UNSTRUNG, STAFF = 855, 561, 995, 66, 1387


def count(items, item_id):
    return sum(row["count"] for row in items if row["id"] == item_id)


def xp(state):
    return next(skill["experience"] for skill in state["skills"] if skill["name"] == "Magic")


def events(game, log):
    return [json.loads(line[len(AUDIT):]) for line in (game.directory / log).read_text().splitlines()
            if line.startswith(AUDIT)]


def seed_config(case):
    require(case["steps"] == ["completion"], "Only the requested full-activity cases are wired")
    fixture = case["fixture"]
    return {
        "position": {"x": 3185, "z": 3436, "level": 0},
        "skills": {**MELEE, "Magic": 55},
        "inventory": [{"id": COINS, "count": 1}, {"id": UNSTRUNG, "count": 1}],
        "equipment": [{"id": STAFF, "count": 1, "slot": 3}],
        "bank": [{"id": BOW, "count": fixture["bows"]}, {"id": NATURE, "count": fixture["nature"]}],
    }


def exercise(game, case, initial):
    require({s["name"]: s["baseLevel"] for s in initial["skills"] if s["name"] in MELEE} == MELEE,
            "Expected maxed melee base levels at login")
    require(count(initial["equipment"], STAFF) == 1, "Expected equipped fire staff")
    require(count(initial["inventory"], UNSTRUNG) == 1 and count(initial["inventory"], COINS) == 1,
            "Expected protected starting inventory")
    fixture = case["fixture"]
    bows, nature = fixture["bows"], fixture["nature"]
    expected = min(bows, nature)
    require(game.start_script(SCRIPT).wait() == 0, "Controller exited unsuccessfully; see task.log")
    trace = events(game, "task.log")
    bank = next(e for e in trace if e["name"] == "alch-bank-stock")
    require((bank["totalBows"], bank["totalNature"]) == (bows, nature), "Wrong observed starting totals")
    casts = []
    before = None
    for e in trace:
        if e["name"] == "alch-cast":
            before = e
        elif e["name"] == "alch-cast-confirmed":
            require(before is not None and e["bows"] == before["bows"] - 1 and
                    e["nature"] == before["nature"] - 1 and e["coins"] > before["coins"] and
                    e["magicXp"] > before["magicXp"] and e["casts"] == len(casts) + 1,
                    "Cast lacks exact verified input consumption and coin/XP gains")
            casts.append(e)
            before = None
    withdrawals = [e["withdrawn"] for e in trace if e["name"] == "alch-withdraw" and e["itemId"] == BOW]
    require(len(casts) == expected and len(withdrawals) >= 3 and sum(withdrawals) == expected,
            f"Expected {expected} casts across >=3 withdrawals; observed {len(casts)} and {withdrawals}")
    finish = next(e for e in reversed(trace) if e["name"] == "alch-complete")
    proof = next(e for e in reversed(trace) if e["name"] == "alch-supplies-exhausted")
    remaining = (bows - expected, nature - expected)
    depleted = BOW if remaining[0] == 0 else NATURE
    require((finish["totalBows"], finish["totalNature"]) == remaining and
            proof["itemId"] == depleted and proof["banked"] == proof["carried"] == 0,
            "Expected verified depletion across bank and inventory")
    live = game.state()
    require(live and not live["bank"]["isOpen"] and count(live["inventory"], UNSTRUNG) == 1 and
            count(live["inventory"], COINS) > count(initial["inventory"], COINS) and xp(live) > xp(initial),
            "Expected bank closed, protected bow preserved and coin/XP gain")
    evidence = {"casts": len(casts), "bowWithdrawals": withdrawals, "remainingBows": remaining[0],
                "remainingNature": remaining[1], "depletedItem": depleted, "proof": proof,
                "coinDelta": count(live["inventory"], COINS) - count(initial["inventory"], COINS),
                "magicXpDelta": xp(live) - xp(initial)}
    return {"outcome": "pass", "checks": {"handoff-1": evidence, "multi-inventory": withdrawals,
            "per-cast-effects": len(casts), "depletion-proof": proof, "protected-stock": 1},
            "faults": {},
            "handoffs": [{"step": "completion", "tick": finish["tick"], "evidence": evidence}]}


def verify_reload(game, case, live, reloaded):
    item_ids = (BOW, NATURE, COINS, UNSTRUNG)
    require(all(count(reloaded["inventory"], i) == count(live["inventory"], i) for i in item_ids)
            and xp(reloaded) == xp(live) and count(reloaded["equipment"], STAFF) == 1,
            "Saved/reloaded carried items, staff or XP differ")
    require(game.start_script(SCRIPT, log="completed-rerun.log").wait() == 0,
            "Completed-account rerun failed")
    trace = events(game, "completed-rerun.log")
    finish = next(e for e in reversed(trace) if e["name"] == "alch-complete")
    proof = next(e for e in reversed(trace) if e["name"] == "alch-supplies-exhausted")
    fixture = case["fixture"]
    expected = min(fixture["bows"], fixture["nature"])
    remaining = (fixture["bows"] - expected, fixture["nature"] - expected)
    require((finish["totalBows"], finish["totalNature"]) == remaining and finish["casts"] == 0
            and proof["banked"] == proof["carried"] == 0
            and not any(e["name"] == "alch-cast" for e in trace),
            "Completed-account rerun must observe the same saved bank totals and dispatch zero casts")
    return {"saved-checkpoint": {"remainingBows": remaining[0], "remainingNature": remaining[1]},
            "completed-noop": finish}
