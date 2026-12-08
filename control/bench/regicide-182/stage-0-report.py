from collections import Counter
from pathlib import Path
import json
import sys

from bench_common import output

root = output
audit = "[rs-activity-audit] "
batches = sys.argv[1:] or ["b"]
runs = [(p, json.loads(p.read_text())) for batch in batches
        for p in sorted((root/f"stage-0-182-{batch}").glob("*/result.json"))]
counts = Counter(row["verdict"] for _, row in runs)
positive = [(p, row) for p, row in runs if row["verdict"]=="verified"]
negatives = [(p,row) for p,row in runs if row["verdict"]=="expected-block"]
complete = (counts=={"verified":10,"expected-block":3})
if not complete:
    print(json.dumps({"complete":False, "counts":counts,
                      "issues":[(r["case"],r["reason"]) for _,r in runs if r.get("reason")]}))
    sys.exit(0)

checksums = positive[0][1]["sourceChecksums"]
assert len({r["account"] for _,r in runs})==13
assert len({r["saveSha256"] for _,r in positive})==10
assert all(r["sourceChecksums"]==checksums for _,r in runs)


def evidence(path):
    events = []
    for log in sorted(path.parent.glob("*controller.log")):
        for line in log.read_text().splitlines():
            if line.startswith(audit) or line.startswith("{"):
                events.append(json.loads(line.removeprefix(audit)))
    return events


def effect(row, key):
    return Counter({item_id:sum(item["count"] for item in row[key]["inventory"] if item["id"]==item_id)
                    for item_id in {item["id"] for item in row[key]["inventory"]}})


details = []
for path, row in runs:
    events = evidence(path)
    assert not any(e.get("name")=="regicide-commission"
                   or e.get("name")=="regicide-journal-handoff" and e.get("expected")!=1 for e in events)
    if row["verdict"]=="expected-block":
        assert not any(e.get("name")=="bankDeposit" for e in events)
        proof = row["blockObserved"]
        scheduled = (row.get("courierTimer") or {}).get("scheduled","—")
    else:
        assert row["controllerExit"]==143
        assert row["saved"]["journalStage"]==row["observed"]["journalStage"]==1
        assert effect(row,"saved")[3206]==effect(row,"observed")[3206]==1
        assert "A courier has given me a message" in row["saved"]["journalText"]
        assert row["saved"]["equipment"]==row["observed"]["equipment"]
        assert row["saved"]["questPoints"]==row["startState"]["questPoints"]
        assert row["boundary"]["source"]=="courier-handoff" or row["case"]=="stop-after-delivery"
        scheduled = row["courierTimer"]["scheduled"]
        assert 130<=scheduled<=1200
        if row["case"]=="minimum-eligible":
            assert 400<=scheduled<=1200 and row["courierTimer"]["original"]==scheduled
        proof = f"Stage 1 and one summons verified after reload at handoff tick {row['boundary']['tick']}"
        extra = ""
        if row.get("priorMenu"):
            assert not any(e.get("name")=="clickDialogOption" and "Make" in (e.get("option") or "") for e in events)
            extra = f"Closed the previous menu and banked one bucket. "
        elif row.get("recovery"):
            assert len(row["pauses"])==2 and all(x["tick"]>x["firstTick"]>x["stalledTick"] for x in row["recovery"])
            extra = "Recovered advancing state after both deliberate client pauses. "
        elif row.get("journalRejection"):
            assert row["journalRejection"]["messages"]==1
            extra = "Rejected the first post-delivery journal read and verified the retry. "
        elif row.get("restart"):
            extra = "Stopped and restarted " + ("after the delivery. " if row["case"]=="stop-after-delivery" else "while waiting. ")
        elif row.get("banked"):
            extra = "Banked one bucket and kept the protected kit. "
        elif row["case"]=="delayed-courier":
            assert scheduled==1200
            extra = "Delivered on the deliberately delayed timer. "
        proof = extra+proof
    pos = row["startConfig"]["position"]
    start = f"({pos['x']}, {pos['z']}, {pos['level']})"
    slots = 28-len(row["startConfig"]["inventory"])
    details.append(f"| `{row['account']}` | {row['case']} | `{start}` | {slots} | {scheduled} | "
                   f"{row['fixtureSeed']} | `{row['saveSha256']}` | {proof} |")

rows = [
    "| Account | Scenario | Start | Free slots | Courier timer (ticks) | Fixture seed | Initial save SHA-256 | Verified outcome |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    *details,
]
print(json.dumps({"complete":True,"counts":counts,"rows":"\n".join(rows),"checksums":checksums}))
