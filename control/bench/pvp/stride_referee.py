"""Local Stride release qualification on disjoint, paired browser and Arena starts."""

import argparse
import gzip
import hashlib
import json
import tempfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from functools import partial
from itertools import product
from pathlib import Path

import numpy as np

import aligned_arena_referee as arena
import unified_referee as browser
import v14_browser_recheck as recheck
from browser_qualifier import DUEL, ROOT, bt, digest, read, starts
from unified_referee import shared


@dataclass(frozen=True)
class Release:
    model: Path
    out: Path
    first: int
    plan: str
    sha256: str

    @property
    def browser(self):
        return {
            panel: [(c, s - browser.START + self.first, n) for c, s, n in blocks]
            for panel, blocks in browser.DESIGN.items()
        }

    @property
    def arena(self):
        cells = ("escape30", "escape22")
        return {
            "arena": bt.blocks(self.first + 1_000_000, 128),
            "immediate": bt.blocks(self.first + 2_000_000, 64, cells),
            "short": bt.blocks(self.first + 3_000_000, 64, cells),
        }

    @property
    def study(self):
        return shared.Study(
            self.browser,
            partial(frozen, self),
            partial(duel_inputs, release=self),
            self.out / "browser",
            browser.movement,
        )

    @property
    def seeds(self):
        return starts(self.browser) + starts(self.arena)


FIRST = Release(
    ROOT / "stride/model.json",
    ROOT / "stride-referee",
    4_160_000_000,
    "bebda0914ca9184f1b1a89e74cbd9a2f699533ed2b1b0f1d163a57d8aaf1b086",
    "6069cd40da79d18dc18d3138a616ebfcb67801472c06048ad0c48199048233db",
)
SECOND = Release(
    ROOT / "stride-b/model.json",
    FIRST.out / "second",
    4_160_100_000,
    "5247d9b0f761f7c35f64891a011ed3b0e57cbd23a7a2c16360e9584d6d8810e6",
    "57cfb7fac4838999a91f0ce86c2b3b1b6a064f2b531e985b4fa6ade002056ccb",
)
ARMS = ("v14", "stride")
DEVELOPMENT = range(4_165_000_000, 4_170_000_000)


def audit(release=FIRST):
    held = release.seeds
    if (
        digest([release.browser, release.arena]) != release.plan
        or set(FIRST.seeds).intersection(SECOND.seeds)
        or len(set(held)) != len(held)
        or len(held) != 1536
    ):
        raise ValueError("Changed schedule or duplicated qualification seed")
    previous = recheck.STUDY.holdout.union(
        shared.HOLDOUT,
        browser.STUDY.holdout,
        read(shared.MODEL.with_name("training.json"))["seeds"],
        starts({"aligned": arena.DESIGN, "original": arena.prior.DESIGN}),
    )
    used = read(browser.MODEL.with_name("training.json"))["seeds"]
    for i in range(4):
        first = release.first + i * 1_000_000
        envelope = release.browser if not i else {"arena": bt.blocks(first, 192)}
        shared.audit(
            used,
            start=first,
            design=envelope,
            development=browser.DEVELOPMENT,
            extra=previous,
        )
    if any(seed in DEVELOPMENT for seed in held):
        raise ValueError("Stride development overlap")


def development_seeds(release=FIRST):
    seen, files = set(), {}
    for path in sorted(release.model.parent.glob("*.json.gz")):
        name = path.name.removesuffix(".json.gz")
        with gzip.open(path) as stream:
            evidence = json.load(stream)
        rows = (
            [r for step in evidence for r in step["rows"]]
            if name == "search"
            else evidence
        )
        files[path.name] = {
            "starts": len(rows),
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
        seeds = {r["seed"] for r in rows}
        # The historical timeout may recur across development screens.
        regressions = {4_173_002_108}
        if release == SECOND:
            regressions.update(
                {
                    4_160_002_042,
                    4_160_002_020,
                    4_160_000_035,
                    4_160_000_051,
                    4_160_000_043,
                }
            )
        if not seeds or any(
            s not in regressions and s not in DEVELOPMENT for s in seeds
        ):
            raise ValueError("Unregistered development seed")
        seen.update(seeds)
    return seen, files


def frozen(release=FIRST):
    _, ids = browser.frozen()
    candidate = read(release.model)
    w = np.asarray(candidate["weights"])
    sha = hashlib.sha256(release.model.read_bytes()).hexdigest()
    training = read(release.model.with_name("training.json"))
    used, files = development_seeds(release)
    if (
        not used
        or sorted(used) != training["seeds"]
        or files != training["files"]
        or used.intersection(release.seeds)
        or sha != release.sha256
        or (release == SECOND and training["parent"] != FIRST.sha256)
        or training["sha256"] != sha
        or training["selected"] != candidate["selected"]
        or candidate["baseSHA256"] != ids["v13"]
        or ids["v14"] != arena.prior.MODEL_SHA256
        or candidate["schema"] != "stride-v1"
        or w.shape != (246,)
        or not np.isfinite(w).all()
    ):
        raise ValueError("Incorrect release checkpoint")
    # The shared browser harness uses 'v14' as the wire name of the candidate.
    return {"v14": candidate, "reversal": None}, dict(
        ids, v14=sha, incumbent=ids["v14"]
    )


def duel_inputs(first, release=FIRST):
    weights = read(release.model)["weights"]
    return [
        dict(g, weights=weights) if g["arm"] == "v14" else g
        for g in browser.duel_inputs(first)
    ]


def save_browser(folder, packets, release=FIRST):
    before = frozen(release)[1]
    log = packets.read_text()
    evidence = shared.base.packet_evidence(log)
    if "(pass) Archived unified v14" not in log:
        raise ValueError("Expected the Stride client suite with archived v14 controls")
    rows, kits = shared.collect(folder, release.study)
    if before != frozen(release)[1] or any(
        r["policySafety"] != 50
        for r in rows
        if r["panel"] == DUEL and r["arm"] == "v14"
    ):
        raise ValueError("Duel safety or release checkpoint changed")
    release.study.out.mkdir(parents=True, exist_ok=True)
    for name, data in shared.artifacts(rows, kits, evidence, release.study).items():
        (release.study.out / name).write_bytes(data)


def rivals(panel, cell):
    if panel != "arena":
        return (panel,)
    return ("v14", "hunter") if cell.startswith("escape") else ("v14",)


def schedule(models, panel, cell, first, n):
    """Use aligned release kits and the same live rival for both measured arms."""
    kits = {"v14": models["v14"], "v13": None}
    originals, nets = arena.schedule(kits, cell, first, n)
    nets["stride"] = nets["v14"]
    nets["hunter"] = arena.prior.study.base(True)
    escape = cell.startswith("escape")
    games = []
    for g in originals:
        if (g["candidate"], g["rival"]) != ("v14", "v13"):
            continue
        for rival, arm in product(rivals(panel, cell), ARMS):
            m = dict(
                g["mixed"],
                weights=models[arm]["weights"],
                opponent="v14",
                rivalWeights=models["v14"]["weights"],
                contactRoutes=escape and arm == "v14",
                rivalContactRoutes=escape,
            )
            if rival == "hunter":
                m.update(
                    hunter=True,
                    rival=arena.prior.study.OPTIONS["deathmatch"],
                    rivalBackbone=cell + "-hunter",
                )
            elif panel != "arena":
                m["southProbe"] = panel
            if (
                m.get("pursuing")
                or m["actor"] != "v14"
                or m.get("verifyEscape", False) != escape
            ):
                raise ValueError("Changed measured objective")
            agents = [arm if name == "v14" else name for name in g["agents"]]
            games.append(dict(g, mixed=m, agents=agents, candidate=arm, rival=rival))
    return games, nets


def collect(path, games, panel):
    records = arena.scorer.collect(path, games, "anchor", {})
    with gzip.open(path) as src:
        for r, raw in zip(records, map(json.loads, src), strict=True):
            sample = raw["sample"]
            frames = sample["frames"]
            x, z = (3099, 3689) if r["cell"].endswith("22") else (3107, 3753)
            side = r["side"]
            if frames[0][:4] != [x + 3 * side, z, x + 3 * (1 - side), z]:
                raise ValueError("Wrong Arena opening")
            early = frames[min(12, r["ticks"])]
            dx = early[0] - frames[0][0]
            t = r["contact"]
            post = None if t < 0 else frames[min(t + 12, r["ticks"])][0] - frames[t][0]
            rival = sample["rivalFull"]
            r.update(
                panel=panel,
                x=frames[-1][0],
                rivalX=frames[-1][2],
                rivalTargetErrors=rival["targetErrors"],
                dx=dx,
                dz=early[1] - z,
                west=int(dx < -8),
                postContactDX=post,
                logoutProof=sample.get("logoutProof"),
            )
            if panel != "arena":
                # The scripted opponent holds the only logout entitlement.
                r["disengaged"] = r["ownExit"]
                r["utility"] = 10 * r["win"]
            yield r


def simulate_arena(folder, jobs, release=FIRST):
    checkpoint, ids = frozen(release)
    models = {"v14": read(browser.MODEL), "stride": checkpoint["v14"]}
    rows = []
    for panel, blocks in release.arena.items():
        for block in blocks:
            with tempfile.TemporaryDirectory(dir=folder) as tmp:
                path, games = bt.batch(
                    Path(tmp),
                    panel,
                    [block],
                    lambda *args, p=panel: schedule(models, p, *args),
                    jobs,
                )
                rows.extend(collect(path, games, panel))
    if ids != frozen(release)[1]:
        raise ValueError("Checkpoint changed during Arena")
    return rows


def validate(rows, release=FIRST):
    expected = {
        (panel, cell, seed, side, rival, arm)
        for panel, blocks in release.arena.items()
        for cell, first, n in blocks
        for seed, side, rival, arm in product(
            range(first, first + n), (0, 1), rivals(panel, cell), ARMS
        )
    }
    kit = digest(arena.prior.study.anchor("v13"))
    for r in rows:
        key = tuple(r[k] for k in ("panel", "cell", "seed", "side", "rival", "arm"))
        if key not in expected:
            raise ValueError("Duplicate or unexpected paired fixture")
        expected.remove(key)
        probe = r["panel"] != "arena"
        score = arena.score(dict(r, side=1 - r["side"]) if probe else r)
        if probe:
            score.update(disengaged=r["ownExit"], utility=10 * r["win"])
        if (
            any(r[k] != v for k, v in score.items())
            or r["west"] != int(r["dx"] < -8)
            or (r["contact"] < 0) != (r["postContactDX"] is None)
            or r["defender"] != kit
            or r["attacker"] != kit
            or r["unconfirmedContact"]
            or r["violations"] != r["targetErrors"]
            or r["attacks"] != r["melee"] + r["ranged"] + r["magic"]
            or not 0 <= r["targetErrors"] <= r["orders"]
            or r["rivalTargetErrors"] < 0
        ):
            raise ValueError("Invalid Arena start")
    if expected:
        raise ValueError("Missing paired starts")


def interval(rows):
    """Keep seats and rivals paired within each seed. Bootstrap by level."""
    data = defaultdict(lambda: defaultdict(int))
    for r in rows:
        data[r["cell"]][r["seed"]] += r["utility"] * (1 if r["arm"] == "stride" else -1)
    rng = np.random.default_rng(235)
    draws = np.zeros(arena.DRAWS)
    total = 0
    for level in sorted(data):
        scores = [v for _, v in sorted(data[level].items())]
        total += sum(scores)
        for i in range(0, len(draws), 1000):
            batch = draws[i : i + 1000]
            batch += rng.choice(scores, size=(len(batch), len(scores))).sum(axis=1)
    scale = 10 * len(rows) // 2
    low, high = np.quantile(draws / scale, [arena.TAIL, 1 - arena.TAIL])
    return {"delta": total / scale, "low": float(low), "high": float(high)}


def breakdown(rows):
    result = {}
    for arm in ARMS:
        own = [r for r in rows if r["arm"] == arm]
        result[arm] = dict(
            arena.totals(own),
            west=sum(r["west"] for r in own),
            incomingContact=sum(r["contact"] >= 0 for r in own),
            postContactWest=sum((r["postContactDX"] or 0) < -8 for r in own),
        )
    return result


def gates(panels, probes):
    escape, dm = panels["escape"], panels["deathmatch"]
    groups = [*panels.values(), *probes.values()]

    def clean(arm):
        return all(
            not p[arm]["timeouts"] and not p[arm]["targetErrors"] for p in groups
        )

    checks = {
        "clean": clean("stride"),
        "verifiedEscape": escape["stride"]["disengaged"] > 0,
        "escapeProtected": escape["field"]["low"] >= -0.05,
        "deathmatchProtected": dm["field"]["low"] >= -0.05,
        "contactObserved": probes["short"]["stride"]["incomingContact"] > 0,
        "runner": all(
            not p["stride"]["west"] and not p["stride"]["postContactWest"]
            for p in probes.values()
        ),
    }
    qualified = all(checks.values())
    return {
        **checks,
        "qualified": qualified,
        "bothClean": clean("v14") and clean("stride"),
        "promote": qualified
        and clean("v14")
        and escape["field"]["low"] > 0
        and dm["field"]["delta"] >= 0,
    }


def report(rows, release=FIRST):
    validate(rows, release)
    panels, probes, levels = {}, {}, {}
    for panel, blocks in release.arena.items():
        for cell, _, _ in blocks:
            for rival in rivals(panel, cell):
                selected = [r for r in rows if (r["cell"], r["rival"]) == (cell, rival)]
                levels[cell + "/" + rival] = breakdown(selected)
        own = [r for r in rows if r["panel"] == panel]
        if panel != "arena":
            probes[panel] = breakdown(own)
            continue
        for mode in arena.MODES:
            group = [r for r in own if r["cell"].startswith(mode)]
            panels[mode] = dict(breakdown(group), field=interval(group))
            if mode == "escape":
                panels[mode]["byRival"] = {
                    k: interval([r for r in group if r["rival"] == k])
                    for k in ("v14", "hunter")
                }
    return {
        "decision": gates(panels, probes),
        "candidate": "v15 · Stride",
        "browserFixtureArm": "v14",
        "planSHA256": release.plan,
        "panels": panels,
        "probes": probes,
        "levels": levels,
        "blocks": release.arena,
        "starts": len(rows),
        "seeds": len(starts(release.arena)),
        "ticks": sum(r["ticks"] for r in rows),
        "safety": 50,
        "draws": arena.DRAWS,
        "tail": arena.TAIL,
        "sha256": {
            "stride": frozen(release)[1]["v14"],
            "v14": arena.prior.MODEL_SHA256,
        },
        "recordsSHA256": digest(rows),
    }


def simulate(folder, release=FIRST):
    """Retain the two-worker partition of each published Wilderness block."""
    folder.mkdir(parents=True, exist_ok=False)
    models, ids = frozen(release)
    (folder / "freeze.json").write_text(json.dumps(ids))
    print("Frozen", ids, flush=True)

    def wilderness():
        for panel, cell, first, n, value in shared.panels(release.browser):
            target = folder / panel / str(value)
            path, _ = bt.batch(
                target,
                panel,
                [(cell, first, n)],
                lambda *args, v=value: shared.schedule(models, v, *args),
                2,
            )
            # Keep the combined archive and fixture, discard duplicate worker copies.
            for part in target.glob(f"{first}-2-*/{first}.gz"):
                if path.is_file():
                    part.unlink()
                    part.parent.rmdir()

    with ThreadPoolExecutor(max_workers=5) as pool:
        wild = pool.submit(wilderness)
        duels = [
            pool.submit(shared.duel, folder, first, release.study)
            for first in shared.duel_batches(release.browser)
        ]
        for duel in duels:
            duel.result()
        rows = simulate_arena(folder, 2, release)
        result = report(rows, release)
        release.out.mkdir(exist_ok=True, parents=True)
        (release.out / "arena.json.gz").write_bytes(
            gzip.compress(
                json.dumps(rows, separators=(",", ":"), allow_nan=False).encode(),
                mtime=0,
            )
        )
        (release.out / "qualification.json").write_text(
            json.dumps(result, indent=2) + "\n"
        )
        print(result["decision"], flush=True)
        wild.result()
    if ids != frozen(release)[1]:
        raise ValueError("Checkpoint changed during qualification")


def audit_timeouts(release):
    """Replay browser timeouts with server lock bits. Never feed these to a fighter."""
    with gzip.open(release.study.out / "starts.jsonl.gz") as src:
        cases = [
            r
            for r in map(json.loads, src)
            if r["panel"] == "escape" and r["result"] == "timeout"
        ]
    models, _ = frozen(release)
    results = []
    for cell in sorted({r["cell"] for r in cases}):
        group = [r for r in cases if r["cell"] == cell]
        games = []
        for r in group:
            starts_, nets = shared.schedule(models, r["safety"], cell, r["seed"], 1)
            (g,) = [
                x
                for x in starts_
                if (x["side"], x["candidate"]) == (r["side"], r["arm"])
            ]
            g["mixed"]["logoutAudit"] = True
            games.append(g)
        with tempfile.TemporaryDirectory() as temp:
            path, _ = bt.batch(
                Path(temp),
                "escape",
                [(cell, group[0]["seed"], 1)],
                lambda *_, games=games, nets=nets: (games, nets),
            )
            with gzip.open(path) as src:
                for r, raw in zip(group, map(json.loads, src), strict=True):
                    sample = raw["sample"]
                    if (
                        any(r[k] != raw[k] for k in ("seed", "side", "arm", "ticks"))
                        or raw["outcome"] != "timeout"
                        or sample["full"]["actionDigest"] != r["actionDigest"]
                    ):
                        raise ValueError("Timeout replay diverged")
                    changes = []
                    observed = False
                    clear = best = 0
                    for t, bits in enumerate(sample["logoutTrace"]):
                        locked = bool(bits & (1 << r["side"]))
                        separated = bool(bits & 4)
                        if not changes or changes[-1][1:] != [locked, separated]:
                            changes.append([t, locked, separated])
                        observed |= locked
                        clear = (
                            clear + 1 if observed and not locked and separated else 0
                        )
                        best = max(best, clear)
                    if best >= 11:
                        raise ValueError("Timeout with verified separation")
                    results.append(
                        {
                            **{
                                k: r[k]
                                for k in (
                                    "seed",
                                    "side",
                                    "safety",
                                    "arm",
                                    "actionDigest",
                                    "ticks",
                                    "expired",
                                    "lost",
                                    "lastRoll",
                                )
                            },
                            "maxClearTicks": best,
                            "tickLockedSeparated": changes,
                        }
                    )
    (release.study.out / "timeouts.json").write_text(
        json.dumps(results, indent=2) + "\n"
    )


def audit_controls(release):
    """Compare each variable Reversal control with a clean one-start worker."""
    folder = release.study.out
    groups = defaultdict(list)
    with gzip.open(folder / "starts.jsonl.gz") as src:
        for r in map(json.loads, src):
            if r["panel"] == "escape" and r["arm"] == "reversal":
                groups[r["seed"], r["side"]].append(r)
    models, _ = frozen(release)
    diagnostics = []
    for group in groups.values():
        if len({r["actionDigest"] for r in group}) == 1:
            continue
        neutral = next(r["actionDigest"] for r in group if r["safety"] == 50)
        for r in group:
            if r["safety"] != 50 and r["actionDigest"] == neutral:
                continue
            games, nets = shared.schedule(models, r["safety"], r["cell"], r["seed"], 1)
            single = [
                g
                for g in games
                if g["candidate"] == "reversal" and g["side"] == r["side"]
            ]
            with tempfile.TemporaryDirectory() as temp:
                path, _ = bt.batch(
                    Path(temp),
                    "escape",
                    [(r["cell"], r["seed"], 1)],
                    lambda *_, games=single, nets=nets: (games, nets),
                )
                with gzip.open(path) as src:
                    (raw,) = map(json.loads, src)
                diagnostics.append(
                    {
                        "seed": r["seed"],
                        "side": r["side"],
                        "safety": r["safety"],
                        "batch": [r["actionDigest"], r["result"], r["ticks"]],
                        "isolated": [
                            raw["sample"]["full"]["actionDigest"],
                            raw["outcome"],
                            raw["ticks"],
                        ],
                    }
                )
    if diagnostics:
        data = {"columns": ["actionDigest", "result", "ticks"], "reversal": diagnostics}
        (folder / "control-replay.json").write_text(json.dumps(data, indent=2) + "\n")


def verify(release=FIRST):
    with gzip.open(release.out / "arena.json.gz") as records:
        receipt = report(json.load(records), release)
    if digest(receipt) != digest(read(release.out / "qualification.json")):
        raise ValueError("Arena archive mismatch")
    client = shared.verify(release.study)
    return {
        "arena": receipt["decision"],
        "browser": client["gates"],
        "qualified": client["passed"] and receipt["decision"]["qualified"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--packets", type=Path)
    parser.add_argument("--second", action="store_true")
    parser.add_argument("--trace", action="store_true")
    args = parser.parse_args()
    target = SECOND if args.second else FIRST
    audit(target)
    if args.run:
        if not args.packets:
            parser.error("Supply the fresh packet suite log with --packets")
        simulate(args.run.resolve(), target)
        save_browser(args.run.resolve(), args.packets, target)
    if args.trace:
        audit_timeouts(target)
        audit_controls(target)
    print(json.dumps(verify(target), indent=2))
