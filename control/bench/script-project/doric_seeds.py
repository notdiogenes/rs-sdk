"""Select and verify Doric mining behaviors with the local seed coverage bench."""

import argparse
from collections import Counter
import json
from pathlib import Path
import subprocess
import sys

from doric_fixture import mining_fixture, verify_all
from doric_mining import GEMS, ITEMS, NEEDED
from seed_coverage import explore, summarize, verify_diagnostic
from suite import ROOT, load, load_suite, plan, require, write

HERE = Path(__file__).resolve().parent
ROCKS = {rock: item for item, (_, _, ids) in ITEMS.items() for rock in ids}
CASE = "mine-440"
COHORT = "end-to-end"


def screen(manifest, count, clean, competition, bun):
    # Use the actual planner. The campaign seed and the world seed are different.
    candidates = []
    for seed in range(1, count + 1):
        case, = plan(manifest, COHORT, seed, only=CASE)
        candidates.append((seed, case["seed"]))
    anchor, = [e["tick"] for e in clean if e["kind"] == "anchor"]
    rolls = []
    for e in clean:
        if e["kind"] == "mining" and e["roll"] == "bonus":
            # STAT_RANDOM at the entry level (41). Levels and draw order can
            # change while mining, so these are hints, never coverage evidence.
            low, high = (96, 350) if ROCKS[e["rock"]] == 440 else (128, 400)
            threshold = low * 58 // 98 + high * 40 // 98 + 1
            rolls.append(dict(tick=e["tick"] - anchor, index=e["index"], threshold=threshold))
    targets = sorted({e["index"] for e in competition if e["kind"] == "competition-roll"
                      and e["rock"] in ROCKS and e["target"]})
    require(rolls, "Missing calibration draws")
    payload = dict(candidates=candidates, rolls=rolls, targets=targets)
    raw = subprocess.check_output([bun, HERE / "mining-screen.mjs"], input=json.dumps(payload), text=True)
    return [dict(seed=s, fixture=candidates[s - 1][1], world=w, gems=g, misses=m, losses=c)
            for s, w, g, m, c in json.loads(raw)]


BEHAVIORS = {
    "delivery": "Mined all three requirements, delivered and verified the saved rewards",
    "first-pass": "All twelve mining rolls succeeded without a bonus or target loss",
    "retry": "A failed ore roll followed by success on the same rock",
    "multiple-retries": "At least two consecutive failed rolls on one rock before success",
    "gem": "A mined uncut gem remained in the saved and reloaded bag",
    "reclaimed": "Mining succeeded on the same rock after competition depleted the active target",
    "reselected": "Mining succeeded on another rock of the same material after active target loss",
}


def behaviors(events, handoff, saved):
    """Only count locally observed effects, never forecasts or nearby resource counts."""
    evidence = {"delivery": handoff["tick"]}
    ore = [e for e in events if e["kind"] == "mining" and e["roll"] == "ore"]
    winners = Counter(ROCKS[e["rock"]] for e in ore if e["result"] == 1)
    require(winners == NEEDED, "Missing or unexpected successful mining rolls")
    attempts = []
    for e in ore:
        if attempts and tile(attempts[-1]) != tile(e):
            attempts.clear()
        if not e["result"]:
            attempts.append(e)
        elif attempts:
            retry = dict(rock=e["rock"], misses=[a["tick"] for a in attempts], success=e["tick"])
            evidence["retry"] = retry
            if len(attempts) >= 2:
                evidence["multiple-retries"] = retry
            attempts.clear()
    bonus = handoff["evidence"]["gems"]
    require(saved["gems"] == bonus and set(map(int, bonus)) <= set(GEMS), "Gem mismatch at reload")
    if bonus:
        evidence["gem"] = bonus
    losses = [e for e in events if e["kind"] == "competition-roll" and e["target"] and e["depleted"]
              and e["rock"] in ROCKS]
    for loss in losses:
        recovery = next((e for e in ore if e["tick"] > loss["tick"] and e["result"]
                         and ROCKS[e["rock"]] == ROCKS[loss["rock"]]), None)
        if recovery:
            key = "reclaimed" if tile(recovery) == tile(loss) else "reselected"
            evidence[key] = dict(lost=tile(loss), mined=tile(recovery), tick=loss["tick"], success=recovery["tick"])
    if not losses and len(ore) == sum(NEEDED.values()) and not any(e.get("roll") == "gem" for e in events):
        evidence["first-pass"] = len(ore)
    return evidence


def tile(e):
    return [e["x"], e["z"]]


PRIORITIES = [
    ({"gem"}, ("gems", "misses"), []),
    ({"reclaimed", "reselected"}, ("losses", "gems", "misses"), ["compete"]),
    ({"multiple-retries"}, ("misses", "gems"), []),
]


def trial_id(seed, faults):
    return str(seed) + "".join("-" + fault for fault in faults)


def observe(directory, manifest, seed, faults):
    key = trial_id(seed, faults)
    path = directory / key
    case, = plan(manifest, COHORT, seed, only=CASE)
    receipt = load(path / ("001-" + CASE) / "receipt.json")
    summary = load(path / "summary.json")
    require(receipt["campaignSeed"] == seed and receipt["case"] == case and receipt["faults"] == faults,
            "Receipt does not match request")
    trial = dict(id=key, seed=seed, fixture=case["seed"], faults=faults, outcome=receipt["outcome"],
                 gate=summary["gate"], freshGatePasses=summary["freshGatePasses"], elapsedMs=receipt["elapsedMs"])
    if receipt["outcome"] != "pass":
        return trial
    verify_diagnostic(receipt, summary, case, faults)
    verify_all(manifest, receipt["observation"], seed)
    events = receipt["simulation"]["events"]
    handoff, = receipt["observation"]["handoffs"]
    saved = receipt["reloadChecks"]["saved-checkpoint"]
    require(saved["bag"] == {"1275": 1, "995": 180, **handoff["evidence"]["gems"]}, "Unexpected saved inventory")
    trial.update(evidence=behaviors(events, handoff, saved), checkpoint=saved,
                 failedRolls=sum(e.get("roll") == "ore" and e["result"] == 0 for e in events),
                 checkpointSaveSha256=receipt["checkpointSaveSha256"])
    return trial


def report(ranking, trials):
    result = summarize(BEHAVIORS, trials, ["101"])
    by_seed = {r["seed"]: r for r in ranking}
    for t in trials:
        if t["seed"] in by_seed:
            row = by_seed[t["seed"]]
            require(row["fixture"] == t["fixture"], "Screen and live seed differ")
            t["predicted"] = {k: row[k] for k in ("gems", "misses", "losses")}
    return dict(screened=len(ranking), distinctWorlds=len({r["world"] for r in ranking}),
                ran=len(trials), distinctSeeds=len({r["seed"] for r in trials}),
                registry=BEHAVIORS, trials=trials, **result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--engine", required=True, type=Path)
    parser.add_argument("--bun", default="bun")
    parser.add_argument("--screen", type=int, default=32768)
    parser.add_argument("--budget", type=int, default=14, help="live runs including both calibration seeds")
    parser.add_argument("--replay", type=Path, help="rerun retained cases and verify their individual behaviors")
    args = parser.parse_args()
    out = args.output.resolve()
    require(args.replay or (102 <= args.screen and 2 <= args.budget <= args.screen), "Invalid screen or budget")
    out.mkdir(mode=0o700, parents=True)
    suite = mining_fixture(out)
    manifest = load_suite(suite)

    def run(seed, faults):
        require(type(seed) is int and faults in ([], ["compete"]), "Invalid mining replay")
        key = trial_id(seed, faults)
        cmd = [sys.executable, HERE / "main.py", "run", suite, COHORT, out / key,
               "--engine", args.engine.resolve(), "--bun", args.bun, "--lockstep",
               "--case", CASE, "--seed", str(seed)]
        if faults:
            cmd.extend(["--chaos", ",".join(faults)])
        with (out / (key + ".log")).open("x") as log:
            proc = subprocess.run(cmd, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT)
        trial = observe(out, manifest, seed, faults)
        require((proc.returncode == 0) == (trial["outcome"] == "pass"), f"Invalid exit for {key}")
        print(key, trial["outcome"], sorted(trial.get("evidence", {})), flush=True)
        return trial

    missing = {}
    if args.replay:
        saved = load(args.replay)
        previously = {t["id"]: t for t in saved["trials"]}
        ranking, trials = [], []
        for key in saved["keep"]:
            old = previously[key]
            trial = run(old["seed"], old["faults"])
            trials.append(trial)
            lost = old.get("evidence", {}).keys() - trial.get("evidence", {}).keys()
            if lost:
                missing[key] = sorted(lost)
    else:
        trials = [run(101, []), run(102, ["compete"])]
        require(all(t["outcome"] == "pass" for t in trials), "Calibration failed, inspect the private receipts")
        events = [load(out / t["id"] / "001-mine-440/receipt.json")["simulation"]["events"] for t in trials]
        ranking = screen(manifest, args.screen, *events, args.bun)
        write(out / "rankings.json", ranking)
        explore(ranking, trials, PRIORITIES, args.budget, run)
    result = report(ranking, trials)
    result["missedOnReplay"] = missing
    write(out / "seed-coverage.json", result)
    print(json.dumps({k: v for k, v in result.items() if k not in ("registry", "trials")}))
    return int(bool(missing or result["failures"]))


if __name__ == "__main__":
    sys.exit(main())
