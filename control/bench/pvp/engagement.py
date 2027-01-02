"""Pre-contact Wilderness training. The candidate always initiates, in both seats."""
from collections import Counter, defaultdict
from itertools import product
from math import fsum
from pathlib import Path
from random import Random
from time import monotonic
from unittest.mock import patch

import rewards as rw

ar, w, a, l = rw.ar, rw.w, rw.a, rw.l
KEY = "engagement"
# The first revision required a non-freezing attack even if none was legal.
# Only validation and telemetry changed. Keep the original manifest intact.
PRIOR_RUNNER = "b168aadd776ea14053934f0a77a25c14d1898269b25cb001408ad2e2d4aeed7e"
SCENES = ("ambush", "surprise", "logout", "counter", "fight")
OPENERS = ("learned", "attack", "freeze")
CELLS = tuple(product(rw.ARMS, OPENERS))
ARMS = ["-".join(x) for x in CELLS]
HOLDS = (1572, 1582, 1592, 12861, 12871, 12881, 12891)
GOALS = dict(practice=28800, validation=6240, referee=13440)


def schedule(number, rep):
    if type(number) is not int or not 1 <= number <= 999 or rep not in (0, 1):
        raise ValueError("Invalid engagement reservation")
    start = 3810000000 + 8000*number + 4000*rep
    return dict(training=[start+80*i for i in range(1, 13)],
                panels=[dict(generation=g, matched=start+2000+400*i, count=160 if g == 12 else 40)
                        for i, g in enumerate((0, 4, 8, 12))])


def scene(seed):
    # Every five consecutive starts within a level cover all five behaviors.
    order = list(SCENES)
    Random(seed//5).shuffle(order)
    rng = Random(seed ^ 0xCCA745)
    return dict(kind=order[seed % 5], gap=rng.choice((2, 3, 5, 7, 10)),
                axis=rng.choice((-1, 0, 1)), delay=rng.randint(1, 4),
                turn=rng.randint(2, 6), request=rng.randrange(3), lane=rng.randrange(40))


def blocks(seed, n, chunk):
    if seed % 10 or n % 10 or (n//2) % chunk:
        raise ValueError("Unbalanced encounter panel")
    return [("wilderness", "escape"+str(level), seed+i*n//2+j, chunk)
            for i, level in enumerate((22, 30)) for j in range(0, n//2, chunk)]


def stage(root, engines, ps, init, original):
    output = original(root, engines, ps, init)
    lock = root / w.sim.P.LOCK
    edit = a.b.bench.edit
    edit(lock/'mixed-fixture.ts', [
        ("import { wilderness }", "import { southStep } from './arena-map.js';\nimport { wilderness }"),
        ("const fight = mono ? fullCombat({...config,", "const fight = mono ? fullCombat({...config,opening:arch.opening,openingAudit:probe.metrics,"),
        ("if (!entered) return defending ? null : {attack:other.slot};", """
            if (defending) {
                const s = meta.scene;
                const delay = s.kind==='surprise' ? s.delay : s.kind==='logout' ? s.request+1 : 0;
                const run = s.kind==='counter' ? s.turn : s.kind==='fight' ? 0 : 8;
                if (t < delay + run) {
                    probe.metrics.intent[2]++;
                    probe.metrics.withdrawing = true;
                    if (t < delay) return null;
                    const act = {walk:southStep(v.x,v.z)};
                    used(t,act);
                    return act;
                }
            }"""),
        ("orders.extras.forEach(send);", """if (!defending && t===0) {
                const x=orders.primary;
                probe.metrics.first=x && 'cast' in x ? x.component : x ? Object.keys(x)[0] : 'wait';
            }
            orders.extras.forEach(send);""")])
    # The scripted target transitions to its selected specialist immediately.
    edit(lock/'wilderness.ts', [("const choice = previous !== undefined",
                                "const choice = weights[2][0]===1 ? 2 : previous !== undefined")])
    edit(lock/'v15.ts', [
        ("if (value > best) {", """if(t===0 && config.opening==='attack' && 'attack' in action) {
                config.openingAudit.offense=true;
                value+=1e6;
            }
            if (value > best) {"""),
        ("offer((spell.freeze ? hold : magic)", """if (t===0 && config.openingAudit && spell.freeze) config.openingAudit.available=true;
                if (t===0 && config.opening==='attack' && !spell.freeze) config.openingAudit.offense=true;
                offer((t===0 && config.opening==='freeze' && spell.freeze || t===0 && config.opening==='attack' && !spell.freeze ? 1e6 : 0) + (spell.freeze ? hold : magic)""")])
    edit(lock/'pvp.ts', [
        ("mixed.development ? 320 : 3000", "mixed.development ? 320 : 600"),
        ("const outfitted = (i: number)", """
        const s = mixed.meta.scene;
        // Stay inside the same Wilderness level, with the same geometry for every arm.
        const dz = s.axis * Math.min(5, s.gap);
        const z = 3520 + (studyLevel-1)*8 + (dz<0 ? -dz : 0) + 1;
        for (let i=0; i<40; i++) {
            const x = 3080 + (s.lane+i)%40;
            const ok = (x1,z1,x2,z2) => isLineOfWalk(0,x1,z1,x2,z2) && isLineOfSight(0,x1,z1,x2,z2);
            if (ok(x,z,x+s.gap,z+dz) && ok(x+s.gap,z+dz,x,z)) {
                lane={x,z};
                break;
            }
        }
        if (!lane) throw Error('No clear encounter lane '+seed);
        const outfitted = (i: number)"""),
        ("lane.x + i * 3", "lane.x + i * s.gap"),
        ("p.z = lane.z;", "p.z = lane.z + i * dz;"),
        ("lane.x + 3 * i", "lane.x + i * s.gap"),
        ("lane ? lane.z :", "lane ? lane.z + i * dz :"),
        ("const logged = stairs && match && players[1-match.side].slot === -1;", """
            const target = players[match.side];
            const logged = target.slot === -1;
            if (logged) {
                if (sample.requested !== frame-1 || !target.loggingOut || World.getTotalPlayers() !== 1 ||
                    target.preventLogoutUntil > World.currentTick-1) throw Error('Unverified early logout');
                sample.logoutProof = {seat:match.side, accepted:true, request:frame-1};
                sample.early = true;
            }
            const hold=Number(target.getVar(42));
            if (hold>0 && hold>=World.currentTick) sample.firstHeld ??=frame;
            if (target.preventLogoutUntil>World.currentTick) sample.firstLock ??=frame;
            if (!frame && views[match.side].foe.distance!==s.gap) throw Error('Incorrect opening gap');
            """),
        ("if (logged) {\n                const foe = players[1-match.side];",
         "if (logged && stairs) {\n                const foe = players[1-match.side];"),
        ("!(logged && i !== match!.side)", "!(logged && i === match!.side)"),
        ("let leaving: number[] | undefined;", "let coldGap=0; let leaving: number[] | undefined;"),
        ("if (normal === 'draw') normal = null;", """
                coldGap=normal==='draw' && !windows[match.side].combatLocked ? coldGap+1 : 0;
                if (normal === 'draw') normal = null;"""),
        ("const outcome = (logged ?", """
            if (coldGap===11 && !normal && !logged) {
                runnerSeat=match.side;
                escapeWindow=windows[runnerSeat];
                sample.cold=true;
                normal='draw';
            }
            const outcome = (logged ?"""),
        ("if (audit) audit.cycle();", """if (s.kind==='logout' && frame===s.request) {
                sample.requested=frame;
                clients[match.side].buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, 2458 >> 8, 2458 & 255]));
            }
            if (audit) audit.cycle();""")])
    return output


def verify_offense(first, offered):
    # When only a freezing spell or movement is legal the network acts freely.
    if offered and first in HOLDS+("walk", "wait"):
        raise ValueError("Missed available non-freezing offense")


def worker(folder, block, pool, history):
    original, make = ar.stage, w.sim.fixtures
    ending, simulate = w.sim.ending, w.sim.simulate
    captured = []

    def build(*args):
        return stage(*args, original)

    def fixtures(cell, first, n, policies, pairs, held):
        games, nets = make(cell, first, n, policies, pairs, not folder.name.startswith("round-"))
        for g in games:
            seed, m = g["seed"], g["mixed"]
            s = scene(seed)
            m["meta"]["scene"] = s
            m["simultaneous"] = True
            role = 0 if s["kind"] in ("fight", "counter") else 2
            m["policies"] = [w.specialist(pool[0], role)["intent"], *policies[1:]]
            # Vary runes independently of the scene. Remove the required
            # water (Ancients) or nature (Standard) stack on one in five starts.
            if Random(seed ^ 0xBC8FA).randrange(5) == 0:
                kit = m["attacker"]
                omit = 555 if kit["ancient"] else 561
                kit = dict(kit, pack=[pair for pair in kit["pack"] if pair[0] != omit])
                m["attacker"] = kit
        return games, nets

    def capture(raw):
        sample = raw["sample"]
        ag = sample["rivalFull"]["parity"]
        info = {k: sample.get(k) for k in ("firstLock", "firstHeld", "requested", "cold", "early")}
        info.update(first=ag["first"], available=ag.get("available", False))
        if pool[int(raw["rival"])]["arch"]["opening"] == "attack":
            verify_offense(info["first"], ag.get("offense", False))
        captured.append(info)
        if info["early"] or info["cold"]:
            proof = sample["logoutProof"]
            if raw["outcome"] != "logout" or not proof["accepted"] or proof["seat"] != raw["side"]:
                raise ValueError("Missing target logout proof")
            return "escape"
        return ending(raw)

    def annotate(*args):
        rows = simulate(*args)
        for row, info in zip(rows, captured, strict=True):
            row.update(info, scene=scene(row["seed"]))
        return rows

    with patch.object(ar, "stage", build), patch.object(w.sim, "fixtures", fixtures), \
            patch.object(w.sim, "ending", capture), patch.object(w.sim, "simulate", annotate):
        rw.worker(folder, block, pool, history)


def as_attacker(row):
    # Simulator receipts retain the target as "trial". Only score the aggressor.
    end = dict(win="death", death="win", escape="opponentEscape", opponentEscape="escape")
    return dict(row, end=end.get(row["end"], row["end"]), hp=row["hp"][::-1],
                healing=row["healing"][::-1], actor=row["rival"]-1)


def opened(policy, opener):
    return dict(policy, arch=dict(policy["arch"], opening=opener))


def select(rows, pool):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["actor"]].append(row)
    if set(grouped) != set(range(len(CELLS)*5)) or any(len(g) != 20 for g in grouped.values()):
        raise ValueError("Unmatched engagement budgets")
    current, results = [], {}
    for i, (arm, opener) in enumerate(CELLS):
        totals = [round(fsum(rw.reward(row, arm) for row in grouped[j]), 12)
                  for j in range(5*i, 5*i+5)]
        slot = totals.index(max(totals))
        winner = pool[1+5*i+slot]
        if winner["arch"]["opening"] != opener:
            raise ValueError("Wrong opening policy")
        current.append(winner)
        results[ARMS[i]] = dict(slot=slot, totals=totals, policy=a.checkpoint_id(winner["arch"]))
    return current, results


def score(group):
    return dict(n=len(group), kills=sum(x["end"] == "win" for x in group),
                deaths=sum(x["end"] in ("death", "double") for x in group),
                double=sum(x["end"] == "double" for x in group),
                escaped=sum(x["end"] == "opponentEscape" for x in group),
                left=sum(x["end"] == "escape" for x in group),
                mutual=sum(x["end"] == "mutual" for x in group),
                timeout=sum(x["end"] == "timeout" for x in group),
                requested=sum(x["requested"] is not None for x in group),
                early=sum(bool(x["early"]) for x in group),
                available=sum(x["available"] for x in group),
                freeze=sum(x["first"] in HOLDS for x in group),
                held=sum(x["firstHeld"] is not None and x["firstHeld"] <= 4 for x in group),
                idle=sum(x["first"] in ("walk", "wait") for x in group))


def evaluate(panel, root, label, design, current, base, start):
    final = design["generation"] == 12
    phase = "referee" if final else "validation"
    name = phase+"-engage-"+label
    w.frozen(root/(label+".json"), current)
    models = current+[opened(start, "learned")]
    names = ARMS+["initial"]
    if final:
        # Cross over ONLY the first decision of each unrestricted finalist.
        for i, (reward, opening) in enumerate(CELLS):
            if opening == "learned":
                for alt in ("attack", "freeze"):
                    models.append(opened(current[i], alt))
                    names.append(reward+"-replay-"+alt)
    rows = panel(phase, name, design["matched"], design["count"], 2, [base]+models)
    scores, paired = {}, {}
    for i, arm in enumerate(names):
        group = [x for x in rows if x["actor"] == i]
        scores[arm] = dict(all=score(group))
        for kind in SCENES:
            scores[arm][kind] = score([x for x in group if x["scene"]["kind"] == kind])
        if final:
            # Signed seat-pair totals per seed for paired cross-host resampling.
            wins = Counter(x["seed"] for x in group if x["end"] == "win")
            paired[arm] = "".join(str(wins[k]) for k in range(design["matched"], design["matched"]+design["count"]))
    if not design["generation"]:
        for i in range(3):
            if any(scores[arm] != scores[names[i]] for arm in ARMS[i::3]):
                raise ValueError("Unmatched starting policies")
    w.finish(root/name, dict(games=len(rows), scores=scores))
    return dict(label=label, design=design, scores=scores, paired=paired,
                scenes=[scene(seed)["kind"] for seed in range(design["matched"], design["matched"]+design["count"])],
                digests={k:a.checkpoint_id(p["arch"]) for k,p in zip(names, models, strict=True)})


def run(root, source, plan, workers, size, stop):
    if plan["generations"] != 12 or plan["preset"] != KEY:
        raise ValueError("Unexpected engagement budget")
    state = a.read(source / "state.json")
    base, origin = state["champion"], state["origin"]
    if (a.checkpoint_id(base) != state["digest"] or a.checkpoint_id(origin) != state["initial"]
            or state["source"] != w.version()):
        raise ValueError("Source checkpoint mismatch")
    number = plan["number"]
    initial, method = rw.c.start(base, root, 993 if number == 991 else number)
    designs = [schedule(number, k) for k in range(2)]
    manifest = dict(plan=dict(plan, openings=10), parent=state["digest"], origin=state["initial"],
                    source=state["source"], runner=w.sim.P.sha(Path(__file__)),
                    reward=w.sim.P.sha(Path(rw.__file__)), learning=w.sim.P.sha(Path(l.__file__)), architecture=w.sim.P.sha(Path(ar.__file__)),
                    checkpoint=rw.c.CHECKPOINT, policy=rw.c.POLICY, method=method, designs=designs)
    report = dict(plan=manifest["plan"], manifest=manifest, phase="practice", arms=ARMS,
                  workers=workers, rounds=[], checkpoints=[], timings=[], goals=GOALS)
    path = root / "review.json"
    seen = set()

    def panel(phase, name, seed, count, chunk, pool):
        seeds = set(range(seed, seed+count))
        if seen.intersection(seeds):
            raise ValueError("Reused opening")
        seen.update(seeds)
        report.update(phase=phase, stage=name)
        a.write(path, report)
        if stop():
            raise a.Paused
        folder = root / name
        batches = blocks(seed, count, chunk)
        pairs = [(0, k) for k in range(1, len(pool))]
        cached = {b[2]+j for b in batches if a.destination(folder, b).exists() for j in range(b[3])}
        start = monotonic()
        rows = w.play(folder, batches, pool, pairs, workers, stop, held=True)
        seconds = monotonic()-start
        fresh = [x for x in rows if x["seed"] not in cached]
        ticks = sum(x["ticks"] for x in fresh)
        timing = folder / "timing.json"
        if not timing.exists():
            a.write(timing, dict(phase=phase, name=name, seconds=seconds, fights=len(fresh),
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
            sc, op = row["scene"], pool[row["rival"]]["arch"]["opening"]
            if sc != scene(row["seed"]) or (row["requested"] != (sc["request"] if sc["kind"] == "logout" else None)):
                raise ValueError("Incorrect encounter or logout timing")
            if op == "freeze" and row["available"] and row["first"] not in HOLDS:
                raise ValueError("Missed available freeze")
        return [as_attacker(x) for x in rows]

    with a.exclusive(root):
        previous = root / "manifest.json"
        if previous.exists() and a.read(previous).get("runner") == PRIOR_RUNNER:
            w.frozen(previous, dict(manifest, runner=PRIOR_RUNNER))
            w.frozen(root / "validation-revision.json", dict(previous=PRIOR_RUNNER, runner=manifest["runner"]))
            report["priorRunner"] = PRIOR_RUNNER
        else:
            w.frozen(previous, manifest)
        if path.exists() and a.read(path)["phase"] == "review":
            return
        try:
            with rw.r.runner.Scheduler(size) as scheduler, patch.object(a, "simulate", scheduler.simulate):
                w.frozen(root/"initial.json", initial)
                for rep, d in enumerate(designs, 1):
                    report.update(replicate=rep, generation=0)
                    current = [opened(initial, op) for _, op in CELLS]
                    for g in range(13):
                        report["generation"] = g
                        label = f"{rep}-{g:02d}"
                        if g:
                            seed = d["training"][g-1]
                            pool = [q for p in current for q in l.candidates(p, seed, g-1)]
                            pool.insert(0, origin)
                            name = "round-engage-"+label
                            rows = panel("practice", name, seed, 10, 1, pool)
                            current, selection = select(rows, pool)
                            record = dict(label=label, games=len(rows), selection=selection)
                            w.finish(root/name, record)
                            w.frozen(root/name/"winners.json", current)
                            report["rounds"].append(record)
                        if g % 4 == 0:
                            result = evaluate(panel, root, label, d["panels"][g//4],
                                              current, origin, initial)
                            report["checkpoints"].append(result)
                for phase, goal in GOALS.items():
                    if sum(t["fights"]+t["cached"] for t in report["timings"] if t["phase"] == phase) != goal:
                        raise ValueError("Incomplete engagement budget")
                report.update(phase="review", outcome="benchmarked", stage=None)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(path, report)
