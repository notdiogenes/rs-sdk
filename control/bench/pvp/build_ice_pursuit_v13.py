"""Compile the two previously qualified fighters into one objective-conditioned policy."""

import json

import arena
import ice_pursuit_v13 as ice_pursuit


def reference(dm):
    _, parent = arena.fleet_match("pursuit", 50, True, dm)
    filename, key = ("timed-close/policies.json", "deathmatch") if dm else ("zero-replay/blue.json", "escape")
    adaptive = json.loads((arena.HERE / filename).read_text())[key]
    return arena.round_policy(dict(parent["policy"], adaptive=adaptive), dm)


def merge(a, b):
    if type(a) is not type(b):
        raise ValueError("Mismatched policy field types")
    if a == b:
        return a
    if isinstance(a, dict):
        result = {}
        for key in sorted(a.keys() | b.keys()):
            if key in a and key in b:
                result[key] = merge(a[key], b[key])
            elif key in a:
                result[key] = {"$enabled": [1, -1], "value": a[key]}
            else:
                result[key] = {"$enabled": [0, 1], "value": b[key]}
        return result
    if isinstance(a, list):
        return [merge(x, y) for x, y in zip(a, b, strict=True)]
    if isinstance(a, int):
        return {"$bool" if type(a) is bool else "$int": [int(a), b - a]}
    if isinstance(a, str):
        return {"$choice": {a: [1, -1], b: [0, 1]}}
    raise ValueError("Unexpected difference in network weights")


def build():
    a, b = reference(False), reference(True)
    if a["network"] != b["network"]:
        raise ValueError("Expected one shared network")
    return {"schema": ice_pursuit.SCHEMA, "policy": merge(a, b)}


if __name__ == "__main__":
    ice_pursuit.MODEL.write_text(json.dumps(build(), sort_keys=True, separators=(",", ":")) + "\n")
