"""Run the outbound boarding matrix with its archived current-HP save fixture."""
import argparse
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from gates import HERE, ROOT, archived, bench, checkpoint_game, require, stage, write


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--jobs", type=int, default=1)
    parser.add_argument("--seed", type=int)
    parser.add_argument("--fixture-seed", type=int)
    parser.set_defaults(candidate=ROOT, engine=ROOT, bun="bun", world=None, cohort="board-outbound")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="gate-", dir=HERE.parent) as folder:
        project = Path(folder)
        args.suite = project / "suite.json"
        spec = stage(project)
        # Only seed.ts reads this fixture tree. The controller and engine keep the
        # current checkout. Hash the generator and its re-export with the suite.
        for name in ("sdk/test/utils/save-generator.ts", "sdk/spells.ts"):
            dest = project / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(archived(name, ROOT))
            spec["adapterFiles"].append(name)
        shutil.copyfile(__file__, project / "board-gate.py")
        spec["adapterFiles"].append("board-gate.py")
        write(args.suite, spec)

        class BoardingGame(checkpoint_game(project)):
            def _spawn(self, command, cwd, env, log):
                if log == "seed.log":
                    require(Path(command[1]).name == "seed.ts" and command[2] == ROOT, "Unexpected seed invocation")
                    command = [*command[:2], project, *command[3:]]
                return super()._spawn(command, cwd, env, log)

        bench.LocalGame = BoardingGame
        return bench.campaign(args, spec)


if __name__ == "__main__":
    raise SystemExit(main())
