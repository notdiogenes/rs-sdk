"""A development-only history ablation, excluded from selection and qualification."""

import sys, json
from v164_long import observer, BASE, DEV, OUT, b, fit, prior, read, simulate


def compare(run):
    full = fit(False)
    disabled = dict(BASE, gear=full["gear"][:84] + [0.0] * 8)
    dest = OUT / "no-history.json.gz"
    if run:
        b.parity.save(dest, simulate(DEV, [disabled]))
    index = next(
        m["index"]
        for m in b.parity.read(OUT / "training.json")[-1]["ranked"]
        if m["policy"] == b.parity.digest(full)
    )
    rows = read(dest) + [
        dict(r, trial=1) for r in read(OUT / "round-4.json.gz") if r["trial"] == index
    ]
    prior.rank(DEV, [disabled, full], rows)
    stats = observer.compare(rows)
    stats["disabled"] = stats.pop("incumbent")
    stats["enabled"] = stats.pop("challenger")
    return dict(
        disabledPolicy=b.parity.digest(disabled),
        enabledPolicy=b.parity.digest(full),
        rows=b.parity.sha(dest),
        comparison=stats,
    )


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no arguments for replay")
    result = compare(sys.argv[1:] == ["run"])
    dest = OUT / "ablation.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Ablation replay failed")
    print(result["comparison"]["success"])
