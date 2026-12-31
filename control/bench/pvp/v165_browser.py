"""Replay the shipping Browser factory against frozen Referee records."""

import json, sys
from unittest.mock import patch
from v164_consensus import b, read, stage, prior
import v164_consensus_referee as archive

OUT = b.ROOT / "v165"
BLOCKS = [x for x in archive.MATCH if x[0] == "duel"]


def browser(root, model, current=True):
    engine = stage(root, model)
    b.bench.edit(
        root / b.parity.DUEL,
        [
            (
                "import { fullCombat }",
                (
                    "import { originalV165 } from '../../../webclient/src/bot/v165-candidate.ts';\nimport { fullCombat }"
                    if not current
                    else "import { browserModels } from '../../../webclient/src/bot/browser-models.ts';\nimport { fullCombat }"
                ),
            ),
            (
                "candidateCombat((mode, safety) => ({...unifiedPolicy(mode, safety, game.weights),...options(game.meta.arm,game.meta,true,watch)}))",
                "browserModels.v165" if current else "originalV165",
            ),
        ],
    )
    return engine


def run(retry=False):
    folder = archive.FOLDER
    blocks = BLOCKS
    reference = b.parity.read(archive.FOLDER / "comparison.json")

    def verified(name):
        path = folder / name
        if (
            b.parity.sha(path)
            != reference["hashes"][str(path.relative_to(b.parity.REPO))]
        ):
            raise ValueError(f"Frozen file changed: {name}")
        return path

    model = b.parity.read(OUT / "model.json")
    if model["referee"] != b.parity.digest(reference) or model[
        "policy"
    ] != b.parity.digest(model["hunter"]):
        raise ValueError("Wrong release")
    if retry:
        import v165_retry_referee as ref

        folder = ref.FOLDER
        blocks = [z for z in ref.MATCH if z[0] == "duel"]
        reference = b.parity.read(folder / "comparison.json")
        if reference["baseline"] != model["policy"]:
            raise ValueError("Wrong baseline")
    report = []
    with patch.object(
        b, "stage", lambda root, model: browser(root, model, retry)
    ), patch.object(
        b, "matches", lambda *_: [(b.CANDIDATE, r) for r in b.RIVALS]
    ), patch.object(
        b.prior, "outfits", prior.outfits
    ):
        groups = b.run(blocks, [model["hunter"]], False)
    for block, rows in zip(blocks, groups, strict=True):
        ref = read(verified(f"duel-duel-{block[2]}.json.gz"))
        expected = [r for r in ref if r["trial"] == 1]
        if len(rows) != 4 * block[3]:
            raise ValueError("Missing fights")
        # The Browser has one trial and no private training instrumentation.
        # Compare every other field, including tick-indexed action digest.
        for x, y in zip(expected, rows, strict=True):
            diff = {
                k: (x[k], y.get(k))
                for k in x
                if (k not in y or x[k] != y[k])
                and k
                not in (
                    "trial",
                    "changes",
                    "windows",
                    "retained",
                    "stock",
                    "expert",
                    "opportunities",
                    "revised",
                    "retryLog",
                )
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
    return dict(model=model["version"], rivals=list(b.RIVALS), safety=50, blocks=report)


if __name__ == "__main__":
    retry = "retry" in sys.argv[1:]
    if sys.argv[1:] not in ([], ["record"], ["retry"], ["retry", "record"]):
        raise SystemExit("[retry] [record]")
    result = run(retry)
    dest = (OUT / "retry" if retry else OUT) / "browser-parity.json"
    if "record" in sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Browser parity report mismatch")
    print(result)
