#!/usr/bin/env python3
"""Compare the same local Doric delivery in both clocks. Every trial is diagnostic."""

import argparse
import json
from pathlib import Path
from statistics import median
import subprocess
import sys

from suite import ROOT, bootstrap, load, require, write

MELEE_SETUP = '''
MELEE = dict.fromkeys(("Attack", "Strength", "Defence", "Hitpoints"), 99)

def verify_melee(initial):
    assert {s["name"]: s["baseLevel"] for s in initial["skills"] if s["name"] in MELEE} == MELEE
'''


DORIC_ADAPTER = MELEE_SETUP + '''
import json
from collections import Counter

ORE = {434: 6, 436: 4, 440: 2}

def counts(state):
    return Counter({item_id: sum(item["count"] for item in state["inventory"] if item["id"] == item_id)
                    for item_id in ORE})

def loadout(case):
    return Counter(ORE) - Counter({440: 1}) if case["fixture"].get("bankIron") else Counter(ORE)

def seed_config(case):
    return {"skills": MELEE, "position": {"x": 2953, "z": 3451, "level": 0},
            "inventory": [{"id": item_id, "count": 1} for item_id, count in loadout(case).items() for _ in range(count)],
            "bank": [{"id": 440, "count": 1}] if case["fixture"].get("bankIron") else []}

def exercise(game, case, initial):
    verify_melee(initial)
    assert initial["questJournal"]["7336"] == "not-started"
    assert counts(initial) == loadout(case)
    task = game.start_script("control/tasks/quests/dorics-quest.ts")
    supervised = game.simulation and set(game.simulation["faults"]).intersection(("drop", "restart"))
    attached = game.supervise_once(task) if supervised else None
    if task.wait() != 0:
        raise RuntimeError("Doric controller failed, see task.log")
    observed = game.wait_for_state(lambda state: state.get("questJournal", {}).get("7336") == "complete")
    assert observed["questPoints"] - initial["questPoints"] == 1
    assert not +counts(observed)
    evidence = {"quest": "complete", "questPointsGained": 1, "oresConsumed": ORE}
    if supervised and any(e["kind"] in supervised and e.get("closed") for e in game.simulation_events()):
        prefix = "[rs-activity-audit] "
        rows = [json.loads(line[len(prefix):]) for line in (game.directory / "task.log").read_text().splitlines()
                if line.startswith(prefix)]
        resumed = [r for r in rows if r["name"] == "quest-resumed" and r["reason"] == "reattach"]
        assert attached and len(resumed) == 1 and len([r for r in rows if r["name"] == "doric-checkpoint"
                                                      and r["step"] == "resume"]) >= 2
        evidence["reattached"] = {"tick": attached["tick"], "journal": attached["questJournal"]["7336"]}
    if case["fixture"].get("bankIron"):
        prefix = "[rs-activity-audit] "
        rows = [json.loads(line[len(prefix):]) for line in (game.directory / "task.log").read_text().splitlines()
                if line.startswith(prefix)]
        assert any(row.get("name") == "quest-bank-loadout" and row.get("outcome") == "complete" and
                   any(item["name"] == "Iron ore" and item["carried"] == 2 for item in row["supplies"]) for row in rows)
        evidence["ironAfterBank"] = 2
    return {"outcome": "pass", "checks": {"handoff-1": evidence},
            "handoffs": [{"step": case["steps"][0], "tick": observed["tick"], "evidence": evidence}]}

def verify_reload(game, case, live, reloaded):
    assert reloaded["questJournal"]["7336"] == "complete"
    assert reloaded["questPoints"] == live["questPoints"]
    assert counts(reloaded) == counts(live)
    return {"saved-checkpoint": {"quest": "complete", "questPoints": reloaded["questPoints"]}}
'''


DORIC_SPEC = {
    "slug": "doric-smoke", "title": "Doric's Quest smoke", "kind": "quest",
    "goal": "Deliver Doric's ore and verify the reward.",
    "script": "control/tasks/quests/dorics-quest.ts", "sources": ["quest_doric.rs2"],
    "checksumFiles": ["control/tasks/quests/shared.ts", "sdk/runner.ts"],
    "checkpoints": [{"id": "deliver-ores", "kind": "journal", "entry": "Untouched journal and ore",
                     "effect": "Ore consumed and one quest point earned",
                     "resume": "Reload a completed journal", "next": []}],
}


def fixture(root, bank_iron=False):
    project = bootstrap(DORIC_SPEC, root)
    (project / "adapter.py").write_text(DORIC_ADAPTER)
    suite = project / "suite.json"
    spec = load(suite)
    cohort = spec["cohorts"]["end-to-end"]
    cohort["coverage"] = dict.fromkeys(cohort["coverage"], {"inapplicable": "Delivery timing control only"})
    cohort["cases"][0]["fixture"] = {"bankIron": bank_iron}
    write(suite, spec)
    return suite


def metrics(run):
    receipt = load(run / "001-clean/receipt.json")
    summary = load(run / "summary.json")
    coverage = load(run / "coverage.json")["cases"][0]
    require(receipt["outcome"] == "pass" and summary["gate"] in ("simulation", "replay")
            and summary["freshGatePasses"] == 0, "Comparison requires a successful diagnostic")
    prefix = "[rs-activity-audit] "
    audit = [json.loads(line[len(prefix):]) for line in (run / "001-clean/task.log").read_text().splitlines()
             if line.startswith(prefix)]
    start = next(event["tick"] for event in audit if event["name"] == "game-snapshot")
    finish = next(event for event in audit if event["name"] == "script-finish" and event["outcome"] == "complete")
    events = receipt.get("simulation", {}).get("events", [])
    return dict(mode=receipt["mode"], campaignSeed=receipt["campaignSeed"], fixtureSeed=receipt["case"]["seed"],
                scriptMs=finish["elapsedMs"], exerciseMs=receipt["exerciseMs"], fixtureMs=receipt["elapsedMs"],
                firstTick=start, finishTick=finish["state"]["tick"], gate=summary["gate"],
                freshGatePasses=summary["freshGatePasses"], game=receipt["gameVersion"],
                reward=receipt["observation"]["checks"]["handoff-1"], saved=receipt["reloadChecks"]["saved-checkpoint"],
                events=events, lateTicks=receipt.get("simulation", {}).get("lateTicks", []), disturbances=coverage["disturbances"])


def compare(args):
    root = args.output.resolve()
    root.mkdir(mode=0o700)
    suite = fixture(root, args.bank_iron)
    results = []
    identity = None
    simulation_inputs = {}
    for index, seed in enumerate(args.seeds):
        # Alternate first treatment to reduce build/cache order effects.
        order = ["realtime", "lockstep"][::(-1 if index % 2 else 1)]
        for mode in order + (["chaos"] if args.chaos else []):
            run = root / f"{index + 1:02}-{mode}"
            command = [sys.executable, Path(__file__).with_name("main.py"), "run", suite, "end-to-end", run,
                       "--engine", args.engine.resolve(), "--bun", args.bun, "--seed", str(seed)]
            command.append("--realtime" if mode == "realtime" else "--lockstep")
            if mode == "chaos":
                command.append("--chaos")
            subprocess.run(command, check=True, cwd=ROOT)
            row = metrics(run)
            summary = load(run / "summary.json")
            require(summary["mode"] == ("realtime" if mode == "realtime" else "lockstep"),
                    "Comparison ran on the wrong clock")
            current = {key: summary[key] for key in ("candidate", "engine", "candidateChecksums", "bun", "python")}
            current["suiteChecksums"] = {k: v for k, v in summary["suiteChecksums"].items()
                                         if not k.startswith("lockstep/")}
            for name, digest in summary["suiteChecksums"].items():
                if name.startswith("lockstep/"):
                    require(simulation_inputs.setdefault(name, digest) == digest, "Simulator changed between trials")
            if identity is None:
                identity = current
            require(identity == current, "Build or fixture changed between trials")
            if results:
                require(all(results[0][key] == row[key] for key in ("reward", "saved", "game")), "Outcomes differ")
            if mode != order[0]:
                require(results[-1]["fixtureSeed"] == row["fixtureSeed"], "Comparison fixture seeds differ")
            results.append(dict(trial=index + 1, treatment=mode, **row))
    fields = ("scriptMs", "exerciseMs", "fixtureMs")
    medians = {mode: {key: median(row[key] for row in results if row["treatment"] == mode) for key in fields}
               for mode in sorted({r["treatment"] for r in results})}
    ratios = {key: round(medians["realtime"][key] / medians["lockstep"][key], 3) for key in fields}
    write(root / "comparison.json", dict(bankIron=args.bank_iron, inputs=identity, simulationInputs=simulation_inputs,
                                         trials=results, medians=medians, speedup=ratios))
    print(json.dumps(dict(medians=medians, speedup=ratios)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new private directory outside the repo")
    parser.add_argument("--engine", type=Path, default=ROOT)
    parser.add_argument("--bun", default="bun")
    parser.add_argument("--seeds", type=int, nargs="+", default=[100, 101, 100])
    parser.add_argument("--bank-iron", action="store_true", help="leave one iron ore in the bank and verify resupply")
    parser.add_argument("--chaos", action="store_true", help="also run each delivery with all disturbances enabled")
    compare(parser.parse_args())
