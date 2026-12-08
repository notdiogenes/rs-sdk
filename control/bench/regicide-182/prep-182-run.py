from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import json
import os
import random
import secrets
import shutil
import subprocess
import sys
import time

from bench_common import output, engine, candidate, bun, profile_name, get_state, stop

root = Path(__file__).resolve().parent
task = candidate
helper = root / "prep-182-fixture.ts"
normal = task / "control/bench/regicide-preparation.ts"
world_ids = [int(value) for value in os.environ["REGICIDE_PREP_WORLDS"].split(",")]
out = output / "preparation" / f"issue-182-{os.environ['REGICIDE_PREP_BATCH']}"
out.mkdir(parents=True, exist_ok=False)

def items(values):
    return [{"id": item, "count": count} for item, count in values]

kit = [(3206,1), (841,1), (882,15), (590,1), (952,1), (1315,1)]
kit += [(1759,1)] * 4 + [(179,1)] * 3 + [(954,1)] * 3 + [(2309,1)] * 8
expected = {
    "empty-bank": "empty-bank-verified", "funding": "supply-funds-earned",
    "supplies": "travel-kit-acquired", "packing": "packing-verified",
    "cave-entry": "preparation-ready",
}
cases = [
    ("empty-bank", "control"), ("funding", "control"), ("supplies", "control"),
    ("packing", "control"), ("cave-entry", "control"),
    ("empty-bank", "dirty-coins"), ("empty-bank", "dirty-equipment"), ("empty-bank", "dirty-bank"),
    ("empty-bank", "dirty-menu"), ("empty-bank", "skill-boundary"), ("empty-bank", "below-agility"),
    ("funding", "south-bank"), ("funding", "other-source"), ("funding", "nonempty-bank"),
    ("supplies", "partial-wool"), ("supplies", "banked-wool"), ("supplies", "zero-funds"),
    ("supplies", "no-spade-partial-arrows"), ("supplies", "no-wool-full-pack"),
    ("packing", "zero-slots"), ("packing", "four-slots"), ("packing", "five-slots"),
    ("packing", "three-slots-clutter"), ("packing", "dirty-menu"),
    ("cave-entry", "alternate-bank"), ("cave-entry", "near-pass"), ("cave-entry", "five-slots"),
    ("cave-entry", "three-slots"), ("cave-entry", "state-pause"),
    ("supplies", "reject-first-shop-buy"),
    ("packing", "production-menu"), ("packing", "production-full"),
    *[("empty-bank", f"eligible-{count}") for count in range(8)],
    ("funding", "reject-first-pickpocket"),
    *[("funding", f"cohort-{count}") for count in range(8)],
    *[("supplies", f"cohort-{count}") for count in range(8)],
    *[("packing", f"cohort-{count}") for count in range(8)],
    *[("cave-entry", f"cohort-{count}") for count in range(8)],
    ("funding", "route-probe"),
]

def fixture(stage, variant, seed):
    rng = random.Random(seed)
    position = {"x": 2615, "z": 3332, "level": 0}
    skills = dict(Attack=99, Strength=99, Defence=99, Hitpoints=99, Ranged=65, Prayer=90,
                  Cooking=70, Crafting=35, Mining=60, Agility=95, Thieving=99, Fletching=95)
    coins = {"supplies": 9, "packing": 405}.get(stage, 0)
    inv = [] if stage == "empty-bank" else [(3206, 1)] if stage == "funding" else kit[:]
    if stage == "supplies":
        inv = [entry for entry in inv if entry[0] not in (1759, 952)]
    bank = []
    equipment = []
    block = None
    if variant == "dirty-coins":
        coins = rng.randint(1, 650)
        block = "empty backpack and empty equipment slots"
    elif variant == "dirty-equipment":
        equipment.append({"id": 841, "count": 1, "slot": 3})
        block = "empty backpack and empty equipment slots"
    elif variant == "dirty-bank" or variant == "nonempty-bank":
        bank = [(1759, 2)]
        block = "live bank must be open and empty"
    elif variant in ("dirty-menu", "production-menu"):
        inv += [(946, 1), (1515, 1)]
        if stage == "empty-bank":
            block = "empty backpack and empty equipment slots"
        else:
            inv += [(1925, 1)]
    elif variant == "skill-boundary":
        skills.update(Agility=56, Crafting=10)
    elif variant.startswith("eligible-"):
        stride = int(variant.split("-")[1])
        skills.update(Agility=56 + stride, Crafting=11 + stride)
        if stride % 2:
            position["z"] = 3330
    elif variant == "below-agility":
        skills["Agility"] = 55
        block = "requires 56 Agility and 10 Crafting"
    elif variant in ("south-bank", "alternate-bank", "route-probe"):
        position["z"] = 3330
        if variant != "route-probe":
            block = "behind the Ardougne bank booths"
    elif variant == "other-source":
        position.update(x=2568, z=3386)
    elif variant == "partial-wool":
        inv += [(1759, 1)] * rng.randint(1, 3)
    elif variant == "banked-wool":
        bank = [(1759, 4), (952, 1)]
    elif variant == "zero-funds":
        coins = 0
    elif variant == "no-spade-partial-arrows":
        inv += [(1759, 1)] * 4
        inv = [(i, 11 if i == 882 else q) for i, q in inv]
    elif variant == "no-wool-full-pack":
        inv += [(1925, 1)] * (27 - len(inv))
    elif variant in ("zero-slots", "production-full"):
        inv += [(1925, 1)] * 3
    elif variant == "four-slots":
        coins = 0
    elif variant == "five-slots":
        inv.remove((954, 1))
        coins = 0
    elif variant == "three-slots-clutter":
        inv += [(1925, 1)]
        coins = 0
    elif variant == "near-pass":
        position.update(x=2512, z=3255)
    elif variant == "three-slots":
        coins = 405
        block = "requires four free backpack slots"
    elif variant.startswith("cohort-"):
        stride = int(variant.split("-")[1])
        if stride % 2:
            position.update(x=2616, z=3333)
        if stage == "funding":
            skills["Thieving"] = 90 + stride
            if stride in (3, 6):
                position.update(x=2568, z=3386)
        elif stage == "supplies":
            coins += 3 + stride
            inv += [(1759, 1)] * (stride % 4)
            if stride % 3 == 0: bank += [(952, 1)]
            if stride >= 4: inv += [(1925, 1)] * (stride - 3)
        elif stage == "packing":
            coins = (0, 12, 40, 0, 85, 0, 999, 0)[stride]
            inv += [(1925, 1)] * (stride % 3)
            if stride in (3, 7):
                inv.remove((954, 1))
        elif stage == "cave-entry":
            skills.update(Agility=62 + stride, Ranged=60 + stride)
            if stride in (2, 5, 7):
                inv.remove((1315, 1))
                equipment.append({"id": 1315, "count": 1, "slot": 3})
            if stride >= 4:
                inv = [(i, 16 + stride if i == 882 else q) for i, q in inv]
    if variant not in ("control", "state-pause"):
        rng.shuffle(inv)
    stage_number = 0 if stage == "empty-bank" else 2
    return dict(position=position, skills=skills, inventory=items(inv), coins=coins, bank=items(bank),
                equipment=equipment, varps={68:16, 101:4, 161:10, 162:510432, 165:29, 328:stage_number}), block

def checkpoint(log, phase):
    for line in log.read_text().splitlines():
        if line.startswith('{"phase":'):
            value = json.loads(line)
            if value["phase"] == phase:
                return value
    return None

def command(args, env, log, timeout=300):
    with log.open("x") as stream:
        return subprocess.run(args, cwd=task, env=env, stdout=stream, stderr=subprocess.STDOUT,
                              timeout=timeout).returncode

def start_client(account, world, envfile, log):
    environment = dict(os.environ, RS_LITE_BACKEND="bun", RS_LITE_BOT_ENV=str(envfile),
                       RS_LITE_CACHE_DIR=str(output / f"world-{world}" / "cache"))
    with log.open("x") as stream:
        lite = subprocess.Popen([bun, "server/webclient/src/lite/runner.ts", account], cwd=engine,
                                env=environment, stdout=stream, stderr=subprocess.STDOUT)
    try:
        for _ in range(360):
            if lite.poll() is not None:
                break
            if "Gateway connected, registering" in log.read_text():
                return lite
            time.sleep(.2)
    except BaseException:
        stop(lite)
        raise
    stop(lite)
    raise RuntimeError("Lite gateway attachment not observed")

def run(index, stage, variant, world):
    account = f"rg182{os.environ['REGICIDE_PREP_BATCH']}{os.environ['REGICIDE_BENCH_ACCOUNT_TAG']}{index:03}"
    path = out / f"{index:03}-{stage}-{variant}"
    path.mkdir()
    rng_seed = int(os.environ.get("REGICIDE_PREP_SEED", "18220261207")) + index
    config, block = fixture(stage, variant, rng_seed)
    result = dict(stage=stage, variant=variant, account=account, profile=profile_name(world), seed=rng_seed,
                  fixture=config, expectedBlock=block, verdict="incomplete")
    profile = result["profile"]
    saves = engine / "server/engine/data/players" / profile / f"{account}.sav"
    envpath = output / "private" / account
    envpath.mkdir(mode=0o700)
    envfile = envpath / "bot.env"
    envfile.touch(mode=0o600, exist_ok=False)
    envfile.write_text(f"BOT_USERNAME={account}\nPASSWORD={secrets.token_hex(10)}\n"
                       f"SERVER=127.0.0.1:{8900+world}\nGATEWAY_URL=ws://127.0.0.1:{7800+world}\nSHOW_CHAT=false\n")
    env = dict(os.environ, RS_ACTIVITY_AUDIT="1")
    if command([bun, helper, "seed", saves, json.dumps(config)], env, path/"seed.log", 15):
        raise RuntimeError("save generator failed")
    result["saveSha256"] = sha256(saves.read_bytes()).hexdigest()
    shutil.copyfile(saves, path/"initial.sav")
    lite = None
    try:
        lite = start_client(account, world, envfile, path/"lite.log")
        expected_inventory = Counter()
        for entry in config["inventory"]:
            expected_inventory[entry["id"]] += entry["count"]
        if config["coins"]:
            expected_inventory[995] += config["coins"]
        origin = config["position"]
        until = time.monotonic() + 30
        first_tick = None
        while time.monotonic() < until:
            state = get_state({"account": account, "world": world})
            if state and state.get("inGame") and state.get("player"):
                first_tick = state["tick"] if first_tick is None else first_tick
                player = state["player"]
                inventory = Counter()
                for entry in state.get("inventory", []):
                    inventory[entry["id"]] += entry["count"]
                equipment = sorted((item["id"], item["count"], item["slot"]) for item in state.get("equipment", []))
                seeded_equipment = sorted((item["id"], item["count"], item["slot"]) for item in config["equipment"])
                status = "not-started" if stage == "empty-bank" else "in-progress"
                if (state["tick"] >= first_tick + 2 and inventory == expected_inventory and
                        equipment == seeded_equipment and
                        (player["worldX"], player["worldZ"], player["level"]) == (origin["x"], origin["z"], origin["level"]) and
                        state.get("questJournal", {}).get("8576") == status):
                    result["seedObservedAtTick"] = state["tick"]
                    break
            time.sleep(.3)
        else:
            raise RuntimeError("The attached account did not match its initial save")
        prefix = [bun, f"--env-file={envfile}"]
        if variant in ("dirty-menu", "production-menu"):
            with (path/"prior-task.log").open("x") as log:
                old = subprocess.Popen([*prefix, helper, "leave-menu"], env=env, stdout=log, stderr=subprocess.STDOUT)
            try:
                for _ in range(100):
                    observed = checkpoint(path/"prior-task.log", "menu-open")
                    if observed or old.poll() is not None:
                        break
                    time.sleep(.2)
                if not observed:
                    raise RuntimeError("menu injection did not fire")
                result["menuAtHandoff"] = observed
            finally:
                stop(old)
                result["priorExit"] = old.returncode
        args = [*prefix, normal, "run-stage", account, profile, stage]
        if variant in ("production-menu", "production-full"):
            args = [*prefix, helper, "production-pack"]
        if variant == "route-probe":
            args = [*prefix, helper, "route-probe"]
        injected = variant in ("reject-first-shop-buy", "reject-first-pickpocket")
        if injected:
            args[2:2] = ["--preload", root/"prep-182-fault.ts"]
            env["REGICIDE_PREP_FAULT"] = variant
        log = path/"run.log"
        if variant == "state-pause":
            with log.open("x") as stream:
                running = subprocess.Popen(args, cwd=task, env=env, stdout=stream, stderr=subprocess.STDOUT)
            try:
                for _ in range(200):
                    if '"name":"regicide-voyage"' in log.read_text() or running.poll() is not None:
                        break
                    time.sleep(.1)
                if running.poll() is None and '"name":"regicide-voyage"' in log.read_text():
                    mark = time.monotonic()
                    pre_pause_log_lines = len(log.read_text().splitlines())
                    import signal
                    lite.send_signal(signal.SIGSTOP)
                    try:
                        time.sleep(3)
                    finally:
                        lite.send_signal(signal.SIGCONT)
                    result["fault"] = {"litePauseSeconds": time.monotonic() - mark, "appliedAfterLogLine": pre_pause_log_lines}
                result["exitCode"] = running.wait(timeout=300)
            finally:
                stop(running)
        else:
            result["exitCode"] = command(args, env, log)
        production_pack = variant in ("production-menu", "production-full")
        proof = checkpoint(log, "packing-ready" if production_pack else expected[stage])
        if injected:
            result["fault"] = checkpoint(log, "fault-applied")
        if proof:
            result["checkpoint"] = proof
        logs = log.read_text()
        events = [json.loads(line.removeprefix("[rs-activity-audit] ")) for line in logs.splitlines()
                  if line.startswith("[rs-activity-audit] ")]
        terminal = next((event for event in reversed(events) if event["name"] == "script-finish"), {})
        result["terminal"] = terminal
        if production_pack and proof and result["exitCode"] == 0:
            def quantities(values):
                counts = Counter()
                for item in values:
                    counts[item["id"]] += item["count"]
                return counts
            baseline = quantities(items(kit))
            actual = quantities(proof["inventory"])
            bank = checkpoint(log, "packing-bank")
            result["bank"] = bank
            opening = checkpoint(log, "packing-start")
            result["opening"] = opening
            closed = not proof["dialog"]["isOpen"] and not proof["modal"]
            held_and_banked = actual + quantities(bank["items"] if bank else [])
            original = quantities(config["inventory"]) + Counter({995: config["coins"]})
            captured_menu = opening and opening["dialog"]["isOpen"]
            assertions = dict(kitRetained=not (baseline - actual), enoughSlots=len(proof["inventory"]) <= 24,
                              exactConservation=held_and_banked == original, uiCleared=closed,
                              inheritedMenuObserved=bool(captured_menu) if variant == "production-menu" else True)
            result["assertions"] = assertions
            result["verdict"] = "diagnostic-verified" if all(assertions.values()) else "diagnostic-failure"
        elif block:
            if result["exitCode"] and block in logs and not proof:
                result["verdict"] = "expected-block"
            else:
                result["verdict"] = "failure"
        elif result["exitCode"] or not proof:
            result["verdict"] = "failure"
        elif (variant == "state-pause" or injected) and not result.get("fault"):
            result["verdict"] = "missed-fault"
        elif stage == "cave-entry":
            landing = checkpoint(log, "cave-entrance-observed")
            if not landing or landing["position"] != {"x":2494, "z":9716, "plane":0}:
                raise RuntimeError("missing observed cave landing")
            result["landing"] = landing
            lite.wait(timeout=20)
            shutil.copyfile(saves, path/"checkpoint.sav")
            lite = start_client(account, world, envfile, path/"reload-lite.log")
            if command([*prefix, normal, "verify", account, profile], env, path/"verify.log", 40):
                raise RuntimeError("reloaded checkpoint verification failed")
            saved = checkpoint(path/"verify.log", "saved-preparation-verified")
            keys = ("journalStage", "position", "inventory", "equipment", "meals", "doses", "freeSlots")
            if not saved or any(saved[key] != proof[key] for key in keys):
                raise RuntimeError("reloaded checkpoint differs from observed state")
            result["saved"] = saved
            result["verdict"] = "verified"
        else:
            result["verdict"] = "verified"
        if result.get("menuAtHandoff"):
            command([*prefix, helper, "observe"], env, path/"after.log", 30)
            result["afterHandoff"] = checkpoint(path/"after.log", "state")
    except Exception as err:
        result["error"] = str(err)
    finally:
        if lite:
            stop(lite)
        (path/"result.json").write_text(json.dumps(result, indent=2) + "\n")
        print(stage, variant, account, result["verdict"], result.get("exitCode"), result.get("error", ""), flush=True)

def worker(world, entries):
    for index, stage, variant in entries:
        run(index, stage, variant, world)

if __name__ == "__main__":
    selections = sys.argv[1:]
    selected = [(i, *case) for i, case in enumerate(cases) if not selections or str(i) in selections]
    if not selected:
        raise SystemExit("No selected fixtures")
    with ThreadPoolExecutor(max_workers=len(world_ids)) as pool:
        jobs = [pool.submit(worker, world, selected[offset::len(world_ids)]) for offset, world in enumerate(world_ids)]
        for job in jobs:
            job.result()
    verdicts = Counter(json.loads(log.read_text())["verdict"] for log in out.glob("*/result.json"))
    print(json.dumps(verdicts), flush=True)
    sys.exit(any(verdict not in ("verified", "expected-block", "diagnostic-verified") for verdict in verdicts))
