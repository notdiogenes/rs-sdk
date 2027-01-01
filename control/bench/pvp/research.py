"""Run a bounded queue of independent Wilderness studies."""

import gzip
import platform
import tempfile
import json
from itertools import combinations
from pathlib import Path
import signal
import sys
from unittest.mock import patch

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path.cwd())]
import run_wilderness as runner
import study_queue

w, a = runner.w, runner.a
BASE = 3350000000
PLAN = dict(
    number=1,
    generations=8,
    openings=64,
    question="Does changing intent mask improvements in individual specialists?",
)
ROOT = Path("runs/research")
TRANSFER = {"combat-transfer", "intent-transfer"}


def schedule(plan):
    number, n, m = (plan[k] for k in ("number", "generations", "openings"))
    if not (1 <= number <= 999 and 1 <= n <= 8 and m in (16, 32, 64)):
        raise ValueError("Invalid study budget")
    seed = BASE + 2048 * number
    transfer = plan.get("preset") in TRANSFER
    if transfer and n % 2:
        raise ValueError("Transfer requires paired rounds")
    return (
        [
            w.blocks(
                seed + (i // 2 if transfer else i) * 64,
                m,
                practice=plan.get("preset", "repeat") == "repeat",
            )
            for i in range(n)
        ],
        w.blocks(seed + 512, 128),
        w.blocks(seed + 640, 384),
        w.blocks(seed + 1024, 256),
    )


def population(parent, seed, generation, rounds):
    # Project the same signed perturbation onto every nonempty subset.
    raw = w.population(parent, seed, generation, rounds)
    pool = {"parent": parent}
    for start, keys in ((5, ("combat", "intent")), (7, ("w", "spells", "intent"))):
        for idx, sign in enumerate(("+", "-")):
            proposal = raw[start + idx]
            for size in range(1, len(keys) + 1):
                for fields in combinations(keys, size):
                    name = keys[0] + sign + "/" + "+".join(fields)
                    pool[name] = dict(parent, **{k: proposal[k] for k in fields})
    return pool


def proposals(parent, seed, generation, plan):
    n = plan["generations"]
    mode = plan.get("preset", "repeat")
    if mode in TRANSFER:
        mode = mode.removesuffix("-transfer")
        n //= 2
    if mode == "intent":
        raw = w.population(parent, seed, generation, n)
        return {
            "parent": parent,
            **{
                f"Intent {i}": dict(parent, intent=p["intent"])
                for i, p in enumerate(raw[1:], 1)
            },
        }
    if mode == "combat":
        raw = w.mechanics.population([parent["combat"]], seed, generation, n, None)
        return {
            "parent": parent,
            **{
                f"Combat {i}": dict(parent, combat=a.weights(p))
                for i, p in enumerate(raw[1:], 1)
            },
        }
    return population(parent, seed, generation, n)


def contrasts(rows, labels, ids):
    """Matched effect of adding intent to an otherwise identical proposal."""
    result = {}
    for trial, label in enumerate(labels):
        if not label.endswith("+intent"):
            continue
        control = labels.index(label.removesuffix("+intent"))
        pair = [
            dict(r, trial=int(r["trial"] == trial))
            for r in rows
            if r["trial"] in (control, trial)
        ]
        values, groups = w.ref.matched(pair, ids)
        diff = list(values.values())
        result[label] = dict(
            points=sum(diff),
            improved=sum(x > 0 for x in diff),
            worse=sum(x < 0 for x in diff),
            seeds=len(diff),
            delta=groups,
        )
    return result


def comparisons(rows, scores, ids):
    """Protocol 4 validation, with an explanation for every screened policy."""
    out = []
    for i in range(1, len(scores)):
        subset = [
            dict(r, trial=int(r["trial"] == i)) for r in rows if r["trial"] in (0, i)
        ]
        paired, groups = w.ref.matched(subset, ids)
        values = w.np.array(list(paired.values()))
        se = float(values.std(ddof=1) / w.np.sqrt(len(values)))
        checks = {k: min(v.values()) >= 0 for k, v in groups.items()}
        checks.update(
            margin=float(values.mean()) > se,
            timeouts=scores[i]["outcomes"].get("timeout", 0)
            <= scores[0]["outcomes"].get("timeout", 0),
        )
        out.append(
            dict(
                index=i,
                mean=float(values.mean()),
                se=se,
                failed=[k for k, v in checks.items() if not v],
                delta=groups,
            )
        )
    return out


def audit(source):
    """Reconstruct prior screens using completed, hash-checked stages only."""
    history = []
    for folder in sorted(source.glob("cycle-*")):
        if not (folder / "summary.json").exists():
            continue
        item = a.read(folder / "summary.json")
        stage = folder / "validation"
        val = a.load_stage(stage)
        if val:
            rows = []
            for name in val["records"]:
                with gzip.open(stage / name) as f:
                    rows.extend(json.load(f))
            n = len(val["scores"])
            item["screen"] = comparisons(rows, val["scores"], range(n, n + 3))
            item["winner"] = val["winner"]
        verdict = a.load_stage(folder / "referee")
        if verdict:
            item["verdict"] = {
                k: verdict[k] for k in ("lower", "delta", "directDelta", "checks")
            }
        history.append(item)
    return history


# Compare selection rules on the same observed data. All four branches
# start at the incumbent. Reuse identical simulations before branches split.
RULES = ("practice", "diverse", "pooled", "both")


def chain_choice(rule, standard, diverse):
    def delta(scores, index):
        return scores[index]["points"] - scores[0]["points"]

    if rule in ("practice", "diverse"):
        scores = standard if rule == "practice" else diverse
        return w.ranking(scores, range(len(scores)))
    if rule not in ("pooled", "both"):
        raise ValueError("Unknown selection rule")

    def key(i):
        x, y = delta(standard, i), delta(diverse, i)
        if rule == "both":
            return (min(x, y), x + y) if min(x, y) > 0 else (0, 0)
        return (
            x + y,
            -sum(s[i]["outcomes"].get("timeout", 0) for s in (standard, diverse)),
        )

    return max(range(len(standard)), key=key)


def chains(root, champion, plan, training, workers, stop, report, begin):
    """Evolve four branches on common seeds. No validation information enters a branch."""
    mode = plan["preset"].removesuffix("-chains")
    current = dict.fromkeys(RULES, champion)
    history = [champion]
    report["checkpoints"] = []
    report["branches"] = []
    report["panelLimit"] = 2 + 2 * len(RULES) * (len(training) - 1)
    for j, design in enumerate(training):
        seed = design[0][2]
        rival = w.population(champion, seed + 10000000, j, len(training))[1]
        # Same exploratory opponent and perturbation directions across branches.
        cache = {}
        decisions = {}
        for rule in RULES:
            parent = current[rule]
            digest = a.checkpoint_id(parent)
            if digest not in cache:
                variants = (
                    {
                        "parent": parent,
                        **{
                            f"Joint {i}": p
                            for i, p in enumerate(
                                w.population(parent, seed, j, len(training))[1:], 1
                            )
                        },
                    }
                    if mode == "joint"
                    else proposals(parent, seed, j, dict(plan, preset=mode))
                )
                pool = list(variants.values())
                n = len(pool)
                ids = (n, n + 1)
                pairs = [(i, k) for i in range(n) for k in ids]
                panels = []
                for diverse in (False, True):
                    panel = "diverse" if diverse else "practice"
                    folder = root / f"round-{len(report['rounds']) + 1:02d}"
                    report.update(generation=j + 1, branch=rule, equipment=panel)
                    begin("practice", folder)
                    rows = w.play(
                        folder,
                        design,
                        pool + [champion, rival],
                        pairs,
                        workers,
                        stop,
                        held=diverse,
                    )
                    scores = w.board(rows, n)
                    result = dict(
                        games=len(rows),
                        ticks=sum(r["ticks"] for r in rows),
                        generation=j + 1,
                        equipment=panel,
                        branch=rule,
                        parent=digest,
                        labels=list(variants),
                        scores=scores,
                        winner=w.ranking(scores, range(n)),
                        effects=comparisons(rows, scores, ids),
                        policyDigests=[a.checkpoint_id(p) for p in pool],
                        rivalDigests=[a.checkpoint_id(p) for p in (champion, rival)],
                    )
                    w.finish(folder, result.copy())
                    report["rounds"].append(result)
                    panels.append(scores)
                cache[digest] = (pool, panels, len(report["rounds"]) - 1)
            pool, panels, first = cache[digest]
            best = chain_choice(rule, *panels)
            current[rule] = pool[best]
            w.frozen(root / f"chain-{rule}-{j + 1:02d}.json", current[rule])
            decisions[rule] = dict(
                parent=digest,
                policy=a.checkpoint_id(pool[best]),
                winner=best,
                panels=[first, first + 1],
                deltas=[s[best]["points"] - s[0]["points"] for s in panels],
            )
            if j + 1 in (2, 4, len(training)):
                if pool[best] not in history:
                    history.append(pool[best])
                report["checkpoints"].append(
                    dict(generation=j + 1, rule=rule, index=history.index(pool[best]))
                )
        report["branches"].append(decisions)
        a.write(root / "review.json", report)
    report["practiceComplete"] = True
    return history


def study(root, state, plan, workers, stop, report):
    training, validation, matched, direct = schedule(plan)
    champion = state["champion"]
    history = [champion]
    transfer = plan.get("preset") in TRANSFER
    report["rounds"] = []

    def begin(phase, stage):
        if stop():
            raise a.Paused
        report.update(phase=phase, stage=stage.name)
        a.write(root / "review.json", report)

    if plan.get("preset", "").endswith("-chains"):
        history = chains(root, champion, plan, training, workers, stop, report, begin)
        training = []
    for j, design in enumerate(training):
        folder = root / f"round-{j + 1:02d}"
        # Each transfer pair is an independent perturbation batch of the incumbent.
        # Only the fixture equipment differs between the two matched panels.
        parent = champion if transfer else history[-1]
        generation = j // 2 if transfer else j
        diverse = transfer and j % 2 == 1
        seed = design[0][2]
        variants = proposals(parent, seed, generation, plan)
        pool = list(variants.values())
        # Same two opponents for every comparison. Avoid duplicate opponents.
        if transfer:
            # A frozen exploratory rival, not a validation/Referee specialist.
            rival = w.population(
                parent, seed + 10000000, generation, len(training) // 2
            )[1]
        else:
            rival = next(
                (p for p in reversed(history) if p != parent),
                w.population(
                    parent,
                    seed + (10000000 if plan.get("preset") == "intent" else 0),
                    j,
                    len(training),
                )[1],
            )
        n = len(pool)
        pairs = [(i, k) for i in range(n) for k in (n, n + 1)]
        begin("practice", folder)
        rows = w.play(
            folder, design, pool + [parent, rival], pairs, workers, stop, held=diverse
        )
        scores = w.board(rows, n)
        best = w.ranking(scores, range(n))
        result = dict(
            games=len(rows),
            scores=scores,
            labels=list(variants),
            winner=best,
            contrasts=contrasts(rows, list(variants), (n, n + 1)),
            ticks=sum(r["ticks"] for r in rows),
        )
        if transfer:
            result.update(
                replicate=generation + 1,
                panel="diverse" if diverse else "practice",
                policyDigests=[a.checkpoint_id(p) for p in pool],
                rivalDigests=[a.checkpoint_id(p) for p in (parent, rival)],
                effects=comparisons(rows, scores, (n, n + 1)),
            )
            if diverse:
                control = report["rounds"][-1]
                if any(
                    control[k] != result[k]
                    for k in ("policyDigests", "rivalDigests", "labels", "replicate")
                ):
                    raise ValueError("Transfer comparison changed policies")
                practice = [
                    x["points"] - control["scores"][0]["points"]
                    for x in control["scores"]
                ]
                diverse_points = [x["points"] - scores[0]["points"] for x in scores]
                result["transfer"] = dict(
                    practiceWinner=control["winner"],
                    diverseWinner=best,
                    practiceDeltas=practice,
                    diverseDeltas=diverse_points,
                    positiveBoth=sum(
                        p > 0 and d > 0
                        for p, d in zip(practice[1:], diverse_points[1:])
                    ),
                    practicePositiveDiverseNegative=sum(
                        p > 0 and d < 0
                        for p, d in zip(practice[1:], diverse_points[1:])
                    ),
                    sameWinner=control["winner"] == best,
                )
        w.finish(folder, result.copy())
        w.frozen(folder / "winner.json", pool[best])
        report["rounds"].append(result)
        history.append(pool[best])

    contenders = []
    for p in history:
        if p not in contenders:
            contenders.append(p)
    if len(contenders) == 1:
        report["outcome"] = "screened-out"
        if "checkpoints" in report:
            report["reason"] = "All measured checkpoints equal the incumbent"
            for checkpoint in report["checkpoints"]:
                checkpoint["delta"] = 0
        else:
            report["reason"] = "Incumbent won all generations"
        return
    folder = root / "validation"
    begin("validation", folder)
    rivals = [w.specialist(state["origin"], k) for k in (1, 2)] + [champion]
    count = len(contenders)
    ids = list(range(count, count + 3))
    pairs = [(i, k) for i in range(count) for k in ids]
    rows = w.play(
        folder, validation, contenders + rivals, pairs, workers, stop, held=True
    )
    scores = w.board(rows, count)
    screen = comparisons(rows, scores, ids)
    eligible = [x["index"] for x in screen if not x["failed"]]
    selected = w.ranking(scores, eligible) if eligible else None
    result = dict(
        games=len(rows),
        scores=scores,
        screen=screen,
        winner=selected,
        generations=[history.index(p) for p in contenders],
    )
    if "checkpoints" in report:
        result["generations"] = [
            next((c["generation"] for c in report["checkpoints"] if c["index"] == k), 0)
            if k
            else 0
            for k in range(count)
        ]
        result["checkpoints"] = [
            dict(c, delta=scores[c["index"]]["points"] - scores[0]["points"])
            for c in report["checkpoints"]
        ]
    w.finish(folder, result.copy())
    report["validation"] = result
    if selected is None:
        report["outcome"] = "screened-out"
        return

    candidate = contenders[selected]
    w.frozen(root / "candidate.json", candidate)
    report["candidate"] = a.checkpoint_id(candidate)
    folder = root / "referee"
    begin("referee", folder)
    verdict = w.qualify(
        folder, champion, candidate, rivals, matched, direct, workers, stop
    )
    report["verdict"] = {
        k: v for k, v in verdict.items() if k not in ("inputs", "records")
    }
    report["outcome"] = "qualified" if verdict["passed"] else "rejected"


def benchmark(root, plan, workers, stop):
    """Replay a clean initial policy without reading or replacing the trained profile."""
    review = root / "review.json"
    with tempfile.TemporaryDirectory() as tmp:
        parent = w.initial(Path(tmp))
    configs = [[3, 1, 8]] * 3 + [[workers, 1, 8]]
    manifest = dict(
        plan=plan,
        parent=a.checkpoint_id(parent),
        seed=runner.SEED,
        source=w.version(),
        trialSource=w.sim.P.sha(Path(runner.__file__)),
        configs=configs,
        python=platform.python_version(),
        numpy=w.np.__version__,
        warmSeeds=16,
    )
    w.frozen(root / "manifest.json", manifest)
    report = (
        a.read(review)
        if review.exists()
        else dict(
            plan=plan,
            manifest=manifest,
            trials=[],
            phase="benchmark",
            stage=None,
        )
    )
    report.pop("error", None)
    try:
        for cfg in configs[len(report["trials"]) :]:
            if stop():
                report["phase"] = "paused"
                return
            report.update(phase="benchmark", workers=cfg[0], size=cfg[2])
            a.write(review, report)
            if runner.capacity() < cfg[0]:
                raise RuntimeError("Not enough capacity for the requested trial")
            result = runner.trial(tuple(cfg), parent, 16)
            if report["trials"] and report["trials"][0]["digest"] != result["digest"]:
                raise ValueError("Benchmark replay mismatch")
            report["trials"].append(result)
            a.write(review, report)
        report.update(phase="review", outcome="benchmarked")
    except Exception as exc:
        report.update(phase="failed", error=str(exc)[:300])
        raise
    finally:
        a.write(review, report)


def run(root, source, plan, workers, size, stop):
    # A compact request must fit in one team_study batch (384 games).
    size = min(size, 4)  # 21 policies x 2 opponents x 2 seats x 4 openings
    with a.exclusive(root):
        review = root / "review.json"
        if review.exists() and a.read(review)["phase"] == "review":
            return
        if plan.get("preset") == "benchmark":
            return benchmark(root, plan, workers, stop)
        report = dict(plan=plan, phase="audit", workers=workers, size=size)
        try:
            state = a.read(source / "state.json")
            for key, digest in (("champion", "digest"), ("origin", "initial")):
                if a.checkpoint_id(state[key]) != state[digest]:
                    raise ValueError("Invalid source checkpoint")
            if state["source"] != w.version():
                raise ValueError("Wilderness version mismatch")
            manifest = dict(
                plan=plan,
                parent=state["digest"],
                initial=state["initial"],
                source=state["source"],
                runner=w.sim.P.sha(Path(__file__)),
                completed=state["next"],
            )
            w.frozen(root / "manifest.json", manifest)
            w.frozen(root / "parent.json", state["champion"])
            report["manifest"] = manifest
            a.write(review, report)
            report["history"] = audit(source)
            with (
                runner.Scheduler(size) as scheduler,
                patch.object(a, "simulate", scheduler.simulate),
            ):
                study(root, state, plan, workers, stop, report)
            report.update(phase="review", stage=None)
        except a.Paused:
            report["phase"] = "paused"
        except Exception as exc:
            report.update(phase="failed", error=str(exc)[:300])
            raise
        finally:
            a.write(review, report)


if __name__ == "__main__":
    if sys.argv[1:]:
        raise SystemExit("Research accepts only portal plans")
    marker = ROOT / "STOP"
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: marker.touch())
    profile = a.read(Path.cwd().parents[3] / "tuning.json")
    config = profile["winner"]["config"]
    workers = min(runner.capacity(), config[0] * config[1])
    if (
        workers < 1
        or profile.get("workload") != "wilderness"
        or config[2] not in (1, 2, 4, 8)
    ):
        raise SystemExit("Need a valid Wilderness profile and available workers")

    def execute(plan):
        root = ROOT / f"study-{plan['number']:03d}"
        run(root, w.ROOT, plan, workers, config[2], marker.exists)
        return a.read(root / "review.json")

    study_queue.drain(ROOT, execute, marker.exists)
