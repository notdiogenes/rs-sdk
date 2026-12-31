"""Export the exact policy from an independently replayed qualification."""

import json, sys
import v164_consensus_referee as referee
from v164_consensus import b, BASE, OUT


def checkpoint(result, policy):
    if (
        not result["passed"]
        or not all(result["checks"].values())
        or result["checks"] != referee.observer.gate(result["comparison"])
    ):
        raise ValueError("Promotion checks failed")
    digest = b.parity.digest(policy)
    if digest != b.parity.read(OUT / "model.json")["policy"]:
        raise ValueError("Policy changed after benchmarking")
    return dict(
        version="v16.5",
        parent="v16.4",
        parentPolicy=b.parity.digest(BASE),
        policy=digest,
        hunter=policy,
        referee=b.parity.digest(result),
    )


def qualify():
    report = referee.report()
    if report != b.parity.read(referee.FOLDER / "comparison.json"):
        raise ValueError("Referee replay mismatch")
    return checkpoint(report, referee.train.fit(False))


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["export"]):
        raise SystemExit("export or no arguments for replay")
    model = qualify()
    dest = b.ROOT / "v165" / "model.json"
    if args:
        dest.parent.mkdir(exist_ok=True)
        dest.write_text(json.dumps(model, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != model:
        raise ValueError("Release mismatch")
    print(model["version"], model["policy"])
