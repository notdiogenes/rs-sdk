"""Learn a bounded retry schedule on local paired combats. No changes to tactics."""

from unittest.mock import patch
import json, sys
from v165_browser import OUT as PARENT, b, stage as original, read, prior, archive

OUT = PARENT / "retry"
BASE = b.parity.read(PARENT / "model.json")["hunter"]
POOL = [BASE] + [
    dict(BASE, retry=dict(limit=l, wait=w)) for l, w in [(1, 0), (1, 1), (1, 2), (2, 0)]
]


def stage(root, model):
    engine = original(root, model)
    for path in (root / b.parity.LOCK / "mixed-fixture.ts", root / b.parity.DUEL):
        venue = "duel" if path == root / b.parity.DUEL else "field"
        b.bench.edit(
            path,
            [
                (
                    "return {counter:search?.cf",
                    """return {equipmentRetry:search?.retry&&!meta.escape?{...(search.retry.__venue__??search.retry),record(event,id,count){
            if(own){
                const m=watch.metrics;
                (m.retryLog??=[]).push([event,id,count]);
            }
            }}:undefined,counter:search?.cf""".replace(
                        "__venue__", venue
                    ),
                ),
                (
                    "? (incumbent?"
                    + json.dumps(prior.BASE)
                    + ":pool[meta.trial]):undefined;",
                    "? (incumbent?"
                    + json.dumps(BASE)
                    + ":pool[meta.trial]):undefined;",
                ),
            ],
        )
    return engine


def blocks(i):
    seed = 4000000000 + i * 10000
    cell = "deathmatch22" if i == 0 else "deathmatch30"
    return [
        ("duel", "duel", seed, 32),
        ("arena", cell, seed + 1000, 16),
        ("wilderness", cell, seed + 2000, 16),
    ]


def batch(i, duel, run):
    schedule = blocks(i)[:1] if duel else blocks(i)[1:]
    path = OUT / f"batch-{i}-{int(duel)}.json.gz"
    rival = b.RIVALS[i]
    if run:
        OUT.mkdir(exist_ok=True)
        with patch.object(b, "stage", stage), patch.object(
            b, "matches", lambda *_: [(b.CANDIDATE, rival)]
        ), patch.object(b.prior, "outfits", lambda seed, _: prior.outfits(seed, False)):
            records = sum(b.run(schedule, POOL, False), [])
            b.parity.save(path, records)
    rows = read(path)
    with patch.object(prior, "RIVAL", rival):
        score = prior.rank(schedule, POOL, rows)
    print(i, duel, [(r["index"], r["wins"], r["timeout"]) for r in score])
    return rows


def metrics(rows, policy):
    events = [e for r in rows for e in r.get("retryLog", [])]
    if events and not policy:
        raise ValueError("Retry on baseline")
    if any(n > policy["limit"] for a, k, n in events):
        raise ValueError("Exceeded budget")
    return dict(
        starts=len(rows),
        wins=sum(map(prior.ref.score, rows)),
        timeouts=sum(r["timeout"] for r in rows),
        requests=sum(r["requests"] for r in rows),
        **{
            key: sum(a == key for a, k, n in events)
            for key in ("miss", "retry", "recovered", "exhausted")
        },
    )


def fit(write=False, run=False):
    records = []
    for i in range(2):
        for duel in (False, True):
            rows = batch(i, duel, run)
            if any(r["unconfirmed"] or r.get("fork") for r in rows):
                raise ValueError("Invalid action")
            records.extend(rows)
    trials = []
    for j, m in enumerate(POOL):
        policy = m.get("retry")
        rows = [r for r in records if r["trial"] == j]
        trials.append(
            dict(
                policy=policy,
                **metrics(rows, policy),
                byVenue={
                    v: metrics([r for r in rows if r["panel"] == v], policy)
                    for v in ("arena", "duel", "wilderness")
                },
            )
        )

    # Terminal wins, then lower retry traffic. Screen out excess timeouts first.
    def score(r, baseline=trials[0]):
        return (
            -max(0, r["timeouts"] - baseline["timeouts"]),
            r["wins"],
            -r["retry"],
            r["recovered"],
        )

    best = max(trials[1:], key=score)
    selected = {}
    for name, venues in [("duel", ["duel"]), ("field", ["arena", "wilderness"])]:
        panel = [
            dict(
                policy=r["policy"],
                **{
                    k: sum(r["byVenue"][v][k] for v in venues)
                    for k in ("timeouts", "wins", "retry", "recovered")
                },
            )
            for r in trials
        ]
        selected[name] = max(panel[1:], key=lambda r: score(r, panel[0]))["policy"]
    manifest = dict(
        version="v16.5",
        parent=b.parity.digest(BASE),
        pooled=best["policy"],
        retry=selected,
        trials=trials,
    )
    path = OUT / "training.json"
    if write:
        path.write_text(json.dumps(manifest, indent=2) + "\n")
    elif b.parity.read(path) != manifest:
        raise ValueError("Training replay mismatch")
    print("selected", selected)
    return dict(BASE, retry=selected)


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or no arguments for replay")
    fit(bool(args), args == ["train"])
