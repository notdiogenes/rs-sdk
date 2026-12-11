"""Run Merlin's 400 ms preparation, acceptance and boarding cohorts on the current checkout.

Fetch the archived fixtures once with git fetch origin refs/heads/quest/merlins-crystal.
Run with COHORT --plan to inspect the cases, or COHORT OUTPUT --jobs 2 to qualify.
The prepare--start pair also needs --qualified PREPARE_OUTPUT START_OUTPUT.
"""

import argparse
from contextlib import contextmanager
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
import local_game
import main as bench
from suite import GATE, load, plan, require, write

ARCHIVE = "d1eb0156d286bc9b9c03bdc2581725e51f504e8b"
COHORTS = ("prepare", "start", "board-outbound", "prepare--start")
PRELOADS = ("boundary.ts", "prepare-prior-task.ts", "prepare-bank-faults.ts",
            "pair-observation.ts", "start-faults.ts", "return-board-faults.ts")


def archived(name, directory=HERE):
    path = (directory / name).relative_to(ROOT)
    return subprocess.check_output(["git", "-C", ROOT, "show", f"{ARCHIVE}:{path}"], text=True)


def stage(project):
    # Preserve the archived matrix and each stimulus assertion. Only the stock
    # purchase audit and the controller's lifetime contract changed for these cases.
    spec = json.loads(archived("suite.json"))
    files = set(spec["checksumFiles"])
    files.update(load(HERE / "bread-cases.json")["checksumFiles"])
    files.update(load(HERE / "food-cases.json")["checksumFiles"])
    files.update(load(HERE / "supply-cases.json")["checksumFiles"])
    files.update(("control/tasks/food.ts", "control/tasks/food-cooking.ts", "control/tasks/food-cake.ts",
                  "control/tasks/food-shop.ts", "control/tasks/quests/artisan-training.ts",
                  "sdk/execution-context.ts", "sdk/audit-trace.ts", "sdk/action-quantity.ts"))
    spec.update(checksumFiles=sorted(files), archivedFixtures=ARCHIVE,
                adapterFiles=[*PRELOADS, "gates.py", "gate_audit.py", "checkpoint.py"])
    write(project / "suite.json", spec)
    for name in ("gates.py", "gate_audit.py"):
        shutil.copyfile(HERE / name, project / name)
    for name in PRELOADS:
        source = archived(name)
        if name == "prepare-prior-task.ts":
            source = source.replace("    const end = performance.now() + 45_000;\n", "")
            source = re.sub(r"^ +if \(performance.now\(\) >= end\).*\n", "", source, flags=re.M)
            require("Timed out waiting" not in source, "Unexpected timer in prior-task fixture")
        (project / name).write_text(source)
    adapter = archived("adapter.py")
    adapter = re.sub(r"\.wait\(timeout=\d+\)", ".wait()", adapter)
    adapter = re.sub(r", timeout=\d+\)", ")", adapter)
    require("timeout=" not in adapter, "Unexpected deadline in archived adapter")
    (project / "adapter.py").write_text(adapter + "\nfrom gate_audit import verify_empty_bank\n")
    # The pinned fixture verified the saved account after restarting the world,
    # including when boarding locks the logout button.
    (project / "checkpoint.py").write_text(archived("local_game.py", local_game.TOOLS))
    return spec


def checkpoint_game(project):
    checkpoint = bench.load_adapter(project / "checkpoint.py")
    checkpoint.TOOLS = local_game.TOOLS
    require(checkpoint.TICK_MS == bench.TICK_MS == 400, "Unexpected local engine tick")

    class GateGame(checkpoint.LocalGame):
        @contextmanager
        def started(self, config):
            try:
                with super().started(config) as initial:
                    yield initial
            finally:
                shutil.rmtree(self.directory / "cache", ignore_errors=True)

        def wait_for_state(self, predicate):
            # H01/H02 are synchronized by observed events, never by elapsed time.
            while True:
                state = self.state()
                if state and predicate(state):
                    return state
                require(all(p.poll() is None for p in self.processes if p is not self.processes[0]),
                        "Local process exited before the task-switch stimulus")
                time.sleep(.05)

        def reload(self):
            return super().reload(restart_world=True)

    return GateGame


def require_qualified(args, spec):
    require(args.qualified, "The pair needs --qualified PREPARE_OUTPUT START_OUTPUT")
    current = bench.hashes(bench.checked_paths(ROOT, [spec["script"], *spec["checksumFiles"]]))
    project = bench.checked_paths(args.suite.parent, ["suite.json", "adapter.py", *spec["adapterFiles"]])
    helpers = bench.checked_paths(local_game.TOOLS, ["main.py", "suite.py", "local_game.py", "seed.ts", "logout.ts"])
    project.update({f"runner/{name}": path for name, path in helpers.items()})
    for step, output in zip(args.cohort.split("--"), args.qualified):
        result = load(output / "summary.json")
        require(result["cohort"] == step and result["gate"] == "pass" and result["freshGatePasses"] >= GATE and
                result["failures"] == result["incomplete"] == 0 and result["tickMs"] == 400 and result["unchanged"],
                f"Missing a fresh {step} pass")
        require(result["candidate"] == result["engine"] == bench.revision(ROOT) and
                result["candidateChecksums"] == current and result["suiteChecksums"] == bench.hashes(project),
                f"{step} was qualified on different inputs")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("cohort", choices=COHORTS)
    cli.add_argument("output", type=Path, nargs="?")
    cli.add_argument("--jobs", type=int, default=1)
    cli.add_argument("--plan", action="store_true")
    cli.add_argument("--seed", type=int)
    cli.add_argument("--fixture-seed", type=int)
    cli.add_argument("--qualified", nargs=2, type=Path)
    cli.set_defaults(candidate=ROOT, engine=ROOT, bun="bun", world=None)
    args = cli.parse_args()
    # Preserve the exact repository depth so all archived Bun imports resolve
    # against the candidate, without checking out a different controller.
    with TemporaryDirectory(prefix="gate-", dir=HERE.parent) as folder:
        project = Path(folder)
        args.suite = project / "suite.json"
        spec = stage(project)
        if args.plan:
            cases = plan(spec, args.cohort, args.seed if args.seed is not None else 7368)
            print(json.dumps(cases, indent=2))
            return 0
        require(args.output, "Provide a fresh output path")
        if "--" in args.cohort:
            require_qualified(args, spec)
        bench.LocalGame = checkpoint_game(project)
        return bench.campaign(args, spec)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
