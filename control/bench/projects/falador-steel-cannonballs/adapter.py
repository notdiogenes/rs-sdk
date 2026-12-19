"""Dispatch each fixture to its declared project helper."""
from importlib import import_module

from support import HERE

HANDLERS = {
    "finish": "finish", "finish-pair": "finish_pairs", "action": "action_faults",
    "fault": "faults", "pair-loss": "pair_loss", "transition": "transition",
    "navigation": "navigation", "stock": "stock_cases", "supply": "standard",
    "contention": "contention", "runtime": "runtime", "dialogue": "dialogue",
}


def module(case):
    group = case["fixture"].get("group")
    return MODULES[HANDLERS[group] if group else "standard"]


# Resolve imports during main.load_adapter, while its project directory is on sys.path.
# Every helper must be listed in adapterFiles and assigned to the relevant group or stage.
from suite import load
FILES = load(HERE / "suite.json")["adapterFiles"]
MODULES = {name: import_module(name) for name in sorted(set(HANDLERS.values()))
           if name + ".py" in FILES}


def seed_config(case):
    from support import seed_config as common_seed
    return getattr(module(case), "seed_config", common_seed)(case)


def prepare_game(game, case):
    prepare = getattr(module(case), "prepare_game", None)
    if prepare:
        return prepare(game, case)


def api(case):
    return () if module(case).__name__ in ("standard", "finish") else (vars(MODULES["standard"]),)


def exercise(game, case, initial):
    return module(case).exercise(game, case, initial, *api(case))


def verify_reload(game, case, live, reloaded):
    return module(case).verify_reload(game, case, live, reloaded, *api(case))
