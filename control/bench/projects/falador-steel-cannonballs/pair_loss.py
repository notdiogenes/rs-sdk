"""Exercise an accepted first handoff and a death interrupting the next action."""

import json
from suite import require
from support import (HERE, BAR, COAL, MOULD, IRON, BALLS, BANK, start, events, counts,
                     check_reload, at, stock, tile)

TRIGGERS = {"steel": COAL, "cast": BAR, "deposit": "bank-deposit", "load": "bank-withdraw"}


def prepare_game(game, case):
    left, right = case["steps"]
    settings = dict(item=TRIGGERS[right], attempts=1, skip=int(left == right), skull=case["fixture"]["skull"])
    if right in ("deposit", "load"):
        settings["armed"] = str(game.directory / "pair.armed")
        settings["objectId"] = IRON if right == "load" else BAR if left == "steel" else BALLS
    return HERE / "death-engine.ts", {"RS_BENCH_ACTOR": game.account, "RS_BENCH_DEATH": json.dumps(settings)}


def records(game, log, prefix):
    return [json.loads(line[len(prefix):]) for line in (game.directory / log).read_text().splitlines()
            if line.startswith(prefix)]


def transition(game, case, first, final):
    left, right = case["steps"]
    frames = records(game, "task.log", "FALADOR_LIFE ")
    hits = records(game, "engine.log", "FALADOR_DEATH ")
    require(len(hits) == 1 and hits[0]["item"] == TRIGGERS[right] and
            hits[0]["skull"] == case["fixture"]["skull"], "No native hit at the second step")
    action = {"load": "bankWithdraw", "deposit": "bankDeposit"}.get(right, "useItemOnLoc")
    old = first["lifeId"]
    require({f["life"] for f in frames} == {old,old+1} and final["lifeId"] == old+1,
            "Expected one new life")
    require(not any(f.get("action") and (f["dead"] or f["hp"] <= 0) for f in frames),
            "Old worker dispatched after death")
    interrupted = [f for f in frames if f.get("action")==action and f["life"]==old and f["tick"]>=first["tick"]]
    require(len(interrupted) == 1, "Expected a single interrupted second action")
    sending = interrupted[0]
    dead = next(f for f in frames if f["life"]==old and f["dead"] and f["hp"]==0)
    born = next(f for f in frames if f["life"]==old+1 and not f["dead"] and f["hp"]>0)
    retry = next(f for f in frames if f["life"]==old+1 and f.get("action")==action)
    require(first["tick"] <= sending["tick"] < dead["tick"] < born["tick"] <= retry["tick"] < final["tick"],
            "The injected action did not interrupt the intended interval")
    require(at(born["tile"],[3221,3218,0],3), "Wrong respawn location")
    carried = stock(first["bag"])
    require(carried == stock(sending["bag"]) == stock(dead["bag"]), "Second transaction committed on the old life")
    # Death protects the three most valuable individual items, even for stackables.
    retained = {} if hits[0]["skull"] else {
        ("steel","steel"):{BAR:1,COAL:2}, ("cast","cast"):{BAR:1,BALLS:2},
        ("cast","deposit"):{BALLS:3},
    }.get((left,right), carried)
    require(stock(born["bag"]) == retained, "Unexpected carried stock on respawn")
    if right in ("deposit","load"):
        rejected = records(game, "engine.log", "FALADOR_BANK_PACKET ")
        require(len(rejected)==1 and not rejected[0]["accepted"] and hits[0]["modal"] == 5292,
                "Expected one rejected pre-death packet")
    return dict(engine=hits[0], sent=sending, dead=dead, respawn=born, lost=carried-stock(retained), retry=retry)


def exercise(game, case, initial, api):
    api["entry"](game, case, initial)
    left, right = case["steps"]
    fixture = case["fixture"]
    (game.directory / "pair.armed").touch(exist_ok=False)
    require(start(game,case,preload=(HERE/"death-sdk.ts",)).wait()==0, "Pair did not recover")
    trace = events(game)
    marks = [e for e in trace if e["name"]=="falador-handoff"]
    route = [left]
    if right in ("steel","cast"):
        if left == right:
            route.append("deposit")
        route.append("load")
    route.append(right)
    require([m["step"] for m in marks]==route, "Expected only the necessary recovery actions between both handoffs")
    first, final = marks[0], marks[-1]
    require(first["lifeId"] == initial["player"]["lifeId"], "Wrong starting life")
    details = transition(game,case,first,final)
    handoffs=[]
    for frame,expected in zip((first,final),fixture["expected"]):
        bag=stock(frame["bag"])
        require(bag==stock(expected["bag"])==counts(frame["state"]["inventory"]), "Handoff inventory mismatch")
        evidence=dict(bag=bag,lifeId=frame["lifeId"],tile=frame["tile"])
        if frame["step"] in ("steel","cast"):
            require(at(frame["tile"], [2975,3368,0], 2), "Wrong furnace")
            acts=[e for e in trace if e["name"]=="useItemOnLoc" and e["kind"]=="action"
                  and e["before"]["tick"]<frame["tick"]]
            before=counts(initial["inventory"]) if frame is first else stock(details["retry"]["bag"])
            evidence.update(api["furnace_proof"](acts[-1:],frame["step"],before,bag,frame["tick"]))
        else:
            require(at(frame["tile"],BANK,4) and stock(frame["bank"])==stock(expected["bank"]),
                    "Wrong transfer or bank")
            evidence["bank"]=frame["bank"]
        handoffs.append(dict(step=frame["step"],tick=frame["tick"],evidence=evidence))
    require(len([e for e in trace if e["name"]=="useItemOnLoc" and e["kind"]=="action"]) ==
            sum(step in ("steel","cast") for step in case["steps"])+int(right in ("steel","cast")),
            "Unexpected repeated furnace use")
    live=game.state()
    require(live["inGame"] and not live["player"]["isDead"] and live["player"]["lifeId"]==final["lifeId"]
            and tile(live)==final["tile"] and counts(live["inventory"])==stock(final["bag"]),
            "Final handoff does not match the client")
    checks={"native-death":details,"handoff-1":handoffs[0]["evidence"],"handoff-2":handoffs[1]["evidence"]}
    faults={"C01":details}
    if "supplyTarget" in case:
        item=case["supplyTarget"]["id"]
        acquired=next(e for e in trace if e["name"]=="falador-source" and e["lifeId"]==final["lifeId"]
                      and e["itemId"]==item and e["source"]=="bank")
        require(stock(details["respawn"]["bag"])[item]==0 and acquired["withdrawn"]==acquired["count"]
                and acquired["bankBefore"]-acquired["bankAfter"]==acquired["withdrawn"]>0,
                "Missing actual bank replacement")
        checks.update({"source-bank":acquired,"required-items":{"id":item,"count":acquired["count"]}})
        faults["I02"]=dict(respawn=details["respawn"],source=acquired)
    return dict(outcome="pass",checks=checks,faults=faults,handoffs=handoffs)


def verify_reload(game,case,live,reloaded,api):
    return api["verify_reload"](game,case,live,reloaded)
