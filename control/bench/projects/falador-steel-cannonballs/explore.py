"""Observe one clean controller fixture without awarding campaign or pair credit.

Run from a packed repository root, e.g.
python3 control/bench/projects/falador-steel-cannonballs/explore.py cast
"""

import argparse
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = Path.cwd().resolve()
sys.path.insert(0, str(ROOT / "control/bench/script-project"))
from main import load_adapter, revision, run_fixture
from local_game import TICK_MS, digest
from suite import load_suite, require


def main():
    spec = load_suite(HERE / "suite.json")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cohort", choices=spec["cohorts"])
    parser.add_argument("--engine", type=Path, default=ROOT)
    parser.add_argument("--bun", default="bun")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    args.candidate = ROOT
    args.engine = args.engine.resolve()
    args.world = None
    bun = shutil.which(args.bun)
    require(bun and (args.engine / "server/engine/data/pack").is_dir(), "Need Bun and packed engine")
    bun = str(Path(bun).resolve())
    cohort = spec["cohorts"][args.cohort]
    case = next(c for c in cohort["cases"] if c["id"] == "clean")
    require(case["fixture"] and not case["scenarios"], "Clean fixture is not wired")
    case = dict(case, steps=cohort["steps"], values={}, seed=secrets.randbits(48))
    if args.output:
        args.output = args.output.resolve()
        args.output.mkdir(mode=0o700)
    else:
        args.output = Path(tempfile.mkdtemp(prefix=f"falador-{args.cohort}-")).resolve()
    print(f"Exploration only. Receipt at {args.output}/001-clean/receipt.json", flush=True)
    metadata = {
        "cohort": args.cohort, "exploratory": True, "freshGatePasses": 0, "accountTag": secrets.token_hex(3),
        "candidate": revision(ROOT), "engine": revision(args.engine), "liteBackend": "bun", "tickMs": TICK_MS,
        "bun": subprocess.check_output([bun,"--version"], text=True).strip(), "python": sys.version.split()[0],
        "candidateChecksums": {file: digest(ROOT / file) for file in [spec["script"], *spec["checksumFiles"]]},
        "suiteChecksums": {file: digest(HERE / file) for file in ["adapter.py","suite.json", *spec["adapterFiles"]]},
    }
    adapter = load_adapter(HERE / "adapter.py")
    receipt = run_fixture(args, spec, case, 1, adapter, metadata, bun)
    return 0 if receipt["outcome"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())
