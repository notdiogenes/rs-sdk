"""Replay the shipping Browser factory against frozen Referee records."""

import json, sys
from unittest.mock import patch
import v164_routing as archive
from v164_recheck import b, read, stage, seeds
from v161_bench import outfits

BLOCKS = [block for block in archive.DESIGN if block[0] == "duel"]
STAFF = seeds(archive.PROBE)


def browser(root, model):
    engine = stage(root, model)
    b.bench.edit(
        root / b.parity.DUEL,
        [
            (
                "import { fullCombat }",
                "import { v164Browser } from '../../../webclient/src/bot/v164-candidate.ts';\nimport { fullCombat }",
            ),
            (
                "candidateCombat((mode, safety) => ({...unifiedPolicy(mode, safety, game.weights),...options(game.meta.arm,game.meta,true,watch)}))",
                "v164Browser",
            ),
        ],
    )
    return engine


def gear(seed, held):
    if seed in STAFF:
        return "water-staff", b.parity.STAFF, b.parity.STAFF
    return outfits(seed, held)


def run():
    reference = b.parity.read(archive.FOLDER / "comparison.json")

    def verified(name):
        path = archive.FOLDER / name
        if (
            b.parity.sha(path)
            != reference["hashes"][str(path.relative_to(b.parity.REPO))]
        ):
            raise ValueError(f"Frozen file changed: {name}")
        return path

    model = b.parity.read(verified("model.json"))
    report = []
    with patch.object(b, "stage", browser), patch.object(
        b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
    ), patch.object(b.prior, "outfits", gear):
        groups = b.run(BLOCKS, [model["hunter"]], False)
    for block, rows in zip(BLOCKS, groups, strict=True):
        ref = read(verified(f"duel-duel-{block[2]}.json.gz"))
        expected = [r for r in ref if r["trial"] == 1]
        if len(rows) != 4 * block[3]:
            raise ValueError("Missing fights")
        # The Browser has one trial and no private training instrumentation.
        # Compare every other field, including tick-indexed action digest.
        for x, y in zip(expected, rows, strict=True):
            diff = {
                k: (x[k], y[k])
                for k in x
                if x[k] != y[k] and k not in ("trial", "changes", "windows", "retained")
            }
            if diff:
                raise ValueError((x["seed"], x["side"], x["rival"], diff))
        report.append(
            dict(
                firstSeed=block[2],
                seeds=block[3],
                matched=len(rows),
                wins=sum(r["win"] for r in rows),
                timeouts=sum(r["timeout"] for r in rows),
                snareStarts=sum(r["snare"] > 0 for r in rows),
                walkUnderStarts=sum(r["under"] > 0 for r in rows),
                actionDigests=b.parity.digest([r["actions"] for r in rows]),
            )
        )
    return dict(model=model["schema"], rivals=list(b.RIVALS), safety=50, blocks=report)


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["record"]):
        raise SystemExit("record or no args for verification")
    result = run()
    dest = b.OUT / "browser-parity.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Browser parity report mismatch")
    print(result)
