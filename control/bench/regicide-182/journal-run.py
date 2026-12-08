from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import json
import os
import random
import secrets
import shutil
import signal
import subprocess
import sys
import threading
import time

from bench_common import output, engine, candidate, bun, profile_name, get_state, snapshot, stop

root = Path(__file__).resolve().parent
start_stage = int(os.environ["REGICIDE_JOURNAL_STAGE"])
batch = os.environ[f"REGICIDE_STAGE{start_stage}_BATCH"]
out = output / f"stage-{start_stage}-182-{batch}"
worlds = [int(w) for w in os.environ["REGICIDE_JOURNAL_WORLDS"].split(",")]
spacing = threading.Lock()
prefix = "[rs-activity-audit] "
out.mkdir(exist_ok=False)

stage_0_cases = (
    "minimum-eligible", "stocked", "one-slot", "full-pack", "inherited-menu-full",
    "client-stall", "delayed-courier", "stop-while-waiting", "stop-after-delivery",
    "reject-journal-read", "low-agility", "missing-prerequisite", "all-protected",
)
stage_1_cases = (
    "first-floor", "ground-floor", "east-bank", "inherited-menu-full", "inherited-king-dialogue",
    "reject-king-open", "stale-king-choice", "stop-after-commission", "reject-journal-read",
    "dialogue-stall", "low-agility", "missing-prerequisite",
)
fixtures = stage_0_cases if start_stage == 0 else stage_1_cases
starting_status = "not-started" if start_stage == 0 else "in-progress"
checkpoint_phase = "summons-verified" if start_stage == 0 else "commission-verified"


def counts(items):
    result = Counter()
    for item in items:
        result[item["id"]] += item["count"]
    return +result


def stage_0_input(index, seed):
    rng = random.Random(seed)
    pos = dict(x=2615, z=3332, level=0)
    levels = dict(Attack=65, Strength=65, Defence=65, Hitpoints=75, Agility=65 + index,
                  Crafting=24 + index, Fletching=95, Ranged=61, Thieving=65)
    varps = {68:16, 101:4, 161:10, 162:510432, 165:29, 328:0}
    inv = [] if index in (1,6,8,11,12) else [954, 952, 590, 841] + [2309]*8
    block = None
    if index == 1:
        levels.update(Agility=56, Crafting=10)
    if index in (2,9):
        pos.update(x=2616,z=3337)
    if index in (3,6,10):
        pos.update(x=2616,z=3333)
    if index in (3,4,5):
        target = 27 if index == 3 else 28
        if index == 5:
            inv.extend((946,1515))
        inv.extend([1925]*(target-len(inv)))
    rng.shuffle(inv)
    if index in (4,5):
        inv.remove(1925)
        inv.remove(954)
        inv.extend((1925,954))
    if index == 11:
        levels["Agility"] = 55
        block = "requires 56 Agility and 10 Crafting"
    if index == 12:
        varps[161] = 0
        varps[162] = 0
        block = "requires a completed Underground Pass journal"
    if index == 13:
        inv = [954]*20 + [2309]*8
        block = "carried quest items fill the backpack"
    return dict(position=pos, skills=levels, inventory=[dict(id=i,count=1) for i in inv],
                equipment=[], bank=[], varps=varps), block


def stage_1_input(index, seed):
    rng = random.Random(seed)
    position = dict(x=2578, z=3293, level=1)
    skills = dict(Attack=65, Strength=65, Defence=65, Hitpoints=75, Agility=56 + index,
                  Crafting=10 + index, Fletching=95, Ranged=61, Thieving=65)
    varps = {68:16, 101:4, 161:10, 162:510432, 165:29, 328:1}
    inventory = [3206]
    block = None
    if index == 1:
        skills.update(Agility=56, Crafting=10)
    if index == 2:
        position.update(x=2570, z=3295, level=0)
    if index == 3:
        position.update(x=2615, z=3332, level=0)
    if index == 4:
        inventory.extend([946, 1515, 954, 952] + [2309]*8 + [1925]*15)
    if index in (5, 6, 7, 9, 10):
        inventory.extend([954, 952] + [2309]*(index-3))
    if index == 11:
        skills["Agility"] = 55
        block = "requires 56 Agility and 10 Crafting"
    if index == 12:
        varps[161] = 0
        varps[162] = 0
        block = "requires a completed Underground Pass journal"
    rng.shuffle(inventory)
    return dict(position=position, skills=skills, inventory=[dict(id=i,count=1) for i in inventory],
                equipment=[], bank=[], varps=varps), block


def input_for(index):
    seed = 1826031200 + start_stage*10000 + (ord(batch)-ord("a"))*100 + index
    config, block = (stage_0_input if start_stage == 0 else stage_1_input)(index, seed)
    return fixtures[index-1], seed, config, block


def json_lines(path):
    result = []
    if not path.exists():
        return result
    for line in path.read_text(errors="replace").splitlines():
        if line.startswith(prefix):
            line = line[len(prefix):]
        if line.startswith("{") and line.endswith("}"):
            try:
                result.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return result


def run_command(args, log, env, timeout=45):
    with log.open("x") as stream:
        return subprocess.run(args, cwd=candidate, env=env, stdout=stream, stderr=subprocess.STDOUT,
                              timeout=timeout).returncode


def run(index, world):
    case, seed, config, blocked = input_for(index)
    account = f"rg{start_stage}{batch}" + os.environ["REGICIDE_BENCH_ACCOUNT_TAG"] + f"{index:02}"
    path = out / f"{index:02}-{case}"
    path.mkdir()
    profile = engine/"server/engine/data/players"/profile_name(world)
    save_path = profile/(account+".sav")
    env_path = output/"private"/account
    env_path.mkdir(mode=0o700)
    env_file = env_path/"bot.env"
    env_file.touch(mode=0o600, exist_ok=False)
    env_file.write_text(f"BOT_USERNAME={account}\nPASSWORD={secrets.token_hex(9)}\n"
                        f"SERVER=127.0.0.1:{8900+world}\nGATEWAY_URL=ws://127.0.0.1:{7800+world}\nSHOW_CHAT=false\n")
    env = dict(os.environ, RS_ACTIVITY_AUDIT="1")
    lite_env = dict(env, RS_LITE_BACKEND="bun", RS_LITE_BOT_ENV=str(env_file),
                    RS_LITE_CACHE_DIR=str(output/f"world-{world}"/"cache"))
    cli = [bun, f"--env-file={env_file}"]
    row = dict(account=account, world=world)
    report = dict(account=account, world=world, stage=start_stage, case=case, fixtureSeed=seed, expectedBlock=blocked,
                  sourceChecksums=checksums, startConfig=config, verdict="incomplete")
    lite = task = prior = None
    paused = False
    timer_file = output/f"world-{world}"/"engine.log"

    def boot_lite(log):
        with spacing:
            with log.open("x") as stream:
                p = subprocess.Popen([bun, "server/webclient/src/lite/runner.ts", account], cwd=engine, env=lite_env,
                                     stdout=stream, stderr=subprocess.STDOUT)
            time.sleep(2.0)
        return p

    def live(timeout=80):
        first = None
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if lite.poll() is not None:
                raise RuntimeError(f"Lite quit {lite.returncode} during attachment")
            state = get_state(row)
            if state and state.get("inGame") and state.get("player") and state.get("questJournal", {}).get("8576"):
                first = state["tick"] if first is None else first
                if state["tick"] >= first+2:
                    return state
            time.sleep(.35)
        raise RuntimeError("Could not verify advancing ticks and live journal during attachment")

    def start_task(log, fault=""):
        with log.open("x") as stream:
            return subprocess.Popen([*cli, "--preload", root/"journal-gate.ts", "control/tasks/quests/regicide.ts"],
                                    cwd=candidate, env=dict(env, REGICIDE_JOURNAL_FAULT=fault),
                                    stdout=stream, stderr=subprocess.STDOUT)

    try:
        if run_command([bun, root/"prep-182-fixture.ts", "seed", save_path, json.dumps(config)], path/"seed.log", env):
            raise RuntimeError("save seed failed")
        report["saveSha256"] = sha256(save_path.read_bytes()).hexdigest()
        shutil.copyfile(save_path, path/"initial.sav")
        lite = boot_lite(path/"lite.log")
        start = live()
        report["startState"] = snapshot(start)
        if start["questJournal"]["8576"] != starting_status or counts(start["inventory"]) != counts(config["inventory"]):
            raise RuntimeError("The attached account did not match its journal and inventory seed")
        report["courierTimer"] = next((x for x in json_lines(timer_file)
                                       if x.get("phase")=="courier-scheduled" and x["account"]==account), None)
        if case in ("inherited-menu-full", "inherited-king-dialogue"):
            mode = "leave-menu" if case == "inherited-menu-full" else "leave-king-dialogue"
            evidence = "menu-open" if case == "inherited-menu-full" else "king-dialogue-open"
            with (path/"prior-task.log").open("x") as stream:
                prior = subprocess.Popen([*cli, root/"prep-182-fixture.ts", mode], cwd=candidate, env=env,
                                         stdout=stream, stderr=subprocess.STDOUT)
            for _ in range(80):
                fired = next((x for x in json_lines(path/"prior-task.log") if x.get("phase")==evidence), None)
                if fired:
                    break
                time.sleep(.25)
            if not fired:
                raise RuntimeError("Could not establish the inherited interface")
            stop(prior)
            actual = get_state(row)
            if not actual or not (actual.get("dialog") or {}).get("isOpen"):
                raise RuntimeError("The inherited interface did not survive the prior task exit")
            report["priorMenu"] = {"tick": fired["tick"], "exitCode": prior.returncode, "phase": evidence}
        log = path/"controller.log"
        task = start_task(log, case)
        deadline = time.monotonic()+(650 if start_stage == 0 else 250)
        all_events = []
        completed_boundary = None
        while time.monotonic() < deadline:
            events = json_lines(log)
            names = {e.get("name") for e in events}
            recovered = [e for e in events if e.get("name")=="regicide-state-recovered"]
            recovery_requests = sum(e.get("name")=="regicide-state-recovery" for e in events)
            if case == "client-stall":
                stall_ready = "regicide-courier" in names
                max_pauses = 2
            elif case == "dialogue-stall":
                stall_ready = any(e.get("name")=="regicide-talk-to-npc" and e.get("npcId")==364 and e.get("observed")
                                  for e in events)
                max_pauses = 1
            else:
                stall_ready = False
                max_pauses = 0
            pauses = report.setdefault("pauses", []) if max_pauses else []
            if stall_ready and not paused and len(pauses)<max_pauses:
                state = get_state(row)
                if not pauses or (recovered and state and state["tick"] >= recovered[-1]["tick"]+8):
                    lite.send_signal(signal.SIGSTOP)
                    paused = True
                    pause_started = time.monotonic()
                    pauses.append({"tick": state["tick"] if state else None, "priorRequests": recovery_requests})
            if paused and (recovery_requests > pauses[-1]["priorRequests"] or time.monotonic()-pause_started > 32):
                lite.send_signal(signal.SIGCONT)
                paused = False
                pauses[-1]["durationSeconds"] = time.monotonic()-pause_started
                pauses[-1]["recoveryRequested"] = recovery_requests > pauses[-1]["priorRequests"]
            if case == "stop-while-waiting" and "regicide-courier" in names and "restart" not in report:
                world_state = get_state(row)
                if not world_state or world_state["questJournal"]["8576"]!="not-started" or counts(world_state["inventory"])[3206]:
                    raise RuntimeError("Stop-before-delivery could not establish its original state")
                stop(task)
                report["restart"] = {"tick": world_state["tick"], "exit": task.returncode}
                all_events.extend(json_lines(log))
                log = path/"resumed-controller.log"
                task = start_task(log)
                continue
            if task.poll() is not None:
                events = json_lines(log)
                all_events.extend(events)
                applied = next((e for e in events if e.get("phase")=="fault-applied"), None)
                if case in ("stop-after-delivery", "stop-after-commission") and applied and "restart" not in report:
                    committed = applied["messages"]==1 if start_stage==0 else applied.get("commissioned")
                    if task.returncode!=143 or not committed or any(e.get("phase")=="boundary" for e in events):
                        raise RuntimeError("Could not stop after the game effect and before journal verification")
                    report["restart"] = applied
                    log = path/"resumed-controller.log"
                    task = start_task(log)
                    continue
                report["controllerExit"] = task.returncode
                completed_boundary = next((e for e in events if e.get("phase")=="boundary"), None)
                break
            time.sleep(.4)
        else:
            raise RuntimeError("Fixture did not reach its observation boundary")
        if blocked:
            log_text = log.read_text()
            final = get_state(row)
            if task.returncode and blocked in log_text and final and final["questJournal"]["8576"]==starting_status and (
                counts(final["inventory"]) == counts(config["inventory"])
            ):
                report["verdict"] = "expected-block"
                report["blockObserved"] = blocked
                return report
            raise RuntimeError("Did not verify the expected prerequisite/packing block with preserved inventory")
        if task.returncode!=143 or not completed_boundary:
            failure = next((e.get("message") for e in reversed(all_events) if e.get("kind")=="failure"), None)
            raise RuntimeError(f"Controller did not stop at stage {start_stage+1}: {failure or task.returncode}")
        next_phase = "regicide-commission" if start_stage==0 else "regicide-voyage"
        if any(e.get("name")==next_phase or e.get("name")=="regicide-journal-handoff" and e.get("expected")!=start_stage+1
               for e in all_events):
            raise RuntimeError("A later stage ran")
        resumable = ("stop-after-delivery", "stop-after-commission", "inherited-king-dialogue", "dialogue-stall")
        if completed_boundary["source"].startswith("resumed-") and case not in resumable:
            raise RuntimeError("The bench reached a restart boundary without the planned restart")
        report["boundary"] = completed_boundary
        snapshots = [e for e in all_events if e.get("name")=="regicide-state-recovered"]
        if max_pauses:
            if len(snapshots)<max_pauses or len(report["pauses"])!=max_pauses or any(
                not p.get("recoveryRequested") or (start_stage==0 and p.get("durationSeconds",0)<8)
                for p in report["pauses"]
            ):
                raise RuntimeError("The planned state stalls and recoveries were required")
            report["recovery"] = snapshots
        if case.startswith("stop-") and not report.get("restart"):
            raise RuntimeError("Planned interruption did not fire")
        if case == "reject-journal-read":
            rejected = [e for e in all_events if e.get("phase")=="fault-applied"]
            retry_event = "regicide-courier-journal-retry" if start_stage==0 else "regicide-commission-journal-retry"
            if not rejected or not any(e.get("name")==retry_event for e in all_events):
                raise RuntimeError("The rejection and journal retry were not observed")
            report["journalRejection"] = rejected[-1]
        if case == "delayed-courier" and (report.get("courierTimer") or {}).get("scheduled")!=1200:
            raise RuntimeError("The intended delayed timer was not confirmed")
        if start_stage==1:
            interactions = [e for e in all_events if e.get("name")=="regicide-talk-to-npc" and e.get("npcId")==364]
            if case != "inherited-king-dialogue" and not any(e.get("observed") for e in interactions):
                raise RuntimeError("A real King Lathas dialogue handoff was required")
            if config["position"]["level"]==0 and not any(
                e.get("name")=="floor-change" and e.get("outcome")=="complete" for e in all_events
            ):
                raise RuntimeError("The castle stair landing was not observed")
            if case in ("reject-king-open", "stale-king-choice"):
                rejected = next((e for e in all_events if e.get("phase")=="fault-applied" and e.get("fault")==case), None)
                retry = (any(not e.get("observed") for e in interactions) if case=="reject-king-open" else
                         any(e.get("name")=="quest-dialogue-click-retry" for e in all_events))
                if not rejected or not retry:
                    raise RuntimeError("The intended interaction rejection and retry were not observed")
                report["interactionRejection"] = rejected
        banked = Counter()
        for e in all_events:
            if e.get("name")=="bankDeposit" and e.get("outcome")=="dispatched":
                banked[e["item"]["id"]] += e["parameters"]["amount"]
        if banked != (Counter({1925:1}) if start_stage==0 and case in ("full-pack","inherited-menu-full") else Counter()):
            raise RuntimeError(f"Unexpected bank changes at the journal checkpoint: {dict(banked)}")
        if report.get("priorMenu") and any(e.get("name")=="clickDialogOption" and "Make" in (e.get("option") or "") for e in all_events):
            raise RuntimeError("An inherited recipe option was selected")
        report["banked"] = dict(banked)
        verify = path/"verify.log"
        if run_command([*cli, root/"journal-state.ts"], verify, env, 60):
            raise RuntimeError("Live journal verification failed")
        observed = next((e for e in json_lines(verify) if e.get("phase")==checkpoint_phase), None)
        granted = Counter({3206:1}) if start_stage==0 else Counter()
        if not observed or observed["dialogOpen"] or counts(observed["inventory"]) != (
            counts(config["inventory"]) - banked + granted
        ):
            raise RuntimeError("Live checkpoint did not preserve the expected inventory and interface state")
        if start_stage==1 and (not observed["position"] or observed["position"][2]!=1 or
                              max(abs(observed["position"][0]-2578),abs(observed["position"][1]-3293))>9):
            raise RuntimeError("The commission checkpoint was outside the castle's first floor")
        report["observed"] = observed
        lite.wait(timeout=20)
        report["checkpointSaveSha256"] = sha256(save_path.read_bytes()).hexdigest()
        shutil.copyfile(save_path, path/"checkpoint.sav")
        lite = boot_lite(path/"reload-lite.log")
        live()
        verify_saved = path/"verify-saved.log"
        if run_command([*cli, root/"journal-state.ts"], verify_saved, env, 60):
            raise RuntimeError("Saved journal verification failed")
        saved = next((e for e in json_lines(verify_saved) if e.get("phase")==checkpoint_phase), None)
        keys = ("journalStage","journalText","inventory","equipment","questPoints","dialogOpen","position")
        if not saved or any(observed.get(key)!=saved.get(key) for key in keys):
            raise RuntimeError("Reloaded journal state differed from the observed checkpoint")
        report["saved"] = saved
        report["verdict"] = "verified"
    except Exception as error:
        report["reason"] = str(error)
    finally:
        if paused and lite:
            lite.send_signal(signal.SIGCONT)
        for process in (task, prior, lite):
            stop(process)
        (path/"result.json").write_text(json.dumps(report, indent=2)+"\n")
        print(account, case, report["verdict"], report.get("reason", ""), flush=True)
    return report


tracked = ["control/tasks/quests/"+name+".ts" for name in
           ("regicide","regicide-supplies","regicide-route","shared","toolkit-quest","underground-pass-route",
            "underground-pass-supplies","quest-world-supplies")]
checksums = {p:sha256((candidate/p).read_bytes()).hexdigest() for p in tracked}
selected = [int(arg) for arg in sys.argv[1:]] or range(1,len(fixtures)+1)
with ThreadPoolExecutor(max_workers=min(len(selected),int(os.environ.get("REGICIDE_JOURNAL_PARALLEL","4")))) as pool:
    pending = [pool.submit(run,index,worlds[(index-1)%len(worlds)]) for index in selected]
    results = [future.result() for future in pending]
assert checksums == {p:sha256((candidate/p).read_bytes()).hexdigest() for p in tracked}
print(dict(Counter(r["verdict"] for r in results)), flush=True)
raise SystemExit(any(r["verdict"] not in ("verified","expected-block") for r in results))
