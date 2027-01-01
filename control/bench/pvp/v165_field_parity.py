"""Replay Frontier in the Browser seat against frozen Deathmatch and Escape starts."""

import json
import sys
from unittest.mock import patch

import v165_wilderness_referee as ref
from v164_referee import score
from v165_wilderness_referee import FOLDER, b, outfits, read, stage


def browser(root, model):
    engine = stage(root, model)
    b.bench.edit(
        root / b.parity.LOCK / "mixed-fixture.ts",
        [
            (
                "import { candidateCombat }",
                """import { browserModels } from '../../../webclient/src/bot/browser-models.ts';
import { candidateCombat }""",
            ),
            (
                "candidateCombat(() => ({ ...extra, backbone: base!, weights: test.weights!, routeTrace, allowRescue: false }))",
                "browserModels.v165",
            ),
        ],
    )
    return engine


def replay(role):
    arm = {"deathmatch": b.CANDIDATE, "escape": "v15"}[role]
    frozen = b.parity.read(FOLDER / "comparison.json")
    result = []
    # The shipping controller omits private Referee counters. Keep every outcome,
    # tick-indexed action digest, equipment count, starting position and kit.
    counters = {
        "retained",
        "windows",
        "changes",
        "choices",
        "confirmed",
        "stock",
        "expert",
        "opportunities",
        "revised",
        "retryLog",
    }
    with patch.object(b, "stage", browser), patch.object(
        b.prior, "outfits", outfits
    ), patch.object(b, "matches", lambda *_: [(arm, r) for r in b.RIVALS]):
        for block in ref.MATCH:
            if not block[1].startswith(role):
                continue
            path = ref.path(block)
            if (
                b.parity.sha(path)
                != frozen["hashes"][str(path.relative_to(b.parity.REPO))]
            ):
                raise ValueError("Changed reference")
            expected = [
                r for r in read(path) if r["arm"] == arm and r["cell"] == block[1]
            ]
            (rows,) = b.run([block], [ref.check()], False)
            if len(rows) != 4 * block[3]:
                raise ValueError("Incomplete replay")
            for x, y in zip(expected, rows, strict=True):
                diff = {
                    k: (v, y.get(k))
                    for k, v in x.items()
                    if k not in counters and v != y.get(k)
                }
                if diff:
                    raise ValueError((x["seed"], x["side"], x["rival"], diff))
            result.append(
                dict(
                    block=block,
                    starts=len(rows),
                    successes=sum(map(score, rows)),
                    actions=b.parity.digest([r["actions"] for r in rows]),
                )
            )
    return dict(starts=sum(r["starts"] for r in result), blocks=result)


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("deathmatch", "escape"):
        raise SystemExit("deathmatch|escape [record]")
    role = sys.argv[1]
    data = json.dumps(replay(role), indent=2) + "\n"
    dest = FOLDER / f"{role}-parity.json"
    if sys.argv[2:] == ["record"]:
        dest.write_text(data)
    elif sys.argv[2:] or dest.read_text() != data:
        raise ValueError("Parity mismatch")
    print(data)
