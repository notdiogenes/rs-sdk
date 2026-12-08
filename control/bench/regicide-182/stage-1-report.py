from collections import Counter
import json
import os
import sys

from bench_common import output

batch = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("REGICIDE_STAGE1_BATCH", "a")
root = output / f"stage-1-182-{batch}"
fixtures = [(path.parent, json.loads(path.read_text())) for path in sorted(root.glob("*/result.json"))]
counts = Counter(row["verdict"] for _, row in fixtures)
if counts != {"verified": 10, "expected-block": 2}:
    print(json.dumps({"complete": False, "counts": counts,
                      "issues": [(row["case"], row.get("reason")) for _, row in fixtures if row.get("reason")]}))
    sys.exit(1)

assert len({row["account"] for _, row in fixtures}) == 12
assert len({row["saveSha256"] for _, row in fixtures if row["verdict"] == "verified"}) == 10
checksums = fixtures[0][1]["sourceChecksums"]
assert all(row["sourceChecksums"] == checksums for _, row in fixtures)


def inventory(items):
    quantity = Counter()
    for item in items:
        quantity[item["id"]] += item["count"]
    return quantity


def audit_events(folder):
    prefix = "[rs-activity-audit] "
    return [json.loads(line.removeprefix(prefix)) for log in sorted(folder.glob("*controller.log"))
            for line in log.read_text().splitlines() if line.startswith(prefix)]


def details(row, events):
    assert not any(e.get("name") == "regicide-voyage" or
                   e.get("name") == "regicide-journal-handoff" and e["expected"] != 2 for e in events)
    if row["verdict"] == "expected-block":
        assert not any(e.get("name") == "regicide-talk-to-npc" for e in events)
        return row["blockObserved"]
    living = row["observed"]
    persisted = row["saved"]
    assert living["journalStage"] == persisted["journalStage"] == 2
    assert "King Lathas has asked me to re-enter the underground pass" in persisted["journalText"]
    assert inventory(living["inventory"]) == inventory(persisted["inventory"]) == inventory(row["startConfig"]["inventory"])
    assert living["position"] == persisted["position"] and persisted["position"][2] == 1
    assert not living["dialogOpen"] and not persisted["dialogOpen"]
    assert living["questPoints"] == persisted["questPoints"] == row["startState"]["questPoints"]
    assert row["controllerExit"] == 143 and row["banked"] == {}
    talks = [e for e in events if e.get("name") == "regicide-talk-to-npc" and e.get("npcId") == 364 and e.get("observed")]
    if row["case"] == "inherited-king-dialogue":
        assert not talks and row["priorMenu"]["phase"] == "king-dialogue-open"
    else:
        assert len(talks) == 1
    proof = "Observed the commission and verified journal stage 2 after a fresh login"
    if row["startConfig"]["position"]["level"] == 0:
        assert any(e.get("name") == "floor-change" and e.get("outcome") == "complete" for e in events)
        return "Verified the castle stair landing. " + proof
    if row.get("restart"):
        assert row["restart"]["commissioned"]
        return "Stopped after the live commission, then resumed from the committed state. " + proof
    if row.get("journalRejection"):
        assert row["journalRejection"]["commissioned"]
        return "Observed a rejected journal click and a successful retry. " + proof
    if row.get("interactionRejection"):
        return "Observed the injected rejection and recovery. " + proof
    if row.get("recovery"):
        assert len(row["pauses"]) == 1 and all(e["tick"] > e["firstTick"] > e["stalledTick"] for e in row["recovery"])
        return "Recovered the live dialogue after the client pause. " + proof
    if row.get("priorMenu"):
        return ("Resumed the existing King Lathas dialogue. " if row["case"] == "inherited-king-dialogue" else
                "Cleared the inherited menu and preserved the full backpack. ") + proof
    return proof


lines = ["| Account | Fixture | Seed | Initial save SHA-256 | Verified outcome |",
         "| --- | --- | --- | --- | --- |"]
for folder, row in fixtures:
    proof = details(row, audit_events(folder))
    lines.append(f"| `{row['account']}` | {row['case']} | {row['fixtureSeed']} | `{row['saveSha256']}` | {proof} |")
print(json.dumps({"complete": True, "counts": counts, "checksums": checksums, "rows": "\n".join(lines)}))
