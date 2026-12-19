"""Observe the unmodified task entry on a disposable local world."""

from collections import Counter
from io import BytesIO
import json
from pathlib import Path
from zlib import crc32

from suite import require

HERE = Path(__file__).resolve().parent
TASK = "control/tasks/falador-steel-cannonballs.ts"
BANK, FURNACE = [3012, 3355, 0], [2974, 3368, 0]
IRON, COAL, BAR, MOULD, BALLS, PICK, COINS = 440, 453, 2353, 4, 2, 1265, 995


def stock(mapping):
    return Counter({int(item): count for item, count in mapping.items()})


def counts(items):
    result = Counter()
    for item in items:
        result[item["id"]] += item["count"]
    return result


def tile(state):
    return [state["player"][k] for k in ("worldX", "worldZ", "level")]


def at(point, center, distance):
    return point[2] == center[2] and max(abs(point[i] - center[i]) for i in (0, 1)) <= distance


def saved(path):
    """Read the inventory prefix in save-generator.ts (v6) and PlayerLoading.ts (v10)."""
    data = path.read_bytes()
    require(crc32(data[:-4]) == int.from_bytes(data[-4:], "big"), "Save CRC mismatch")
    stream = BytesIO(data[:-4])

    def read(n):
        chunk = stream.read(n)
        require(len(chunk) == n, "Truncated save")
        return int.from_bytes(chunk, "big")

    require(read(2) == 0x2004, "Invalid save magic")
    version = read(2)
    require(version in (6, 10), f"Unexpected save version {version}")
    # Position, appearance, energy, playtime and skill records.
    read(5 + 13 + 2 + 4 + 21 * 5)
    varps = read(2)
    if version == 6:
        read(4 * varps)
    else:
        for _ in range(varps):
            read(2)
            while read(1) & 128:
                pass
    containers = {}
    for _ in range(read(1)):
        kind, size = read(2), read(2)
        require(kind not in containers, "Duplicate inventory in save")
        items = containers[kind] = Counter()
        for _ in range(size):
            item = read(2) - 1
            if item >= 0:
                count = read(1)
                items[item] += read(4) if count == 255 else count
    return tuple(containers.get(kind, Counter()) for kind in (93, 94, 95))


def seed_config(case):
    fixture = case["fixture"]
    location = {"bank": BANK, "furnace": FURNACE}[fixture["start"]]
    slots = []
    for item, count in stock(fixture.get("inventory", {})).items():
        require(count > 0, "Invalid inventory quantity")
        if item in (BALLS, COINS):
            slots.append({"id": item, "count": count})
        else:
            slots.extend({"id": item, "count": 1} for _ in range(count))
    require(len(slots) <= 28, "Starting inventory exceeds capacity")
    return {
        "position": dict(zip(("x", "z", "level"), location)),
        "skills": {"Smithing": 35 if fixture["product"] == "cannonballs" else 30, **fixture.get("skills", {})},
        "inventory": slots,
        "bank": [{"id": item, "count": count} for item, count in stock(fixture.get("bank", {})).items()],
        "equipment": fixture.get("equipment", []),
        "varps": fixture.get("varps", {}),
    }



def start(game, case, log="task.log", preload=(), env=None):
    fixture = case["fixture"]
    steps = case["steps"]
    options = {
        "RS_BENCH_STOP": steps[-1],
        "RS_BENCH_STOP_COUNT": str(steps.count(steps[-1])),
        "RS_ACTIVITY_BANK_TARGET": str(fixture.get("target", "")),
        "RS_FALADOR_PRODUCT": fixture["product"],
        **(env or {}),
    }
    return game.start_script(TASK, log=log, env=options, preload=preload)


def events(game, log="task.log"):
    prefix = "[rs-activity-audit] "
    return [json.loads(line.partition(prefix)[2]) for line in (game.directory / log).read_text().splitlines()
            if line.startswith(prefix)]


def inspect_bank(game, log, expected):
    helper = game.start_script(HERE / "inspect-bank.ts", (game.candidate,), log=log)
    require(helper.wait() == 0, f"Bank inspection failed, see {log}")
    state = game.wait_for_state(lambda s: s["bank"]["isOpen"])
    require(counts(state["bank"]["items"]) == expected, f"Unexpected bank stock in {log}")
    return state


def check_reload(game, case, live, reloaded):
    require(reloaded["inGame"] and not reloaded["player"]["isDead"], "No living player after reload")
    bag, worn, bank = saved(game.directory / "checkpoint.sav")
    for field, expected in (("inventory", bag), ("equipment", worn)):
        require(counts(live[field]) == expected == counts(reloaded[field]), f"{field} differs after reload")
    require(tile(live) == tile(reloaded), "Saved tile differs from the observed handoff")
    return {"bag": bag, "worn": worn, "bank": bank, "tile": tile(reloaded)}
