"""Check full, empty seed-216 outcomes independently of issue and release status."""
import argparse
import json
from pathlib import Path
import re
import runpy

HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE / "dt-empty.py"))
BENCH = DRIVER["BENCH"]


def verify(quest, receipt):
    def require(condition, reason):
        if not condition:
            raise ValueError(reason)

    journal, points, stocked = BENCH["CASES"][quest]
    skills, flags = DRIVER["ENTRIES"][quest]
    required = dict(position=stocked["position"], skills={**BENCH["MELEE"], **skills},
                    inventory=[], bank=[], equipment=[], varps={str(k): v for k, v in flags.items()})
    require(receipt["quest"] == quest and receipt["journal"] == journal, "wrong quest or journal")
    require(receipt["seed"] == 216 and receipt["fixture"] == required, "incorrect empty start or entry state")
    require(receipt["gate"] == "simulation" and receipt["freshGatePasses"] == 0, "unexpected qualification claim")
    require(receipt["status"] == "PASS" and receipt["exit"] == 0, "unsuccessful controller exit")
    initial = receipt["initial"]
    require(initial["journal"] == "not-started", "already started")
    if quest == "priest-in-peril":
        require(initial["runeMysteries"] == "not-started", "essence mine pre-unlocked")
        points += 1
    require(receipt["expectedPoints"] == points, "wrong point target")
    for stage in ("finish", "reload"):
        state = receipt[stage]
        require(state["journal"] == "complete" and state["points"] == initial["points"] + points,
                stage + " journal or points")
        require(state["dialog"] is False and state["modal"] is False, stage + " open interface")
        if quest == "priest-in-peril":
            require(state["runeMysteries"] == "complete" and state["wolfbane"] == 1
                    and state["landing"][2] == 0 and state["landing"][1] < 6400, stage + " missing exit or reward")
        if quest == "waterfall-quest":
            require(state["landing"] == [2527, 3413, 0] and state["rewards"] == {"1601": 2, "2357": 2, "299": 40},
                    stage + " missing exit or rewards")
    require(re.fullmatch("[0-9a-f]{64}", receipt["auditSha256"]), "missing audit hash")
    for path in ("control/bench/dt-empty.py", "control/tasks/quests/" + quest + ".ts",
                 "control/tasks/item-providers.ts", "sdk/item-requirements.ts"):
        require(re.fullmatch("[0-9a-f]{64}", receipt["inputs"][path]), "missing launch hash for " + path)
    return receipt["finish"]["tick"], points


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=HERE / "evidence/dt/empty")
    args = parser.parse_args()
    passed = 0
    for quest in DRIVER["ENTRIES"]:
        path = args.directory / (quest + "-shared.json")
        try:
            tick, points = verify(quest, json.loads(path.read_text()))
        except FileNotFoundError:
            print(quest, "pending", path.name)
        except (KeyError, TypeError, ValueError, IndexError, OSError) as error:
            print(quest, "incomplete", error)
        else:
            print(quest, "completed and reloaded", "tick", tick, "points gained", points)
            passed += 1
    print(f'{passed}/{len(DRIVER["ENTRIES"])} empty simulations. No qualification credit.')
    return int(passed != len(DRIVER["ENTRIES"]))


if __name__ == "__main__":
    raise SystemExit(main())
