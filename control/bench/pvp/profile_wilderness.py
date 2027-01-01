"""Offline, single-worker timing of decisions and server script execution."""

import json
from pathlib import Path
import tempfile
import time
from unittest.mock import patch

import run_wilderness as runner
import speed

prepare = runner.practice


def instrument(root, models):
    prepare(root, models)
    arena = root / runner.w.sim.P.LOCK / "pvp.ts"
    script = root / "server/engine/src/engine/script/ScriptRunner.ts"
    if not all(p.resolve().is_relative_to(root.resolve()) for p in (arena, script)):
        raise RuntimeError("Profiling requires a private engine copy")
    speed.replace(
        script,
        "static execute(state: ScriptState) {",
        """static execute(state: ScriptState) {
            const meter = (globalThis as any).practiceTiming;
            if (!meter || meter.inScript) return ScriptRunner.executeMeasured(state);
            const t = performance.now();
            meter.inScript = true;
            try {
                return ScriptRunner.executeMeasured(state);
            } finally {
                meter.scripts += performance.now() - t;
                meter.inScript = false;
            }
        }
        static executeMeasured(state: ScriptState) {""",
    )
    start = "const start = performance.now();"
    speed.replace(
        arena,
        start,
        """const meter = (globalThis as any).practiceTiming = {
            scripts: 0, decisions: 0, inScript: false
        };
        """ + start,
    )
    decide = "const decisions: MobileAction[] = views.map((v, i) => (done ? null : decide[i](frame, v)));"
    speed.replace(
        arena,
        decide,
        "const tDecision = performance.now();\n"
        + decide
        + "\nmeter.decisions += performance.now() - tDecision;",
    )
    end = "const ms = performance.now() - start;"
    path = json.dumps(str((root.parent / "profile.jsonl").resolve()))
    speed.replace(
        arena,
        end,
        end
        + """
        writeFileSync("""
        + path
        + """, JSON.stringify({ms, ticks, rounds, ...meter}) + '\\n', {flag:'a'});
        delete (globalThis as any).practiceTiming;""",
    )


def sample(profile):
    w = runner.w
    with tempfile.TemporaryDirectory() as tmp, runner.Scheduler(
        4
    ) as scheduler, patch.object(
        runner, "practice", instrument if profile else prepare
    ), patch.object(
        runner.a, "simulate", scheduler.simulate
    ):
        root = Path(tmp)
        parent = w.initial(root)
        receipts = []
        elapsed = 0
        for j, n in enumerate((1, 4, 4)):
            seed = runner.SEED + j * 64
            pool = w.population(parent, seed, j)
            pairs = [(i, k) for i in range(9) for k in (9, 10)]
            start = time.monotonic()
            rows = w.play(
                root / f"round-{j+1:02d}",
                [("wilderness", "escape30", seed, n)],
                pool + [parent, pool[1]],
                pairs,
                1,
                lambda: False,
            )
            if j:
                elapsed += time.monotonic() - start
            receipts.append(rows)
        result = dict(digest=runner.a.checkpoint_id(receipts), seconds=elapsed)
        if profile:
            path = Path(scheduler.temp.name) / "round-01/profile.jsonl"
            readings = [json.loads(line) for line in path.read_text().splitlines()]
            if [(x["rounds"], x["ticks"]) for x in readings] != [
                (len(g), sum(row["ticks"] for row in g)) for g in receipts
            ]:
                raise ValueError("Incomplete profile")
            result.update(
                {
                    k: sum(row[k] for row in readings[1:])
                    for k in ("rounds", "ticks", "ms", "decisions", "scripts")
                }
            )
        return result


if __name__ == "__main__":
    plain = sample(False)
    report = sample(True)
    if plain["digest"] != report["digest"]:
        raise ValueError("Instrumented combat replay mismatch")
    print(
        json.dumps(
            dict(
                report,
                control_seconds=plain["seconds"],
                decisions_pct=100 * report["decisions"] / report["ms"],
                scripts_pct=100 * report["scripts"] / report["ms"],
            ),
            indent=2,
        )
    )
