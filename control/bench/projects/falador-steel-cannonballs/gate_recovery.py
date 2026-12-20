"""Replay the steel-g1/007 bank journey. Run with --run from a packed repository."""
import json, secrets, shutil, subprocess, sys, tempfile
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
CANDIDATE, ENGINE = ROOT, ROOT
sys.path[:0] = [str(CANDIDATE / "control/bench" / path) for path in
                ("script-project", "projects/falador-steel-cannonballs")]
from local_game import LocalGame, digest
from suite import require, write
from support import TASK, check_reload, counts, events, inspect_bank, saved, start, stock, tile
from standard import observed

SPAWN = [3086, 3290, 0]  # Origin of the rebuild at tick 1249. Western bound (3086 // 8 - 6) * 8 = 3032.
PACK, KIT, BANK = {440: 1, 453: 2, 1265: 1}, {440: 1, 453: 2}, {1265: 1}
CASE = dict(steps=["load"], fixture=dict(product="steel", target=1, bank={},
            expected=[dict(bag=KIT, bank=BANK)]))
SEED = dict(position=dict(zip(("x","z","level"), SPAWN)), skills={"Smithing": 30, "Mining": 30},
            inventory=[dict(id=i, count=1) for i,n in PACK.items() for _ in range(n)], bank=[])

def crossing(trace):
    def point(p):
        return (p.get("x"), p.get("z"))
    def gate(e,z):
        p = e.get("parameters", {})
        return (e["name"] == "interactLoc" and e["outcome"] == "dispatched" and e.get("option") == "Open"
                and p["x"] in (3052,3053) and p["z"] == z and p["locId"] in (1551,1553))
    def index(test, msg, after=-1):
        hit = next((i for i,e in enumerate(trace) if i > after and test(e)), None)
        require(hit is not None, msg)
        return hit
    south = index(lambda e: gate(e,3283), "Southern farm gate was not opened")
    fail = index(lambda e: e["name"] == "walkTo" and point(e["parameters"]) == (3053,3302)
                 and e.get("reason") == "client_rejected" and e.get("resultPhase") == "validation"
                 and e["outcome"] == "failed" and point(e["before"]["player"]) in ((3053,3283),(3054,3283)),
                 "Original validation rejection was not reproduced", south)
    via = index(lambda e: e["name"] == "walkTo" and e["outcome"] == "dispatched"
                and point(e["parameters"]) in ((3053,3292),(3054,3292)), "No shorter leg", fail)
    north = index(lambda e: gate(e,3300), "No northern gate dispatch", via)
    approach = index(lambda e: e["name"] == "travel-waypoint-approach" and e["opened"]
                     and point(e["waypoint"]) == (3053,3302) and 3290 <= e["position"]["z"] < 3300,
                     "Missing observed gate recovery", north)
    crossed = index(lambda e: e["kind"] == "action" and e["before"]["player"]["z"] > 3300,
                    "No observed crossing of the northern gate", approach)
    handoff = index(lambda e: e["name"] == "falador-handoff" and e["step"] == "load",
                    "Missing post-gate bank handoff", crossed)
    require(trace[fail]["before"]["tick"] < trace[north]["before"]["tick"]
            <= trace[crossed]["before"]["tick"] <= trace[handoff]["tick"], "No advancing game ticks")
    require(not any(e["name"] in ("bankWithdraw", "useItemOnLoc") for e in trace)
            and sum(e["name"] == "bankDeposit" and e["outcome"] == "dispatched" for e in trace) == 1,
            "Unexpected production or inventory transfer")
    return [trace[k] for k in (south, fail, via, north, approach, crossed)]

def run():
    bun = shutil.which("bun")
    require(bun and (ENGINE / "server/engine/data/pack").is_dir(), "Need installed Bun and packed engine")
    out = Path(tempfile.mkdtemp(prefix="gate-live-"))
    print(out, flush=True)
    game = LocalGame(CANDIDATE, ENGINE, bun, out, None, "sp"+secrets.token_hex(5)[:9])
    rev = lambda path: subprocess.check_output(["git", "-C", path, "rev-parse", "HEAD"], text=True).strip()
    evidence = dict(outcome="failed", candidate=rev(CANDIDATE), engine=rev(ENGINE), seed=SEED,
                    hashes={p:digest(CANDIDATE/p) for p in [TASK,"sdk/actions.ts","sdk/actions-helpers.ts"]})
    try:
        with game.started(SEED) as initial:
            require(tile(initial) == SPAWN and counts(initial["inventory"]) == stock(PACK)
                    and saved(out/"initial.sav") == (stock(PACK),{},{}), "Wrong initial scene or kit")
            evidence.update(version=game.version, initialTick=initial["tick"], initialSave=digest(out/"initial.sav"))
            evidence["exit"] = start(game, CASE).wait()
            require(evidence["exit"] == 0, "Controller failed")
            trace = events(game)
            proof, = observed(CASE, initial, trace)
            evidence.update(crossing=crossing(trace), handoff=proof)
            live = game.wait_for_state(lambda s: s["tick"] >= proof["tick"] and not s["bank"]["isOpen"])
            require(not live["player"]["isDead"] and live["player"]["lifeId"] == initial["player"]["lifeId"]
                    and tile(live) == proof["evidence"]["tile"], "Unexpected life or position")
            restored = check_reload(game, CASE, live, game.reload())
            require(restored["bag"] == stock(KIT) and restored["bank"] == stock(BANK) and not restored["worn"],
                    "Saved inventory or stock differs")
            inspect_bank(game,"reopen.log",stock(BANK))
            require(rev(CANDIDATE) == evidence["candidate"] and all(digest(CANDIDATE/p) == h
                    for p,h in evidence["hashes"].items()), "Candidate changed during replay")
            evidence.update(outcome="passed", reload=restored, checkpointSave=digest(out/"checkpoint.sav"))
    except Exception as error:
        evidence["error"] = str(error)
        raise
    finally:
        write(out/"receipt.json", evidence)
        print(evidence["outcome"], out/"receipt.json", flush=True)

if __name__ == "__main__":
    require(sys.argv[1:] == ["--run"], "Use --run to start a standalone local replay")
    run()
