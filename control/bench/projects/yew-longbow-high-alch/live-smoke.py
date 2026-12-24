"""Play the regular controller on a fresh, isolated game and verify stock depletion."""
import json
from pathlib import Path
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
from local_game import LocalGame

MELEE = dict.fromkeys(("Attack", "Strength", "Defence", "Hitpoints"), 99)
BOWS = 60
NATURE = 65
ENTRY = "control/tasks/high-alch-yew-longbows.ts"
AUDIT = "[rs-activity-audit] "

def count(items, item):
    return sum(x["count"] for x in items if x["id"] == item)

def magic(state):
    return next(x["experience"] for x in state["skills"] if x["name"] == "Magic")

def events(directory):
    return [json.loads(line[len(AUDIT):]) for line in (directory / "task.log").read_text().splitlines()
            if line.startswith(AUDIT)]

def main(output):
    output.mkdir(parents=True, exist_ok=False)
    work = Path(tempfile.mkdtemp(prefix="yew-alch-live-"))
    try:
        game = LocalGame(ROOT, ROOT, shutil.which("bun"), work, None, "alchsmoke")
        config = {"position": {"x": 3185, "z": 3436, "level": 0},
                  "skills": {**MELEE, "Magic": 55},
                  "inventory": [{"id": 995, "count": 1}, {"id": 66, "count": 1}],
                  "equipment": [{"id": 1387, "count": 1, "slot": 3}],
                  "bank": [{"id": 855, "count": BOWS}, {"id": 561, "count": NATURE}]}
        with game.started(config) as initial:
            assert {s["name"]: s["baseLevel"] for s in initial["skills"] if s["name"] in MELEE} == MELEE
            assert count(initial["equipment"], 1387) == 1
            task = game.start_script(ENTRY)
            assert task.wait() == 0, "Controller exited unsuccessfully"
            log = events(work)
            (output / "audit.json").write_text(json.dumps(log, indent=2))
            casts = [e for e in log if e["name"] == "alch-cast-confirmed"]
            withdrawals = [e for e in log if e["name"] == "alch-withdraw" and e["itemId"] == 855]
            banks = [e for e in log if e["name"] == "alch-bank-stock"]
            finish = [e for e in log if e["name"] == "alch-complete"][-1]
            assert banks[0]["totalBows"] == BOWS and banks[0]["totalNature"] == NATURE
            assert len(casts) == BOWS and len(withdrawals) >= 3, (len(casts), len(withdrawals))
            assert finish["totalBows"] == 0 and finish["totalNature"] == 5
            assert finish["reason"] == "yew-longbows-depleted"
            live = game.wait_for_state(lambda s: not s["bank"]["isOpen"] and count(s["inventory"], 855) == 0)
            assert count(live["inventory"], 561) == 5
            assert count(live["inventory"], 66) == 1
            assert count(live["inventory"], 995) > count(initial["inventory"], 995)
            assert magic(live) > magic(initial)
            reloaded = game.reload()
            assert all(count(reloaded["inventory"], i) == count(live["inventory"], i) for i in (66, 855, 561, 995))
            assert magic(reloaded) == magic(live)
            receipt = {"account": game.account, "gameVersion": game.version, "fixture": config,
                       "startTick": initial["tick"], "finishTick": live["tick"],
                       "casts": len(casts), "bowWithdrawals": [e["withdrawn"] for e in withdrawals],
                       "coinDelta": count(live["inventory"], 995) - count(initial["inventory"], 995),
                       "magicXpDelta": magic(live) - magic(initial),
                       "remainingBows": finish["totalBows"], "remainingNature": finish["totalNature"],
                       "savedReloadVerified": True}
            (output / "receipt.json").write_text(json.dumps(receipt, indent=2))
            print(json.dumps(receipt, indent=2), flush=True)
    finally:
        # Only publish structured gameplay evidence, never credentials, saves or raw logs.
        if (work / "task.log").exists():
            try:
                log = events(work)
                (output / "audit.json").write_text(json.dumps(log, indent=2))
                if not (output / "receipt.json").exists():
                    print(json.dumps(log[-12:], indent=2), flush=True)
            except Exception:
                pass
        shutil.rmtree(work)

if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
