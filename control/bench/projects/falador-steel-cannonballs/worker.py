"""Check a pinned Fleet Desk launch, then repeat the same load on the candidate."""
from hashlib import sha256
from subprocess import check_output

from suite import require
from support import HERE, TASK, counts, events, start, stock


def exercise(game, case, initial, api):
    api["entry"](game, case, initial)
    fixture = case["fixture"]
    require(case["steps"] == ["load"] and not initial["inventory"], "Expected a new bank load")
    revision = check_output(["git", "-C", game.candidate, "rev-parse", "HEAD"], text=True).strip()
    env = {"RS_BENCH_STOP": "load", "RS_FALADOR_PRODUCT": fixture["product"],
           "RS_ACTIVITY_BANK_TARGET": str(fixture["target"])}
    worker = game.start_script(HERE / "worker.ts", ("--load", revision), log="worker.log", env=env)
    require(worker.wait() == 0, "Pinned worker did not complete. See worker.log")
    trace = events(game, "worker.log")
    markers = [e for e in trace if e["name"].startswith("worker-")]
    require([e["name"] for e in markers] == ["worker-blocked", "worker-ready", "worker-exit"],
            "Missing worker startup observations")
    blocked, ready, exited = markers
    asset = "sdk/collision-data.json"
    task_sha = sha256((game.candidate / TASK).read_bytes()).hexdigest()
    asset_sha = sha256((game.candidate / asset).read_bytes()).hexdigest()
    require(all(e["revision"] == revision and e["asset"] == asset and e["sha"] == task_sha
                for e in markers) and blocked["assetSha"] == ready["assetSha"] == asset_sha,
            "Worker snapshot does not match the candidate")
    require("collision-data.json" in blocked["diagnostic"] and exited["code"] == 0
            and ready["waypoints"] > 0 and ready["from"] == [3012,3355] and ready["to"] == [2974,3368],
            "Missing startup diagnostic or failed Falador route")
    require(trace[0] == blocked and trace[1] == ready and trace[-1] == exited,
            "Task ran before successful dependency check or after pinned exit")
    pinned = api["observed"](case, initial, trace)
    expected = fixture["expected"][-1]
    loaded = game.state()
    require(loaded and loaded["inGame"] and not loaded["bank"]["isOpen"]
            and loaded["tick"] >= pinned[0]["tick"] and counts(loaded["inventory"]) == stock(expected["bag"])
            and counts(loaded["equipment"]) == counts(initial["equipment"])
            and loaded["player"]["lifeId"] == initial["player"]["lifeId"],
            "Pinned worker did not leave the verified load intact")

    # Repeat with the canonical traced controller. A carried full recipe must
    # remain untouched after a fresh bank check against the same target.
    require(start(game, case).wait() == 0, "Canonical task did not reconfirm the pinned load")
    rerun = events(game)
    require(not any(e["name"] in ("bankDeposit", "bankWithdraw", "useItemOnLoc") for e in rerun),
            "Load confirmation repeated production or transfers")
    repeat_case = dict(case, fixture=dict(fixture, bank=expected["bank"], inventory=expected["bag"]))
    repeated = api["observed"](repeat_case, loaded, rerun)
    require(repeated[0]["evidence"]["bag"] == pinned[0]["evidence"]["bag"]
            and repeated[0]["evidence"]["bank"] == pinned[0]["evidence"]["bank"],
            "Load changed after switching back from the pinned task")
    return {"outcome": "pass", "handoffs": repeated, "faults": {"V01": markers},
            "checks": {"handoff-1": repeated[0]["evidence"], "pinned-load": pinned[0],
                       "unchanged-rerun": {"tick": repeated[0]["tick"], "transfers": 0}}}


def verify_reload(game, case, live, reloaded, api):
    return api["verify_reload"](game, case, live, reloaded)
