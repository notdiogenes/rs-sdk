"""Check full, empty seed-216 outcomes independently of issue and release status."""
import argparse
import json
from pathlib import Path
import re
import runpy

HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE / "dt-empty.py"))
BENCH = DRIVER["BENCH"]
REPEAT = runpy.run_path(str(HERE / "dt-repeat.py"))
SOURCES = {
    'death-plateau': 'death-twice.json',
    'troll-stronghold': 'troll-climb-partial.json',
    'tourist-trap': 'outage/tourist-rolls.json',
    'temple-of-ikov': 'outage/armadyl-loss.json',
    'waterfall-quest': 'waterfall-switch.json',
    'priest-in-peril': 'east/priest-pinned.json',
    'the-dig-site': 'east/dig-partial.json',
}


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
    # Older retained simulations recorded the seed but not this observation.
    # New empty replays record and independently check the actual save/live entry.
    if "observedEntry" in initial:
        entry = initial["observedEntry"]
        for key in ("inventory", "equipment", "bank", "liveInventory", "liveEquipment"):
            require(entry[key] == {}, "nonempty observed entry " + key)
        require(entry["hp"] == 99 and entry["tile"] == [required["position"][k] for k in ("x", "z", "level")],
                "unexpected observed entry health or tile")
        require(all(entry["levels"].get(k) == v for k, v in required["skills"].items())
                and all(v == required["skills"].get(k, 1) for k, v in entry["levels"].items()),
                "unexpected observed entry stats")
        require(re.fullmatch("[0-9a-f]{64}", entry["initialSaveSha256"]), "missing observed save hash")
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
        if quest == "death-plateau" and "observedEntry" in initial:
            require(state["rewards"] == {"3097": 1, "3104": 0, "3102": 0}, stage + " missing reward or documents")
        if quest == "waterfall-quest":
            require(state["landing"] == [2527, 3413, 0] and state["rewards"] == {"1601": 2, "2357": 2, "299": 40},
                    stage + " missing exit or rewards")
    require(re.fullmatch("[0-9a-f]{64}", receipt["auditSha256"]), "missing audit hash")
    for path in ("control/bench/dt-empty.py", "control/tasks/quests/" + quest + ".ts",
                 "control/tasks/item-providers.ts", "sdk/item-requirements.ts"):
        require(re.fullmatch("[0-9a-f]{64}", receipt["inputs"][path]), "missing launch hash for " + path)
    return receipt["finish"]["tick"], points


def verify_repeat(quest, receipt):
    journal = BENCH['CASES'][quest][0]
    if (receipt['quest'] != quest or receipt['journal'] != journal or receipt['base'] != BENCH['MELEE'] or
            receipt['gate'] != 'simulation' or receipt['freshGatePasses'] != 0 or receipt['seed'] != 216 or
            receipt['status'] != 'PASS' or receipt['exit'] != 0 or receipt['alreadyComplete'] is not True or
            not re.fullmatch('[0-9a-f]{64}', receipt['auditSha256'])):
        raise ValueError('Invalid completed-account replay')
    before = receipt['before']
    if before['journal'] != 'complete' or not before['xp']:
        raise ValueError('Missing saved journal or experience')
    for stage in ('sourceFinish', 'sourceReload', 'finish', 'reload'):
        state = receipt[stage]
        if state['journal'] != 'complete' or state['points'] != before['points']:
            raise ValueError(stage + ' journal or points')
        if stage.startswith('source'):
            if state['dialog'] or state['modal']:
                raise ValueError(stage + ' open interface')
        elif state['hp'] <= 0 or state['unchanged'] is not True or state['closed'] is not True:
            raise ValueError(stage + ' altered state, death or open interface')
    prior = json.loads((HERE / 'evidence/dt' / SOURCES[quest]).read_text())
    if (prior['status'] != 'PASS' or prior['journal'] != journal or prior['exit'] != 0 or
            receipt['sourceAuditSha256'] != prior['auditSha256'] or receipt['sourceFinish'] != prior['finish'] or
            receipt['sourceReload'] != prior['reload']):
        raise ValueError('completed save does not match the recorded source')
    for name, expected in REPEAT['inputs'](quest).items():
        if receipt['inputs'][name] != expected:
            raise ValueError('repeat input changed: ' + name)
    return receipt['finish']['tick'], 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path)
    parser.add_argument("--repeat", action="store_true", help="Check completed reruns and recorded input hashes")
    args = parser.parse_args()
    mode = "repeat/candidate" if args.repeat else "empty"
    directory = args.directory or HERE / "evidence/dt" / mode
    check = verify_repeat if args.repeat else verify
    passed = 0
    for quest in DRIVER["ENTRIES"]:
        path = directory / (quest + (".json" if args.repeat else "-shared.json"))
        try:
            tick, points = check(quest, json.loads(path.read_text()))
        except FileNotFoundError:
            print(quest, "pending", path.name)
        except (KeyError, TypeError, ValueError, IndexError, OSError) as error:
            print(quest, "incomplete", error)
        else:
            print(quest, "completed and reloaded", "tick", tick, "points gained", points)
            passed += 1
    print(f'{passed}/{len(DRIVER["ENTRIES"])} {mode} simulations. No qualification credit.')
    return int(passed != len(DRIVER["ENTRIES"]))


if __name__ == "__main__":
    raise SystemExit(main())
