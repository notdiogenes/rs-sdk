"""Replay the shipped hunter against every matched Wilderness pursuit record."""

import json
import sys
from unittest.mock import patch
import v165_wilderness_referee as ref
from v165_wilderness_referee import b, outfits, stage, read, FOLDER


def browser(root, model):
    engine = stage(root, model)
    fixture = root / b.parity.LOCK / "mixed-fixture.ts"
    b.bench.edit(
        fixture,
        [
            (
                "function options(version,meta,own,watch){",
                """
import { v165PursuitPolicy } from '../../../webclient/src/bot/v165-candidate.ts';
function options(version,meta,own,watch){
    if (!own && meta.escape && version==='v16.4') return v165PursuitPolicy();
""",
            ),
        ],
    )
    return engine


def replay():
    frozen = b.parity.read(FOLDER / "comparison.json")
    if not frozen["results"]["pursuit"]["passed"]:
        raise ValueError("Not qualified")
    results = []
    with patch.object(b, "stage", browser), patch.object(
        b.prior, "outfits", outfits
    ), patch.object(b, "matches", lambda *_: [(r, b.CANDIDATE) for r in b.RIVALS]):
        for block in ref.MATCH:
            if not block[1].startswith("escape"):
                continue
            path = ref.path(block)
            if (
                b.parity.sha(path)
                != frozen["hashes"][str(path.relative_to(b.parity.REPO))]
            ):
                raise ValueError("Changed reference")
            expected = [
                r
                for r in read(path)
                if r["arm"] == b.CANDIDATE and r["cell"].startswith("pursuit")
            ]
            (group,) = b.run([block], [ref.check()], False)
            rows = [r for r in group if r["cell"].startswith("pursuit")]
            if len(rows) != 4 * block[3]:
                raise ValueError("Incomplete replay")
            for x, y in zip(expected, rows, strict=True):
                diff = {
                    k: (v, y.get(k))
                    for k, v in x.items()
                    if v != y.get(k)
                    and k
                    not in (
                        "decisions",
                        "routes",
                        "retained",
                        "windows",
                        "changes",
                        "choices",
                        "confirmed",
                    )
                }
                if diff:
                    raise ValueError((x["seed"], x["side"], x["rival"], diff))
            results.append(
                dict(
                    block=block,
                    starts=len(rows),
                    actions=b.parity.digest([r["actions"] for r in rows]),
                )
            )
    return dict(starts=sum(r["starts"] for r in results), blocks=results)


if __name__ == "__main__":
    data = json.dumps(replay(), indent=2) + "\n"
    dest = FOLDER / "pursuit-parity.json"
    if sys.argv[1:] == ["record"]:
        dest.write_text(data)
    elif sys.argv[1:] or dest.read_text() != data:
        raise ValueError("Parity mismatch")
    print(data)
