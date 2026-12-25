"""Build a reusable single-session Doric mining project for the shared bench."""

import shutil
from pathlib import Path

from doric import DORIC_SPEC
import doric_mining as mining
from main import verify_outcome
from suite import bootstrap, load, plan, write


def mining_fixture(directory, probe=None):
    fallbacks = [
        dict(cohort="end-to-end", item=name, itemId=item, count=count, sourceCoverage="behavior",
             resolver="control/tasks/supply-sources.ts#resolveItemSupply",
             limits="Mining 41 with a rune pickaxe", handoff="Deliver all three materials to Doric",
             sources=[dict(id="doric-mine", requires="Mining level and usable pickaxe", behavior="mine-rock",
                           fault="No materials carried or banked", case=f"mine-{item}")])
        for item, (name, count, _) in mining.ITEMS.items()
    ]
    files = [*DORIC_SPEC["checksumFiles"], mining.STOCK_READER, "control/tasks/supply-sources.ts",
             "control/tasks/supply-requirements.ts", "sdk/requirements.ts", "sdk/mining-tools.ts",
             "sdk/actions.ts", "sdk/index.ts", "sdk/execution-context.ts", "sdk/obstacle.ts",
             "sdk/navgrid/travel-executor.ts"]
    entry = dict(DORIC_SPEC["checkpoints"][0], entry="Untouched journal, rune pickaxe and empty bank")
    spec = dict(DORIC_SPEC, slug="doric-mine", title="Doric mining regression", checksumFiles=files,
                itemFallbacks=fallbacks, checkpoints=[entry])
    project = bootstrap(spec, directory)
    shutil.copyfile(mining.__file__, project / "adapter.py")
    suite = project / "suite.json"
    manifest = load(suite)
    if probe == "iron-loss":
        helper = Path(__file__).parent / "reports" / "doric-iron-loss.ts"
        shutil.copyfile(helper, project / helper.name)
        manifest["adapterFiles"] = [helper.name]
    for case in manifest["cohorts"]["end-to-end"]["cases"]:
        if "I02" in case["scenarios"]:
            case.update(fixture={"noMaterials": True})
            if probe:
                case["fixture"]["probe"] = probe
            case["checks"].append("all-mined")
            if probe == "iron-loss":
                case["checks"].append("iron-loss")
    write(suite, manifest)
    return suite


def verify_all(manifest, observation, seed):
    # The normal runner already checks the selected case. Validate each projection
    # against its own declared target without creating any extra gameplay passes.
    proofs = observation["checks"]["all-mined"]
    for item in mining.ITEMS:
        case, = plan(manifest, "end-to-end", seed, only=f"mine-{item}")
        checks = {**proofs[str(item)], "all-mined": proofs}
        if "iron-loss" in case["checks"]:
            checks["iron-loss"] = observation["checks"]["iron-loss"]
        verify_outcome(dict(observation, checks=checks), case)
