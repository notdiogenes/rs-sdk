"""Offline confirmation of a frozen portal checkpoint. Never deploys a policy."""

import argparse
import hashlib
import json
from pathlib import Path
from unittest.mock import patch

import mechanics
import rs_pvp_referee as referee
import training_lineup as lineup

a = referee.a


def verify_model(model, digest):
    weights = a.weights(model)
    if (
        a.checkpoint_id(model) != digest
        or model != a.seq.policy(weights)
        or not mechanics.valid(weights)
    ):
        raise ValueError("Unexpected checkpoint")
    return model


def read_export(path, expected):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError("Export checksum mismatch")
    bundle = json.loads(raw)
    report, ref, validation = bundle["report"], bundle["referee"], bundle["validation"]
    key = report["candidate"]
    verify_model(bundle["model"], key)
    if (
        bundle["schema"] != 1
        or bundle["plans"]["lineup"] != lineup.SPEC
        or (
            len(a.weights(bundle["model"])) == mechanics.ROWS
            and bundle["plans"].get("search") != mechanics.SPEC
        )
        or report["outcome"] != "breakthrough"
        or ref["candidate"] != key
        or ref["baseline"] != a.checkpoint_id(a.PARENT)
        or report["baseline"] != ref["baseline"]
        or ref["passed"] is not True
        or ref["checks"] != dict.fromkeys(referee.CHECKS, True)
        or report["checks"] != ref["checks"]
        or a.observer.gate(ref["comparison"]) != ref["checks"]
        or report["validation"] != validation["scores"]
        or validation["winner"] != report["selected"]
        or not 2 <= report["selected"] < len(report["validation"])
        or report["validation"][report["selected"]]["digest"] != key
    ):
        raise ValueError("Inconsistent original qualification")
    return bundle


def opponents(bundle, earlier):
    models = {"v16.4": referee.v164_equipment.BASE, "patched v16.5": a.PARENT}
    plan = bundle["plans"]["referee-plan"]
    for item in earlier:
        n = item["report"]["cycle"]
        if n >= bundle["report"]["cycle"]:
            raise ValueError("Not an earlier champion")
        models[f"champion {n}"] = item["model"]
    if (
        plan["cycle"] != bundle["report"]["cycle"]
        or plan["direct"] != 768
        or plan["opponents"] != [*referee.BUILTIN, *models]
        or plan["opponents"] != bundle["referee"]["opponents"]
        or plan["digests"] != {k: a.checkpoint_id(v) for k, v in models.items()}
    ):
        raise ValueError("Missing or changed opponent")
    return models


def design(n):
    # One immutable confirmation block per cycle. Stop before local parity
    # probes at 4131600000, well below the pursuit and training reservations.
    first = 4131500000 + (n - 19) * 1024
    if n < 19 or first + 704 > 4131600000:
        raise ValueError("No reserved confirmation block")
    with patch.object(a.archived, "DIRECT", referee.DIRECT):
        schedule = a.schedule(n, 8)[2]
    offset = first - schedule[0][0][2]
    return [[(v, c, s + offset, k) for v, c, s, k in panel] for panel in schedule]


def confirm(folder, n, model, models, workers):
    joint = len(a.weights(model)) == mechanics.ROWS
    stage_fn = mechanics.stage if joint else a.train.stage
    with a.exclusive(folder), lineup.lineup(), patch.object(
        a.train, "stage", stage_fn
    ), patch.object(a.archived, "DIRECT", referee.DIRECT):
        plan = dict(
            cycle=n,
            source=a.versions(),
            candidate=a.checkpoint_id(model),
            opponents={k: a.checkpoint_id(v) for k, v in models.items()},
            referee=a.b.parity.sha(Path(referee.__file__)),
            lineup=a.b.parity.sha(Path(lineup.__file__)),
        )
        if joint:
            plan["mechanics"] = mechanics.SPEC
        path = folder / "confirmation.json"
        stage = folder / "referee"
        if path.exists():
            if a.read(path) != plan:
                raise ValueError("Changed confirmation plan")
        elif stage.exists():
            raise ValueError("Untracked confirmation ledger")
        else:
            a.write(path, plan)
        previous = a.load_stage(stage)
        result = referee.qualify(stage, design(n), model, workers, models=models)
        if previous is not None and any(previous[k] != v for k, v in result.items()):
            raise ValueError("Changed Referee result")
        a.save_stage(stage, result)
        return a.load_stage(stage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("sha256")
    parser.add_argument(
        "--earlier", nargs=2, action="append", default=[], metavar=("EXPORT", "SHA256")
    )
    parser.add_argument("--workers", type=int, choices=(1, 2, 3, 4, 5, 6), default=2)
    args = parser.parse_args()
    bundle = read_export(args.export, args.sha256)
    models = opponents(bundle, [read_export(Path(f), s) for f, s in args.earlier])
    n = bundle["report"]["cycle"]
    result = confirm(
        Path("runs/confirmation") / f"cycle-{n:06d}",
        n,
        bundle["model"],
        models,
        args.workers,
    )
    print(
        json.dumps(
            {
                k: result[k]
                for k in ("candidate", "checks", "passed", "fights", "seeds")
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
