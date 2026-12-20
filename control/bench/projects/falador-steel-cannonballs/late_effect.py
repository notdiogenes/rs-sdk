"""Replay one delayed-effect regression. No campaign credit or shared suite changes.

From a packed repo: python3 path/to/late_effect.py furnace-steel --output NEW_DIRECTORY
Use --candidate OTHER_CHECKOUT to compare a pinned controller against the same engine.
"""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path
import secrets
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
PROJECT = Path("control/bench/projects/falador-steel-cannonballs")
PROBES = ("furnace-steel", "furnace-cast", "deposit-steel", "deposit-cast")


def case_for(name):
    fault, product = name.split("-")
    bars = product == "steel"
    if fault == "furnace":
        inventory = {440: 2, 453: 4} if bars else {2353: 2, 4: 1}
        before, after = {}, {}
        bag = {440: 1, 453: 2, 2353: 1} if bars else {2353: 1, 2: 4, 4: 1}
        step, start = product, "furnace"
    else:
        inventory = {2353: 1} if bars else {2: 4, 946: 1}
        before = {440: 1, 453: 2} if bars else {2353: 1, 4: 1}
        bag, after = {}, {**before, **inventory}
        step, start = "deposit", "bank"
    fixture = dict(product="steel" if bars else "cannonballs", start=start, inventory=inventory,
                   bank=before, expected=[dict(bag=bag, bank=after)])
    if fault == "deposit":
        fixture["target"] = 2 if bars else 8
    return dict(id=name, fixture=fixture, steps=[step])


def require(ok, message):
    if not ok:
        raise ValueError(message)


def stock(data):
    return Counter({int(key): value for key, value in data.items()})


def verify_fault(case, journal, trace):
    fixture = case["fixture"]
    expected = fixture["expected"][0]
    original = stock(fixture["inventory"])
    require(journal and stock(journal[0]["bag"]) == original, "No original kit at dispatch")
    require(all(row["life"] == journal[0]["life"] and row["tile"] == journal[0]["tile"] for row in journal),
            "Player or tile changed during fault")
    actions = [e for e in trace if e["kind"] == "action" and e["name"] in
               ("bankWithdraw","bankDeposit","useItemOnLoc")]
    names = [row["event"] for row in journal]
    if case["steps"] == ["deposit"]:
        require(names == ["dispatch", "lost-deposit-reply"], "No committed lost deposit")
        prior, after = journal
        output = 2353 if fixture["product"] == "steel" else 2
        bag = original.copy()
        deposited = bag.pop(output)
        require(after["tick"] > prior["tick"] and after["transferred"] == deposited and
                stock(prior["bank"]) == stock(fixture["bank"]) and stock(after["bag"]) == bag and
                stock(after["bank"]) == stock(fixture["bank"]) + Counter({output: deposited}),
                "No matching bank and pack delta before dropping the reply")
        require(any(e["name"] == "falador-reconcile" and e.get("message") == "Action timed out" for e in trace),
                "Missing reconciliation after the lost deposit")
        require([a["name"] for a in actions] == ["bankDeposit"] * len(original) and
                all(a["outcome"] == "dispatched" for a in actions),
                "Controller began another batch, transferred twice or skipped cleanup before the deposit handoff")
    else:
        require(names == ["dispatch","acknowledged","observation-expired","release"], "Missing real SDK wait expiry")
        send, ack, expired, released = journal
        require(expired["timeout"] == 12000 and expired["elapsed"] >= 11990 and expired["age"] > 10000,
                "Furnace wait did not reach its normal deadline")
        require(expired["tick"] == ack["tick"] == send["tick"] < released["tick"] and
                stock(expired["bag"]) == stock(ack["bag"]) == original and
                released["frames"] > expired["frames"] > 0 and released["age"] < 5000 and
                stock(released["bag"]) == stock(expected["bag"]) and released["xp"] > expired["xp"],
                "Held view changed early or first released frame lacked the conversion")
        require(len(actions) == 1 and actions[0]["name"] == "useItemOnLoc" and
                actions[0]["outcome"] == "dispatched" and actions[0]["before"]["tick"] == send["tick"],
                "Duplicate furnace dispatch after late proof of consumption")
    markers = [e for e in trace if e["name"] == "falador-handoff"]
    require(len(markers) == 1 and markers[0]["step"] == case["steps"][0] and
            markers[0]["tick"] >= journal[-1]["tick"], "Incorrect or premature handoff")


def snapshot(state, support):
    return dict(tick=state["tick"], life=state["player"]["lifeId"], tile=support.tile(state),
                bag=support.counts(state["inventory"]), worn=support.counts(state["equipment"]),
                xp=next(s for s in state["skills"] if s["name"]=="Smithing")["experience"])


def revision(root):
    return subprocess.check_output(["git", "-C", root, "rev-parse", "HEAD"], text=True).strip()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("name", choices=PROBES)
    parser.add_argument("--candidate", type=Path, default=Path.cwd())
    parser.add_argument("--engine", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--bun", default="bun")
    args = parser.parse_args()
    candidate, engine, directory = args.candidate.resolve(), args.engine.resolve(), args.output.resolve()
    sys.path[:0] = [str(candidate/PROJECT), str(candidate/"control/bench/script-project")]
    from local_game import LocalGame, TICK_MS, digest
    import standard
    import support
    bun = shutil.which(args.bun)
    require(bun and (engine/"server/engine/data/pack").is_dir(), "Need Bun and packed engine")
    directory.mkdir(mode=0o700, parents=True)
    case = case_for(args.name)
    game = LocalGame(candidate, engine, str(Path(bun).resolve()), directory, None, "sp"+secrets.token_hex(5)[:9])
    journal = directory/"late-effect.jsonl"
    preload = HERE/"late-effect.ts"
    report = dict(scope="Independent gameplay diagnostic. No qualification credit.", outcome="fail", case=case,
        candidate=revision(candidate), engine=revision(engine), tickMs=TICK_MS,
        bun=subprocess.check_output([bun,"--version"],text=True).strip(),
        hashes={path:digest(candidate/path) for path in (support.TASK, "sdk/index.ts", "sdk/actions.ts",
                  str(PROJECT/"standard.py"), str(PROJECT/"support.py"), "control/bench/script-project/local_game.py")})
    report["hashes"].update({path.name:digest(path) for path in (Path(__file__),preload)})
    try:
        with game.started(support.seed_config(case)) as initial:
            standard.entry(game,case,initial)
            report["initial"] = snapshot(initial,support)
            worker = support.start(game,case,preload=[preload],env={"RS_LATE_EFFECT":str(journal)})
            report["exit"] = worker.wait()
            trace = support.events(game)
            report["fault"] = [json.loads(line) for line in journal.read_text().splitlines()] if journal.exists() else []
            report["actions"] = [dict(name=e["name"],tick=e["before"]["tick"],outcome=e["outcome"],
                                      parameters=e["parameters"]) for e in trace if e["kind"]=="action"]
            report["markers"] = [{k:e[k] for k in ("step","tick","bag","bank","tile","lifeId") if k in e}
                                 for e in trace if e["name"]=="falador-handoff"]
            report["reconciliations"] = [dict(tick=e["tick"],message=e["message"]) for e in trace
                                           if e["name"]=="falador-reconcile"]
            # Preserve the saved result even if an old controller performed extra work.
            live = game.state()
            report["final"] = snapshot(live,support)
            reloaded = game.reload()
            report["reloaded"] = snapshot(reloaded,support)
            report["save"] = support.check_reload(game,case,live,reloaded)
            require(report["exit"]==0, "Controller failed before completion")
            verify_fault(case,report["fault"],trace)
            report["handoffs"] = standard.observed(case,initial,trace)
            require(report["initial"]["life"] == report["final"]["life"] and
                    report["final"]["xp"] == report["reloaded"]["xp"] and
                    initial["questJournal"] == live["questJournal"] == reloaded["questJournal"],
                    "Life, XP or journal failed to reconcile")
            standard.verify_reload(game,case,live,reloaded)
            report["outcome"] = "pass"
    except Exception as error:
        report["error"] = str(error) or type(error).__name__
    finally:
        for name in ("initial.sav","checkpoint.sav","task.log","late-effect.jsonl"):
            if (directory/name).exists():
                report["hashes"][name] = digest(directory/name)
        (directory/"diagnostic.json").write_text(json.dumps(report,indent=2)+"\n")
        print(args.name,report["outcome"],report.get("error",""),directory/"diagnostic.json")
    return int(report["outcome"]!="pass")


if __name__ == "__main__":
    raise SystemExit(main())
