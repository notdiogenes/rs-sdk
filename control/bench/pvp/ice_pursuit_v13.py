"""One shared Arena policy with a public KO-only objective input."""

import json
from pathlib import Path

MODEL = Path(__file__).with_name("ice-pursuit-v13-model.json")
SCHEMA = "pvp.ko-only.v1"


def policy(deathmatch, path=MODEL):
    """Resolve the constant round input once. No opponent or history lookup."""
    if type(deathmatch) is not bool:
        raise ValueError("Expected a boolean KO-only objective")
    model = json.loads(path.read_text())
    if model.get("schema") != SCHEMA:
        raise ValueError("Unsupported PvP model")
    x = int(deathmatch)

    def project(weights):
        bias, gain = weights
        return bias + gain * x

    def evaluate(node):
        if isinstance(node, list):
            return [evaluate(child) for child in node]
        if not isinstance(node, dict):
            return node
        if "$int" in node:
            return project(node["$int"])
        if "$bool" in node:
            return bool(project(node["$bool"]))
        if "$choice" in node:
            (choice,) = [key for key, weights in node["$choice"].items() if project(weights)]
            return choice
        result = {}
        for key, child in node.items():
            if key.startswith("$"):
                raise ValueError("Invalid PvP operation")
            if isinstance(child, dict) and "$enabled" in child:
                if not project(child["$enabled"]):
                    continue
                child = child["value"]
            result[key] = evaluate(child)
        return result

    return evaluate(model["policy"])
