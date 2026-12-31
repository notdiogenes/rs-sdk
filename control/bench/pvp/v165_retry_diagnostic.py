"""Replay the original rejected equipment switches, separate from fresh comparisons."""

import v165_weapons as diag
from unittest.mock import patch
from v165_retry import BASE, b, OUT, stage, read, prior, metrics


def run(policy):
    def simulate(blocks, _):
        with patch.object(b, "stage", stage), patch.object(
            b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
        ), patch.object(b.prior, "outfits", prior.outfits):
            return b.run(blocks, [dict(BASE, retry=policy)], False)

    with patch.object(diag, "simulate", simulate):
        return diag.inspect(True)


import json, sys


def report(simulate=False):
    baseline = read(diag.OUT / "trace-0.json.gz")
    manifest = b.parity.read(OUT / "training.json")
    summary = {}
    for name, policy in [
        ("original", None),
        ("duel", manifest["retry"]["duel"]),
        ("pooled", manifest["pooled"]),
    ]:
        rows = baseline
        if policy:
            path = OUT / f"cases-{policy['wait']}.json.gz"
            if simulate:
                b.parity.save(path, run(policy))
            rows = read(path)
        for x, y in zip(baseline, rows, strict=True):
            if (
                diag.key(x) != diag.key(y)
                or x["opening"] != y["opening"]
                or x["kit"] != y["kit"]
                or not x["sword"]
                or any(
                    y[k] for k in ("errors", "violations", "unconfirmed", "premature")
                )
            ):
                raise ValueError("Invalid or unpaired replay")
        summary[name] = dict(
            policy=policy,
            **metrics(rows, policy),
            whip=sum(r["whip"] for r in rows),
            sword=sum(r["sword"] for r in rows),
        )
    return summary


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no args for verification")
    results = report(args == ["run"])
    path = OUT / "diagnostic.json"
    if args:
        path.write_text(json.dumps(results, indent=2) + "\n")
    elif results != b.parity.read(path):
        raise ValueError("Diagnostic mismatch")
    print(results)
