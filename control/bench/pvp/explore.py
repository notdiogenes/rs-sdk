"""Continuation experiments. All selections stay inside the research directory."""
from collections import Counter
from math import fsum
from pathlib import Path
from time import monotonic, time
from unittest.mock import patch

import numpy as np
import monolith as m
import study_queue as queue

a, w, en, ar, rw = m.a, m.w, m.en, m.ar, m.rw
ARMS = {
    "steps": ["current", "small-fast", "adaptive"],
    "jumps": ["current", "large", "reset-rows"],
    "rivals": ["incumbent-only", "archive", "self-play"],
    "longer": ["readiness", "mixed", "mixed-freeze"],
}
REPS = 4


def schedule(number, rep, generations):
    if not 1 <= number <= 990 or not 1 <= rep <= REPS or generations not in queue.FOLLOW.values():
        raise ValueError("Invalid batch schedule")
    # Each study owns 240,000 seeds above the overnight reservation.
    start = 3950000000 + number*240000 + (rep-1)*60000
    panels = []
    for g in range(0, generations+1, 8):
        seed = start + 35000 + 1000*(g//8)
        scale = 4 if g == generations else 1
        panels.append(dict(generation=g, opening=seed, matched=seed+240, direct=seed+480,
                           encounters=40*scale, count=32*scale, duels=16*scale))
    return dict(training=[start+200*i for i in range(generations)], panels=panels)


def goals(n):
    panels = REPS*(n//8+4)
    return dict(practice=REPS*n*1800, validation=panels*1088, referee=panels*192)


def proposals(parent, seed, arm, stale):
    family = m.proposals(parent, seed)
    if arm == "reset-rows":
        rng = np.random.default_rng(seed)
        for j, count in enumerate((1, 5)):
            indices = rng.choice(14, count, replace=False)
            noise = rng.normal(0, .45, size=(count,33))
            for slot, sign in ((1+2*j,1), (2+2*j,-1)):
                weights = np.asarray(parent["arch"]["weights"], dtype=float).copy()
                weights[:462].reshape(14,33)[indices] = sign*noise
                spec = dict(parent["arch"], weights=weights.round(8).tolist())
                family[slot] = dict(parent, arch=spec)
        return family
    scale = {"small-fast": .5, "adaptive": 2**min(3, stale//2), "large": 4}.get(arm, 1)
    if scale != 1:
        for child in family[1:]:
            for key in ("weights", "leave"):
                old = np.asarray(parent["arch"][key])
                child["arch"][key] = (old + scale*(child["arch"][key]-old)).round(8).tolist()
    return family


def best(rows, family):
    scores = [round(fsum(rw.reward(x, "supplies") for x in games),12) for games in rows]
    slot = scores.index(max(scores))
    return family[slot], dict(slot=slot, totals=scores,
                              policy=a.checkpoint_id(family[slot]["arch"]))


def observed(folder, block, pool, history):
    """Observe combat hitmarks and the target's freeze timer after both decisions."""
    original = w.sim.worker

    def worker(*args):
        stage, ending, simulate = w.sim.stage, w.sim.ending, w.sim.simulate
        seen = []

        def record(root, engines):
            result = stage(root, engines)
            a.b.bench.edit(root/w.sim.P.LOCK/"pvp.ts", [
                ("const measure = field || match?.recordDamage;", "const measure = true;"),
                ("sample.frames.push([v.x,", """
                const targetHold=Number(players[i].getVar(42));
                if (targetHold>0 && targetHold>=World.currentTick)
                    ((sample as any).heldFrames??=[]).push(frame);
                sample.frames.push([v.x,""")])
            return result

        def capture(raw):
            end = ending(raw)
            side = raw["side"]
            if folder.name.startswith(("round-mono-", "validation-mono-open-")):
                side = 1-side
            held = set(raw["sample"].get("heldFrames", []))
            dealt, taken = raw["landed"][side], raw["landed"][1-side]
            seen.append(dict(dealt=sum(v for _,v in dealt), taken=sum(v for _,v in taken),
                             during=sum(v for t,v in dealt if t in held), heldTicks=len(held)))
            return end

        def annotate(*params):
            rows = simulate(*params)
            for row, info in zip(rows, seen, strict=True):
                row.update(info)
            return rows

        with patch.object(w.sim, "stage", record), patch.object(w.sim, "ending", capture), \
                patch.object(w.sim, "simulate", annotate):
            original(*args)

    with patch.object(w.sim, "worker", worker):
        driver = m.practice if folder.name.startswith("round-") else m.worker
        driver(folder, block, pool, history)


def metrics(games):
    ticks = sum(r["ticks"] for r in games)
    delta = sum(r["dealt"]-r["taken"] for r in games)
    starts = [x for x in games if "scene" in x]
    frozen = [x for x in starts if x["heldTicks"]]
    return dict(n=len(games), ticks=ticks, damageDelta=delta,
                dpsDelta=delta/(ticks*.6) if ticks else None,
                outcomes=dict(Counter(x["end"] for x in games)),
                openings=en.score(starts), freezes=len(frozen),
                frozenTicks=sum(x["heldTicks"] for x in frozen),
                damageDuringFreeze=sum(x["during"] for x in frozen),
                killsAfterFreeze=sum(x["end"]=="win" for x in frozen))


def training(panel, root, label, seed, current, origin, base, rep, arms, stale, archive):
    families = [proposals(p, seed, arm, stale[i]) for i,(arm,p) in enumerate(zip(arms,current))]
    rows = [[] for _ in range(15)]
    fast = "small-fast" in arms
    steps = [20,10] if fast else [30]
    if fast and (rep+int(label.split("-")[-1]))%2:
        steps.reverse()
    interim = None
    for step, n in enumerate(steps):
        specs = sum(families, [])
        w.frozen(root/f"proposals-{label}-{step}.json", [p["arch"] for p in specs])
        # One fixed rival per family. Current self-play weights are frozen
        # before generating mutations so all siblings meet the same policy.
        match = [base]
        if "self-play" in arms:
            match += [archive[(rep-1+int(label.split("-")[-1]))%len(archive)], current[2]]
        for opening in ([True,False] if rep%2 else [False,True]):
            start = seed + step*80
            if opening:
                name = f"round-mono-pre-{label}-{step}"
                games = panel("practice", name, start, n, n//10,
                              [origin]+specs, [(0,j+1) for j in range(15)], opening=True)
            else:
                name = f"round-night-combat-{label}-{step}"
                count = 30-n if fast else 30
                pairs = [(j,15+(j//5 if len(match)>1 else 0)) for j in range(15)]
                games = panel("practice", name, start+40, count, count//10,
                              specs+match, pairs)
            for x in games:
                rows[x["actor"] if opening else x["trial"]].append(x)
            w.finish(root/name, dict(games=len(games)))
        if fast and step == 0:
            if any(len(x)!=60 for x in rows):
                raise ValueError("Short first step")
            parent, interim = best(rows[5:10], families[1])
            interim["observed"] = metrics(rows[5+interim["slot"]])
            w.frozen(root/f"mid-{label}.json", parent)
            families[1] = proposals(parent, seed+160, arms[1], 0)

    if any(len(r)!=120 or Counter(x["scene"]["kind"] for x in r if "scene" in x)
           != {k:12 for k in en.SCENES} for r in rows):
        raise ValueError("Unbalanced matched mutation budgets")
    selected, winners = {}, []
    for i, arm in enumerate(arms):
        group = rows[5*i:5*i+5]
        if arm == "small-fast":
            group = [games[60:] for games in group]
        parent, record = best(group, families[i])
        record.update(stale=stale[i], observed=metrics(group[record["slot"]]),
                      rival=a.checkpoint_id(match[i if len(match)>1 else 0]))
        if arm == "small-fast":
            record["firstStep"] = interim
        if arm == "adaptive":
            record["multiplier"] = 2**min(3,stale[i]//2)
        # A retained parent is a rejected mutation step, regardless of referee outcome.
        stale[i] = stale[i]+1 if record["slot"]==0 else 0
        winners.append(parent)
        selected[arm] = record
    w.frozen(root/f"selected-{label}.json", winners)
    return winners, dict(label=label, games=sum(map(len,rows)), selection=selected)


def starting(history, rep):
    # Use the two like-for-like mixed arms' recent practice scores only.
    rounds = [x for x in history["rounds"] if x["label"].startswith(f"{rep}-")]
    if len(rounds) != 64:
        raise ValueError("Incomplete parent trajectory")
    def score(key):
        return fsum(max(r["selection"][key]["totals"]) for r in rounds[-8:])
    return max((1,2), key=lambda i: score(history["arms"][i]))


def prepare(root, source, plan):
    key = plan["preset"]
    n = plan["generations"]
    if n != queue.FOLLOW[key]:
        raise ValueError("Unexpected exploration budget")
    state = a.read(source/"state.json")
    home = root.parent/f"study-{plan['parentStudy']:03d}"
    report = a.read(home/"review.json")
    base, origin = state["champion"], state["origin"]
    if (report["phase"] != "review" or report["plan"]["preset"] != "overnight"
            or report["manifest"]["parent"] != state["digest"] or a.checkpoint_id(base) != state["digest"]
            or a.checkpoint_id(origin) != state["initial"] or w.version() != state["source"]):
        raise ValueError("Overnight run or incumbent mismatch")
    table = {c["label"]: c["digests"] for c in report["checkpoints"]}
    starts, archive, designs = [], [], []
    for rep in range(1, REPS+1):
        idx = starting(report, rep)
        for g in range(8,65,8):
            label = f"{rep}-{g:02d}"
            frozen = a.read(home/(label+".json"))
            if [a.checkpoint_id(p) for p in frozen] != table[label] or frozen[0]!=base:
                raise ValueError("Unverified checkpoint")
            if g < 64:
                archive.append(frozen[1+(g//8-1)%3])
        current = frozen[1:] if key=="longer" else [frozen[idx+1]]*3
        starts.append(current)
        designs.append(schedule(plan["number"], rep, n))
    manifest = dict(plan=dict(plan, openings=60), parent=state["digest"], source=state["source"],
                    starting=[[a.checkpoint_id(p) for p in group] for group in starts],
                    archive=[a.checkpoint_id(p) for p in archive], designs=designs,
                    files={Path(p).name:w.sim.P.sha(Path(p)) for p in
                           (__file__,m.__file__,rw.__file__,en.__file__,m.l.__file__,ar.__file__)})
    w.frozen(root/"batch.json", manifest)
    w.frozen(root/"initial.json", starts)
    return base, origin, starts, archive, manifest


def run(root, source, plan, workers, size, stop, replica, prepared):
    base, origin, starts, archive, manifest = prepared
    rep = replica
    design = manifest["designs"][rep-1]
    key = plan["preset"]
    arms = ARMS[key]
    n = plan["generations"]
    report = dict(plan=manifest["plan"], manifest=manifest, phase="practice", arms=arms,
                  replicate=rep, generation=0, workers=workers, rounds=[], checkpoints=[],
                  timings=[], goals=goals(n), window=a.read(root/"window.json"))
    output = root/f"seed-{rep}"
    path = output/"review.json"
    seen, measured = set(), {}
    def panel(phase, name, seed, count, chunk, pool, pairs, opening=False):
        seeds = set(range(seed, seed+count))
        if seen.intersection(seeds):
            raise ValueError("Reused opening")
        seen.update(seeds)
        report.update(phase=phase, stage=name)
        a.write(path, report)
        if stop():
            raise a.Paused
        folder = root / name
        batches = (en if opening or phase == "practice" else ar).blocks(seed, count, chunk)
        cached = {b[2]+j for b in batches if a.destination(folder, b).exists() for j in range(b[3])}
        started = time()
        start = monotonic()
        rows = w.play(folder, batches, pool, pairs, workers, stop, held=True)
        seconds = monotonic()-start
        fresh = [x for x in rows if x["seed"] not in cached]
        ticks = sum(x["ticks"] for x in fresh)
        timing = folder / "timing.json"
        if not timing.exists():
            a.write(timing, dict(phase=phase, name=name, started=started, seconds=seconds, fights=len(fresh),
                                 ticks=ticks, tps=ticks/seconds, cached=len(rows)-len(fresh)))
        report["timings"].append(a.read(timing))
        times = report["timings"]
        duration = sum(t["seconds"] for t in times)
        total = sum(t["ticks"] for t in times)
        report["meter"] = dict(ticks=total, seconds=duration, tps=total/duration,
                               fights=sum(t["fights"] for t in times))
        starts = {}
        for row in rows:
            identity = [row[k] for k in ("level", "kit", "opening", "loadout")]
            if starts.setdefault((row["seed"], row["side"]), identity) != identity:
                raise ValueError("Unmatched Wilderness opening")
            if opening:
                sc = en.scene(row["seed"])
                if sc != row["scene"] or row["requested"] != (sc["request"] if sc["kind"] == "logout" else None):
                    raise ValueError("Incorrect encounter or logout timing")
        data = [en.as_attacker(x) for x in rows] if opening else rows
        if phase=="validation":
            for i, arm in enumerate(["incumbent"]+arms):
                measured.setdefault(arm, {})["opening" if opening else "matched"] = metrics(
                    [x for x in data if x["actor" if opening else "trial"] == i])
        return data

    with a.exclusive(output):
        if path.exists() and a.read(path)["phase"] == "review":
            return
        try:
            with rw.r.runner.Scheduler(size) as scheduler, patch.object(a, "simulate", scheduler.simulate):
                current = starts[rep-1]
                stale = [0]*3
                for g in range(n+1):
                    report["generation"] = g
                    label = f"{rep}-{g:02d}"
                    if g:
                        seed = design["training"][g-1]
                        if key == "longer":
                            import overnight
                            # Keep the readiness control intact. Do not apply the initial bias twice.
                            current, rec = overnight.train(panel, root, f"{rep}-{g+64:02d}", seed,
                                                           current, origin, base, rep)
                        else:
                            current, rec = training(panel, root, label, seed, current, origin,
                                                    base, rep, arms, stale, archive)
                        report["rounds"].append(rec)
                    if g % 8 == 0:
                        check = design["panels"][g//8]
                        if key == "longer":
                            check = dict(check, generation=g+64)
                            label = f"{rep}-{g+64:02d}"
                        measured = {}
                        result = m.evaluate(panel, root, label, check, current, origin, base, arms)
                        report["checkpoints"].append(dict(result, observed=measured))
                for phase, count in report["goals"].items():
                    if sum(t["fights"]+t["cached"] for t in report["timings"]
                           if t["phase"]==phase) != count//REPS:
                        raise ValueError("Incomplete continuation budget")
                report.update(phase="review", outcome="benchmarked", stage=None)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(path, report)
