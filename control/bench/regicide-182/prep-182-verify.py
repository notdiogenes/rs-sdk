from collections import Counter
from pathlib import Path
import json
import sys

from bench_common import output

root = output / "preparation"
prefix = "[rs-activity-audit] "


def quantity(items):
    result = Counter()
    for item in items:
        result[item["id"]] += item["count"]
    return +result


def observed_config(config):
    inventory = quantity(config["inventory"])
    if config["coins"]:
        inventory[995] += config["coins"]
    return inventory


def check(path):
    r = json.loads(path.read_text())
    if r["verdict"] != "verified":
        return r
    proof = r["checkpoint"]
    events = [json.loads(line.removeprefix(prefix)) for line in
              (path.parent / "run.log").read_text().splitlines() if line.startswith(prefix)]
    if r["stage"] == "funding":
        assert proof["coins"] >= 9 and proof["journalStage"] == 2
        assert any(e["name"] == "quest-coins-earned" and e["carried"] >= 9 for e in events)
        assert quantity(r["terminal"]["state"]["inventory"])[995] >= 9
    elif r["stage"] == "supplies":
        assert proof["journalStage"] == 2 and proof["meals"] >= 8 and proof["doses"] >= 3
        inv = quantity(proof["inventory"])
        for item, target in [(1759, 4), (841, 1), (882, 15), (954, 1), (590, 1), (952, 1), (1315, 1)]:
            assert inv[item] >= target, item
        if r["variant"] == "reject-first-shop-buy":
            attempts = [e for e in events if e["name"] == "regicide-shop-supply" and e["id"] == 1759]
            assert r["fault"] and attempts[0]["bought"] == 0 and any(e["bought"] for e in attempts[1:])
    elif r["stage"] == "packing":
        assert proof["freeSlots"] >= 4
        packed = quantity(proof["inventory"])
        banked = quantity(proof["banked"])
        fixed = observed_config(r["fixture"])
        assert banked + packed == fixed
        for item in (3206, 1759, 179, 841, 882, 954, 590, 952, 1315, 2309):
            assert packed[item] == fixed[item], item
        if r.get("menuAtHandoff"):
            assert r["priorExit"] is not None and r["menuAtHandoff"]["dialog"]["isOpen"]
            assert r["afterHandoff"] and not r["afterHandoff"]["dialog"]["isOpen"]
            assert not any(e["name"] == "clickDialog" for e in events)
    elif r["stage"] == "cave-entry":
        assert r["landing"]["position"] == {"x": 2494, "z": 9716, "plane": 0}
        keys = ("journalStage", "position", "inventory", "equipment", "meals", "doses", "freeSlots")
        assert all(proof[key] == r["saved"][key] for key in keys)
        assert proof["journalStage"] == 2 and proof["freeSlots"] >= 4
        if r["variant"] == "state-pause":
            assert r["fault"]["litePauseSeconds"] >= 3
    return r


rows = []
for batch in sys.argv[1:]:
    directory = root / f"issue-182-{batch}"
    for path in sorted(directory.glob("*/result.json")):
        try:
            r = check(path)
        except (KeyError, AssertionError) as exc:
            raise AssertionError(f"Independent evidence check failed for {path}: {exc}") from exc
        rows.append(r)

fixture_keys = Counter(
    (r["saveSha256"], r["fault"].get("fault") or r["variant"] if r.get("fault") else None)
    for r in rows if r["verdict"] == "verified"
)
if any(count > 1 for count in fixture_keys.values()):
    raise AssertionError("Verified fixtures repeat the same save and fault")

print(json.dumps({"runs": rows, "counts": {stage: dict(Counter(r["verdict"] for r in rows if r["stage"] == stage))
                                         for stage in ("funding", "supplies", "packing", "cave-entry")}}))
