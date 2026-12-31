"""Independent paired holdout for the v15 controller update. Never imports a trainer."""

import argparse
import gzip
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np

import learn
import stride_stable_referee as released
from browser_qualifier import pair
from stride_next_referee import (
    ROOT,
    arena_schedule,
    browser_schedule,
    bt,
    digest,
    prior,
    read,
)
from v15_duel import STAFF

OUT = ROOT / "freeze-parity-referee"
REPO = ROOT.parents[2]
LOCK = Path("server/engine/tools/lockstep")
DUEL = Path("server/engine/test/sim/browser-qualification.sim.ts")
BASE = "f252d5ab6b288a2c863a3bf966d570385578a86f"
DESIGN = {
    "arena": bt.blocks(4120000000, 64),
    "wilderness": bt.blocks(4121000000, 64),
    "duel": [("duel", 4122000000, 96), ("staff", 4122001000, 32)],
}
WEIGHTS = read(released.MODEL)


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


# Test-only observations. Never made available to the controller.
OBS = """
function parity(p, foe) {
    const metrics = {rooted:0, under:0, stacked:0, adjacent:0, snare:0, entangle:0, blitz:0, barrage:0, bind:0, adjacentSnare:0};
    let overlap = false, rooted = false;
    return {metrics, frame(now:number) {
        const locked = Number(foe.getVar(42)) >= now && Number(foe.getVar(42)) > 0;
        const onTile = foe.x === p.x && foe.z === p.z;
        if(locked && !rooted) metrics.rooted++;
        if(locked && !overlap && onTile) metrics.stacked++;
        overlap=onTile;
        rooted=locked;
    }, action(a) {
        const gap = Math.max(Math.abs(p.x-foe.x),Math.abs(p.z-foe.z));
        if(rooted && a.walk && gap===1 && a.walk[0]===foe.x && a.walk[1]===foe.z) metrics.under++;
        if('cast' in a) {
            const k=({1572:'bind',1582:'snare',1592:'entangle',12871:'blitz',12891:'barrage'})[a.component];
            if (k) {
                metrics[k]++;
                if(gap===1) { metrics.adjacent++; if(k==='snare') metrics.adjacentSnare++; }
            }
        }
    }};
}
"""


def patch(path, edits):
    s = path.read_text()
    for old, new in edits:
        if s.count(old) != 1:
            raise ValueError(old)
        s = s.replace(old, new)
    path.write_text(s + "\n" + OBS)


def stage(root, base, current):
    # Shadow both entry points. The opponent always uses the archived module tree.
    engine = root / "server/engine"
    for folder in (
        "",
        "server",
        "server/engine",
        "server/engine/test",
        "server/engine/test/sim",
        "server/engine/tools",
    ):
        d = root / folder
        d.mkdir(exist_ok=True, parents=True)
        for child in (REPO / folder).iterdir():
            rel = child.relative_to(REPO)
            if rel in (*LOCK.parents, LOCK, *DUEL.parents, DUEL):
                continue
            (d / child.name).symlink_to(child)
    shutil.copy2(REPO / DUEL, root / DUEL)
    old = root / LOCK.parent / "prior"
    for target in (old, root / LOCK):
        shutil.copytree(REPO / LOCK, target)
        if target == old or not current:
            if base:
                shutil.copytree(base / LOCK, target, dirs_exist_ok=True)
            else:
                files = subprocess.check_output(
                    ["git", "ls-tree", "--name-only", BASE, str(LOCK) + "/"],
                    cwd=REPO,
                    text=True,
                )
                for f in files.splitlines():
                    (target / Path(f).name).write_bytes(
                        subprocess.check_output(
                            ["git", "show", BASE + ":" + f], cwd=REPO
                        )
                    )
    patch(
        root / LOCK / "mixed-fixture.ts",
        [
            (
                "import { arenaRouteContact }",
                "import { fullCombat as oldFull } from '../prior/full-combat.js';\nimport World from '#/engine/World.js';\nimport { arenaRouteContact }",
            ),
            (
                "const fighter = fullCombat(config);",
                "const fighter = (defending ? fullCombat : oldFull)(config); const probe=parity(p,other);",
            ),
            ("actionDigest: 0,", "parity: probe.metrics, actionDigest: 0,"),
            ("counts.orders++;", "probe.action(a); counts.orders++;"),
            (
                "const weapon = v.weapon ?? -1;",
                "probe.frame(World.currentTick); const weapon = v.weapon ?? -1;",
            ),
        ],
    )
    patch(
        root / LOCK / "pvp.ts",
        [
            (
                "import { MemoryClient, observe, bufferAction }",
                "import { observe as oldObserve } from '../prior/duel-client.js';\nimport { MemoryClient, observe, bufferAction }",
            ),
            (
                "players.map((p, i) => observe(p, players[1 - i]",
                "players.map((p, i) => (i === match?.side ? observe : oldObserve)(p, players[1 - i]",
            ),
        ],
    )
    patch(
        root / DUEL,
        [
            (
                "import { observe }",
                "import { observe as oldObserve } from '../../tools/prior/duel-client.js';\nimport { observe }",
            ),
            (
                "=> observe(p, q, true,",
                "=> (p === a ? oldObserve : observe)(p, q, true,",
            ),
            (
                "assert.ok(!game.weights && !game.adaptive);",
                "assert.ok(game.weights?.length === 6368 && !game.adaptive);",
            ),
            (
                "import { fullCombat } from '../../tools/lockstep/full-combat.js';",
                "import { fullCombat } from '../../tools/prior/full-combat.js';",
            ),
            (
                "unifiedPolicy('deathmatch', 50)",
                "unifiedPolicy('deathmatch', 50, game.weights)",
            ),
            ("let actionDigest = 0;", "const watch=parity(b,a);let actionDigest = 0;"),
            (
                "const orders = rival.step(",
                "watch.frame(World.currentTick);const orders = rival.step(",
            ),
            ("counts.orders++;", "watch.action(action); counts.orders++;"),
            ("...receipt, ...probe", "...receipt, ...probe, parity:watch.metrics"),
        ],
    )
    return engine


def fixtures(panel, cell, first, n):
    if panel == "arena":
        games, nets = arena_schedule(
            {"stride": WEIGHTS, "v14": read(prior.browser.MODEL)},
            "arena",
            cell,
            first,
            n,
        )
        games = [g for g in games if g["candidate"] == "stride" and g["rival"] == "v14"]
    else:
        games, nets = browser_schedule(
            {"v14": WEIGHTS, "reversal": None}, 50, cell, first, n
        )
        games = [g for g in games if g["candidate"] == "v14"]
    for g in games:
        m = g["mixed"]
        m.update(
            opponent="v14",
            rivalBackbone=m["backbone"],
            rivalWeights=WEIGHTS["weights"],
            rivalContactRoutes=False,
        )
        g["rival"] = "stride"
    return games, nets


def field(root, panel, block):
    cell, first, n = block
    with tempfile.TemporaryDirectory() as tmp:
        path, games = bt.batch(
            Path(tmp), panel, [block], lambda *args: fixtures(panel, *args), 2
        )
        with gzip.open(path) as f:
            for g, record, r in zip(
                games,
                prior.shared.prior.collect(
                    path, games, "anchor" if panel == "arena" else "browser", {}
                ),
                map(json.loads, f),
                strict=True,
            ):
                a = r["sample"]["full"]
                yield dict(
                    panel=panel,
                    cell=cell,
                    seed=g["seed"],
                    side=g["side"],
                    opening=r["sample"]["frames"][0][:4],
                    kit=digest([g["mixed"]["defender"], g["mixed"]["attacker"]]),
                    ticks=r["ticks"],
                    win=record["win"],
                    dead=record["dead"],
                    timeout=int(record["result"] == "timeout"),
                    result=record["result"],
                    survived=record["survived"],
                    away=record["disengaged"],
                    score=record["utility"] / 10,
                    violations=record["violations"],
                    errors=a["targetErrors"],
                    skull=record["skull"],
                    premature=record["premature"],
                    unconfirmed=record["unconfirmedContact"],
                    noContact=record["noContact"],
                    casts=a["cast"],
                    actions=a["actionDigest"],
                    **a["parity"],
                )


def duels(engine, block, customize=None):
    cell, first, n = block
    games = [
        dict(
            seed=seed,
            arm="v14",
            rival="v14",
            defender=a,
            attacker=b,
            safety=50,
            unified=True,
            weights=WEIGHTS["weights"],
            side=side,
            settle=True,
            staffProbe=True,
        )
        for seed, side in product(range(first, first + n), (0, 1))
        for a, b in [((STAFF, STAFF) if cell == "staff" else pair(seed))]
    ]
    if customize is not None:
        games = customize(games)
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = Path(tmp) / "spec.json", Path(tmp) / "result.jsonl"
        src.write_text(json.dumps(games, separators=(",", ":")))
        r = subprocess.run(
            [
                "bun",
                str(engine / "test/sim/browser-qualification.sim.ts"),
                str(src),
                str(dst),
            ],
            cwd=engine,
            env=dict(os.environ, NODE_ENV="test"),
            capture_output=True,
            text=True,
        )
        if r.returncode:
            raise RuntimeError(r.stdout[-400:] + r.stderr[-1000:])
        with dst.open() as f:
            for g, r in zip(games, map(json.loads, f), strict=True):
                if (
                    any(g[k] != r[k] for k in ("side", "seed", "arm"))
                    or r["policySafety"] != 50
                    or r["parity"]["snare"] != r["snareRequests"]
                    or r["adjacentRequests"] != r["parity"]["adjacentSnare"]
                ):
                    raise ValueError("Duel mismatch")
                yield dict(
                    panel="duel",
                    cell=cell,
                    seed=r["seed"],
                    side=r["side"],
                    opening=r["opening"],
                    kit=digest([g["defender"], g["attacker"]]),
                    ticks=r["ticks"],
                    win=r["win"],
                    dead=r["dead"],
                    timeout=r["timeout"],
                    result="timeout" if r["timeout"] else "ko",
                    survived=r["win"],
                    away=0,
                    score=r["win"],
                    violations=r["unconfirmed"],
                    errors=r["targetErrors"],
                    skull=0,
                    premature=0,
                    unconfirmed=r["unconfirmed"],
                    noContact=int(r["contact"] < 0),
                    casts=r["casts"],
                    actions=r["actionDigest"],
                    **r["parity"],
                )


def save(path, data):
    payload = json.dumps(
        data, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    path.write_bytes(gzip.compress(payload, compresslevel=6, mtime=0))


def run(name, base):
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        p = Path(temp)
        engine = stage(p, base, name == "updated")
        module = learn.run.__globals__
        previous = module["ROOT"]
        module["ROOT"] = p

        def batch(panel):
            rows = []
            for block in DESIGN[panel]:
                rows.extend(
                    duels(engine, block) if panel == "duel" else field(p, panel, block)
                )
                print(name, panel, block, len(rows), flush=True)

            return rows

        try:
            with ThreadPoolExecutor(3) as pool:
                rows = sum(pool.map(batch, DESIGN), [])
        finally:
            module["ROOT"] = previous
        save(OUT / (name + ".json.gz"), rows)


# Direct frames hold positions and equipment fixed until the first cast. A
# synthetic hit then tests the movement sequence, separately from engine wins.
PROBE = """
import {fullCombat} from './tools/lockstep/full-combat.js';
import {strideStablePolicy} from '../webclient/src/bot/stride-stable-candidate.js';
import {readFileSync} from 'node:fs';
const specs = JSON.parse(readFileSync(process.argv[2],'utf8'));
const result=[];
for(const [kit,venue,m,hit,gear] of specs){
  const duel=venue==='duel',arena=venue==='arena';
  const actor=fullCombat({...strideStablePolicy('deathmatch',50),mode:'deathmatch',seat:0,opponent:23,
    map:{walk:()=>true,sight:()=>true},duel:duel?{minZ:3244,inside:(x,z)=>x>=3333&&x<=3357&&z>=3244&&z<=3258}:undefined});
  let x=duel?3345:3107,z=duel?3250:3753;
  const foeX=x+1,foeZ=z,worn=Array(14).fill(-1);
  for(const [i,id] of Object.entries(gear.worn))worn[+i]=id;
  const pack=gear.pack.flatMap(([id,n])=>id===385?Array.from({length:n},()=>[385,1]):[[id,n]]).map(([id,n],i)=>[i,id,n]);
  let cast=-1,spell=0,under=-1,release=-1,opener=null;
  const trace=[];
  for(let t=0;t<16;t++){
    const impact=t===cast+1&&cast>=0;
    const overhead=m==='switch'?(t?8:32):m==='melee'?8:0;
    const effect=impact&&hit?({1582:180,1592:179,12871:367,12891:369})[spell]:undefined;
    const v={x,z,foeX,foeZ,weapon:worn[3],worn,pack,slot:0,spare:4151,food:pack.filter(s=>s[1]===385).map(s=>s[0]),hp:99,maxHp:99,points:70,active:[],dead:false,
    foe:{index:23,distance:Math.max(Math.abs(x-foeX),Math.abs(z-foeZ)),hp:null,maxHp:null,weapon:4151},overhead,hits:[],
    magic:kit==='snare'?50:99,ancient:gear.ancient,allowArea:arena,prayerLevel:70,rules:{},canWear:()=>true,authorized:true,castObserved:impact,
    signals:{castEffect:effect},iceImpact:effect===367?24:effect===369?32:undefined};
    if(impact&&gear.ancient)pack.find(s=>s[1]===565)[2]-=2;
    const a=actor.step(t,v).primary;
    trace.push(a?.cast!==undefined?a.component:a?.walk?'walk':a?.attack!==undefined?'attack':'wait');
    if(!t)opener=trace[0];
    if(cast<0 && a?.cast!==undefined){cast=t;spell=a.component;}
    if(a?.walk && cast>=0){
       [x,z]=a.walk;
       if(x===foeX&&z===foeZ&&under<0) under=t;
       else if(under>=0&&(x!==foeX||z!==foeZ)){release=t;break;}
    }
    if(cast>=0&&t>=cast+5)break;
  }
  result.push({kit,venue,prayer:m,hit,opener,cast,spell,under,release,trace});
}
console.log(JSON.stringify(result));
"""


def probe(engine):
    exact = fixtures("arena", "deathmatch30", DESIGN["arena"][1][1], 1)[0][0]["mixed"][
        "defender"
    ]
    kits = {
        "snare": STAFF,
        "entangle": dict(STAFF, pack=[[4151, 1], [561, 16], [557, 20], [385, 2]]),
        "ancient": exact,
    }
    specs = [
        [kit, venue, prayer, hit, kits[kit]]
        for kit, venue, prayer, hit in product(
            kits,
            ["arena", "wilderness", "duel"],
            ["none", "switch", "melee"],
            [True, False],
        )
        if venue != "arena" or kit == "ancient"
    ]
    (engine / "probe.ts").write_text(PROBE)
    (engine / "probe.json").write_text(json.dumps(specs))
    return json.loads(
        subprocess.check_output(["bun", "probe.ts", "probe.json"], cwd=engine)
    )


PLAN = "066a8e11bd97d40b13e5d94d4794380b2aa9e11c18a9e708448ce36e73b60504"
ARMS = ("original", "updated")
FILES = (
    "combat-items",
    "combat-loadout",
    "combat-session",
    "duel-client",
    "duel-combat",
    "fleet-fixture",
    "full-combat",
    "ice-effects",
    "ice",
    "mixed-fixture",
    "saradomin",
    "tactics",
    "tide",
)


def hashes(folder):
    return {k: sha(folder / LOCK / (k + ".ts")) for k in FILES}


def check_schedule():
    all_seeds = prior.starts(DESIGN)
    if len(set(all_seeds)) != 640 or len(all_seeds) != 640 or digest(DESIGN) != PLAN:
        raise ValueError("Changed schedule")
    if (
        sha(released.MODEL) != released.RELEASE.sha256
        or len(WEIGHTS["weights"]) != 6368
    ):
        raise ValueError("Changed model")
    for study in (*released.EARLIER, released.RELEASE):
        if set(all_seeds).intersection(
            study.seeds + read(study.model.with_name("training.json"))["seeds"]
        ):
            raise ValueError("Seed reuse")


def audit():
    check_schedule()
    used = read(prior.browser.MODEL.with_name("training.json"))["seeds"]
    for panel, blocks in DESIGN.items():
        first = blocks[0][1]
        design = {panel: bt.blocks(first, 192)}
        if not set(prior.starts({panel: blocks})) < set(prior.starts(design)):
            raise ValueError("Unexpected seeds")
        prior.shared.audit(
            used,
            start=first,
            design=design,
            development=prior.browser.DEVELOPMENT,
            extra=prior.recheck.STUDY.holdout.union(
                prior.shared.HOLDOUT, prior.browser.STUDY.holdout
            ),
        )


def load(name):
    with gzip.open(OUT / (name + ".json.gz")) as f:
        return json.load(f)


def keys():
    return [
        (panel, cell, seed, side)
        for panel, blocks in DESIGN.items()
        for cell, first, n in blocks
        for seed in range(first, first + n)
        for side in (0, 1)
    ]


def validate(rows):
    if [(r["panel"], r["cell"], r["seed"], r["side"]) for r in rows] != keys():
        raise ValueError("Missing or reordered start")
    for r in rows:
        if (
            r["errors"]
            or r["premature"]
            or (r["panel"] != "arena" and r["skull"])
            or r["violations"] != r["unconfirmed"]
            or r["win"]
            and r["dead"]
        ):
            raise ValueError("Invalid authorization or outcome")
        if not (
            0 <= r["adjacentSnare"] <= r["snare"] <= r["casts"]
            and r["adjacentSnare"] <= r["adjacent"] <= r["casts"]
        ):
            raise ValueError("Invalid cast evidence")
        if r["panel"] != "arena" and r["barrage"]:
            raise ValueError("Area cast")
        if r["unconfirmed"] and r["result"] != "logout":
            raise ValueError("Unexpected violation")
        if (r["result"] == "timeout") != bool(r["timeout"]) or r["survived"] != int(
            not r["dead"] and not r["timeout"]
        ):
            raise ValueError("Terminal mismatch")
        if r["score"] != (
            (r["survived"] + r["away"]) / 2
            if r["cell"].startswith("escape")
            else r["win"]
        ):
            raise ValueError("Score mismatch")
        if r["cell"] == "staff" and r["kit"] != digest([STAFF, STAFF]):
            raise ValueError("Wrong staff fixture")


def group(r):
    return (
        r["panel"] + "/" + r["cell"].rstrip("023")
        if r["panel"] != "duel"
        else r["cell"]
    )


def score(r):
    return 0 if r["violations"] else r["score"]


def metrics(rows):
    return {
        k: sum(r[k] for r in rows)
        for k in (
            "ticks",
            "win",
            "dead",
            "survived",
            "away",
            "timeout",
            "violations",
            "unconfirmed",
            "premature",
            "skull",
            "errors",
            "casts",
            "adjacent",
            "bind",
            "snare",
            "adjacentSnare",
            "entangle",
            "blitz",
            "barrage",
            "under",
            "rooted",
            "stacked",
        )
    } | {
        "starts": len(rows),
        "score": np.mean(list(map(score, rows))),
        "rawScore": np.mean([r["score"] for r in rows]),
        "startsWith": {
            k: sum(bool(r[k]) for r in rows)
            for k in (
                "snare",
                "adjacentSnare",
                "adjacent",
                "rooted",
                "under",
                "stacked",
            )
        },
        "verifiedAway": sum(r["away"] and not r["violations"] for r in rows),
    }


def compare(a, b):
    if any(
        x[k] != y[k]
        for x, y in zip(a, b, strict=True)
        for k in ("seed", "cell", "side", "kit", "opening")
    ):
        raise ValueError("Unpaired input")
    rng = np.random.default_rng(4123999999)
    diffs = np.array([score(y) - score(x) for x, y in zip(a, b, strict=True)])
    # Keep the two seats together and draw equal-sized level strata independently.
    samples = np.zeros(20000)
    for cell in sorted({r["cell"] for r in a}):
        v = diffs[[r["cell"] == cell for r in a]].reshape(-1, 2).mean(axis=1)
        samples += rng.choice(v, (len(samples), len(v))).sum(axis=1)
    return dict(
        original=metrics(a),
        updated=metrics(b),
        delta=np.mean(diffs),
        interval95=np.quantile(samples / (len(a) / 2), [0.025, 0.975]).tolist(),
        changedActions=sum(
            x["actions"] != y["actions"] for x, y in zip(a, b, strict=True)
        ),
    )


# Historical verification uses the exact release source. Publishing a new
# receipt still requires the local working tree to match all reported hashes.
RELEASED = "cd85ca1805f519365ff3d431f8d6c4f706f74528"


def archived_hashes():
    return {
        name: hashlib.sha256(subprocess.check_output(
            ["git", "show", RELEASED + ":" + str(LOCK / (name + ".ts"))], cwd=REPO
        )).hexdigest()
        for name in FILES
    }


def report(ids, *, archived=False):
    check_schedule()
    if ids["updated"] != (archived_hashes() if archived else hashes(REPO)) or set(ids["original"]) != set(FILES):
        raise ValueError("Controller no longer frozen")
    a, b = map(load, ARMS)
    for rows in (a, b):
        validate(rows)

    def panels(fn):
        return {
            k: compare([x for x in a if fn(x) == k], [x for x in b if fn(x) == k])
            for k in sorted(set(map(fn, a)))
        }

    paths = [
        OUT / (arm + suffix)
        for arm, suffix in product(ARMS, [".json.gz", "-probes.json"])
    ]
    return dict(
        plan=PLAN,
        schedule=DESIGN,
        baseline=BASE,
        weightsSHA256=sha(released.MODEL),
        backboneSHA256=sha(ROOT / "ice-pursuit-v13-model.json"),
        controllerSHA256=ids,
        files={p.name: sha(p) for p in paths},
        starts=2 * len(a),
        seeds=len({r["seed"] for r in a}),
        panels=panels(group),
        cells=panels(lambda r: r["panel"] + "/" + r["cell"]),
    )


def verify():
    receipt = read(OUT / "comparison.json")
    if digest(receipt) != digest(report(receipt["controllerSHA256"], archived=True)):
        raise ValueError("Changed evidence")
    return receipt


def publish(ids):
    (OUT / "comparison.json").write_text(
        json.dumps(report(ids), indent=2, allow_nan=False) + "\n"
    )
    return verify()


def show(receipt):
    for label, r in receipt["panels"].items():
        print(label, round(r["delta"], 5), r["interval95"], flush=True)
        for arm in ARMS:
            s = r[arm]
            print(
                arm,
                *(
                    str(k) + "=" + str(s[k])
                    for k in (
                        "win",
                        "verifiedAway",
                        "score",
                        "survived",
                        "timeout",
                        "unconfirmed",
                        "snare",
                        "adjacentSnare",
                        "under",
                        "stacked",
                    )
                ),
                s["startsWith"],
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--replay", action="store_true")
    args = parser.parse_args()
    audit()
    if args.replay:
        receipt = verify()
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            for name in FILES:
                f = LOCK / (name + ".ts")
                (base / LOCK).mkdir(parents=True, exist_ok=True)
                (base / f).write_bytes(
                    subprocess.check_output(
                        ["git", "show", BASE + ":" + str(f)], cwd=REPO
                    )
                )
            if hashes(base) != receipt["controllerSHA256"]["original"]:
                raise ValueError("Wrong baseline")
            archived = OUT
            OUT = base / "simulation"
            for arm in ARMS:
                run(arm, base)
                with tempfile.TemporaryDirectory() as work:
                    direct = probe(stage(Path(work), base, arm == "updated"))
                with gzip.open(archived / (arm + ".json.gz")) as src:
                    if json.load(src) != load(arm) or direct != read(
                        archived / (arm + "-probes.json")
                    ):
                        raise ValueError("Replay mismatch")
            OUT = archived
    show(verify())
