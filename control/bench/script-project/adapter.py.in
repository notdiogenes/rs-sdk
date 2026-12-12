"""Task-specific setup, actions, and evidence for the script's fixture cases."""


def seed_config(case):
    """Return the SaveConfig for this seed and its selected dimension values."""
    raise NotImplementedError("Map case fixture, seed, and values to the actual starting save")


def exercise(game, case, initial):
    """Run the normal controller and return live checks, fault evidence, and outcome."""
    # Declare stopEnv and the applicable stage helpers in suite.json. Use
    # env={"RS_BENCH_STOP": case["steps"][-1]} on every controller launch
    # when stopEnv is RS_BENCH_STOP, including after a planned restart.
    # For a supplyTarget, observe faults.I02, the source-<id> tick and the
    # required-items ID/count before consumption. Verify the next handoff.
    raise NotImplementedError("Exercise this case and verify the actual game effects")


def verify_reload(game, case, live, reloaded):
    """Return named checks that prove the expected state survived game reload."""
    raise NotImplementedError("Verify the saved handoff or protected state")
