"""Identify the source that supplied each I02 item before its first use."""
from suite import require
from support import BAR, PICK, counts, stock


def check_source(case, initial, trace, result):
    target = case["supplyTarget"]
    item, source, needed = target["id"], target["source"], target["count"]
    carried = counts(initial["inventory"])[item] + counts(initial["equipment"])[item]
    banked = stock(case["fixture"].get("bank", {}))[item]
    if source == "carried":
        require(carried >= needed and not banked, "Expected carried supply only")
    elif source == "bank":
        require(not carried and banked >= needed, "Expected bank supply only")
    else:
        require(not carried and not banked, "Earlier source was available")
    if source == "smelt":
        markers = [event for event in trace if event["name"] == "falador-steel"]
        require(len(markers) == 1 and item == BAR, "Missing steel production marker")
        evidence = {"tick": markers[0]["tick"], "count": stock(markers[0]["after"])[BAR]}
    else:
        markers = [event for event in trace if event["name"] == "falador-source"
                   and event["source"] == source and event.get("itemId", event.get("id")) == item]
        require(markers, f"No trace for {item} from {source}")
        evidence = markers[-1]
    require(evidence["count"] >= needed, f"Insufficient {item} at source")
    if item == PICK:
        ore = [event for event in trace if event["name"] == "falador-source" and event["source"] == "mine"]
        require(ore and evidence["tick"] <= ore[0]["tick"], "Pickaxe acquisition did not precede mining")
    result["checks"]["source-" + source] = evidence
    result["checks"]["required-items"] = {"id": item, "count": evidence["count"]}
    result["faults"] = {"I02": {"id": item, "carried": carried, "banked": banked, "source": source}}
