"""Depth comparisons from matched training trajectories, independent of gradients."""

import gzip
import json
from collections import Counter, defaultdict

from v15_population_referee import SOURCE, snapshots


def compare(rows):
    groups = defaultdict(list)
    for r in rows:
        if r["cell"].startswith("escape"):
            groups[r["venue"], r["path"][0][2]].append(r)
    result = {}
    for venue in ("arena", "browser"):
        sets = {}
        for depth in (6, 24, 96, 169, 233):
            block = groups[venue, depth]
            pairs = defaultdict(dict)
            for r in block:
                key = (r["step"], r["seed"], r["side"], r["rival"])
                pairs[key][r["branch"]] = r
            if len(pairs) != (64 if depth > 96 else 128) or len(block) != 2 * len(
                pairs
            ):
                raise ValueError("Incomplete panel")
            sets[depth] = set(pairs)
            changed = survival = personal = contrasts = combat = 0
            for pair in pairs.values():
                a, b = pair[0], pair[1]
                ends = {a["ending"], b["ending"]}
                changed += len(ends) > 1
                personal += len(ends) > 1 and "escape" in ends
                fatal = ends & {"double", "death"}
                safe = ends & {"escape", "win", "mutual", "opponentEscape"}
                survival += bool(fatal and safe)
                contrasts += bool(fatal and "escape" in ends)
                combat += bool(fatal and "win" in ends)
            result[f"{venue}/{depth}"] = {
                "starts": len(block),
                "pairs": len(pairs),
                "outcomes": Counter(r["ending"] for r in block),
                "changed": changed,
                "survivalChanged": survival,
                "oneEscape": personal,
                "escapeVsDeath": contrasts,
                "winVsDeath": combat,
                "personalExits": sum(
                    r["ending"] == "escape" and r["terminal"] == "exit" for r in block
                ),
                "personalLogouts": sum(
                    r["ending"] == "escape" and r["terminal"] == "logout" for r in block
                ),
                "idle": sum(not r["audit"]["steps"] for r in block),
                "trajectory": snapshots(block),
            }
        if not sets[6] == sets[24] == sets[96] == sets[169] | sets[233]:
            raise ValueError("Unmatched distances")
    return result


if __name__ == "__main__":
    rows = json.loads(gzip.decompress((SOURCE / "starts.json.gz").read_bytes()))
    (SOURCE / "depth.json").write_text(
        json.dumps(compare(rows), indent=2, allow_nan=False) + "\n"
    )
