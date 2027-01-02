"""Persistent, bounded research plans. The portal and coordinator share one ledger."""

from contextlib import contextmanager
import fcntl
import json
import os
import tempfile

OVERNIGHT = dict(steps=32, jumps=32, rivals=16, longer=128)
EVOLUTION = dict(protection=32, diversity=32, confirmation=64)
FOLLOW = {**OVERNIGHT, **EVOLUTION}
PRESETS = {
    "evolution": "After extension · protected resets, population diversity, confirmation",
    "protection": "Protected exploration · control, immediate reset, eight-generation protection",
    "diversity": "Population · single lineage, three independent, three diverse",
    "confirmation": "Confirmation · control and two experimental methods on fresh seeds",
    "explore": "Batch after overnight · mutation steps, radical jumps, opponents, extension",
    "steps": "Mutation · current, smaller twice as often, adaptive",
    "jumps": "Mutation · current, fourfold jumps, action row resets",
    "rivals": "Opponent · incumbent, archived winners, evolving self-play",
    "longer": "Extension · continue all overnight branches until cutoff",
    "overnight": "Overnight monolith · readiness, mixed combat and mixed with learned freeze preference",
    "monolith": "Monolith · unrestricted supplies, learned supplies and learned HP openings vs incumbent",
    "engagement": "Wilderness openings · learned, attack-first and freeze-first across four rewards",
    "rewards": "Monolith · control, scaled defeat, HP margin and supplies",
    "continuation": "Monolith · continue VPS 020 seed 2 · separate combat and survival",
    "learning": "Monolith · scratch, distilled and every tick · two independent seeds",
    "architecture": "Architecture · six decisions, every tick, learned persistence and monolith",
    "balanced": "Compare specialist and intent changes at levels 22 and 30",
    "benchmark": "Wilderness replay benchmark · 3 matched trials and 1 capacity trial",
    "combat-chains": "Combat · compare four equipment selection rules",
    "intent-chains": "Intent · compare four equipment selection rules",
    "joint-chains": "Joint · compare four equipment selection rules",
    "intent-opponents-chains": "Intent · pooled selection with one vs four exploratory rivals",
    "combat-opponents-chains": "Combat · pooled selection with one vs four exploratory rivals",
    "joint-opponents-chains": "Joint · pooled selection with one vs four exploratory rivals",
    "intent": "Isolate intent changes at levels 22 and 30",
    "combat": "Isolate combat changes at levels 22 and 30",
    "repeat": "Repeat the level 30 study on fresh starts",
    "combat-transfer": "Combat transfer: paired practice vs diverse equipment",
    "intent-transfer": "Intent transfer: paired practice vs diverse equipment",
}


def read(root):
    path = root / "queue.json"
    return json.loads(path.read_bytes()) if path.exists() else []


@contextmanager
def edit(root):
    root.mkdir(parents=True, exist_ok=True)
    with (root / "queue.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        items = read(root)
        yield items
        with tempfile.NamedTemporaryFile(dir=root, delete=False, mode="w") as out:
            json.dump(items, out)
            out.flush()
            os.fsync(out.fileno())
        os.replace(out.name, root / "queue.json")


def add(root, key, generations):
    if (
        type(key) is not str
        or key not in PRESETS
        or type(generations) is not int
        or generations not in (2, 4, 8)
    ):
        raise ValueError("Invalid study configuration")
    if key in ("benchmark", "architecture"):
        generations = 4
    if key in ("learning", "continuation", "rewards", "engagement", "monolith"):
        generations = 12
    if key == "overnight":
        generations = 64
    with edit(root) as items:
        if sum(i["status"] != "done" for i in items) >= 12:
            raise ValueError("Queue already has 12 unfinished studies")
        existing = [int(p.name[-3:]) for p in root.glob("study-[0-9][0-9][0-9]")]
        number = max([1, *existing, *(i["number"] for i in items)]) + 1
        if number > 990:
            raise ValueError("Reserved study seeds exhausted")
        if key in FOLLOW:
            raise ValueError("Use the overnight batch")
        if key == "evolution":
            extension = next((i for i in reversed(items) if i["preset"] == "longer"), None)
            if not extension or extension["status"] not in ("running", "done"):
                raise ValueError("Need an active or finished extension")
            parent = extension["parentStudy"]
            if (number != extension["number"]+1 or number+2 > 990
                    or sum(i["status"] != "done" for i in items)+3 > 12
                    or any(i["status"] != "done" for i in items[:items.index(extension)])):
                raise ValueError("Extension batch unavailable or already queued")
            index = items.index(extension)+1
            items[index:index] = [dict(number=number+i, preset=k, generations=n,
                                       status="waiting", parentStudy=parent)
                                  for i,(k,n) in enumerate(EVOLUTION.items())]
            return number
        if key == "explore":
            pending = [x for x in items if x["status"] != "done"]
            if not pending or pending[0]["preset"] != "overnight" or pending[0]["status"] != "paused":
                raise ValueError("Pause the active overnight study before attaching its batch")
            parent = pending[0]
            if (any(x.get("parentStudy")==parent["number"] for x in items)
                    or len(pending)+len(OVERNIGHT)>12 or number+len(OVERNIGHT)-1>990):
                raise ValueError("Batch already reserved or insufficient space")
            index = items.index(parent)+1
            items[index:index] = [dict(number=number+i, preset=k, generations=n, status="waiting",
                                       parentStudy=parent["number"])
                                  for i,(k,n) in enumerate(OVERNIGHT.items())]
            return number
        task = dict(number=number, preset=key, generations=generations, status="waiting")
        if key in ("overnight", "architecture", "learning", "continuation", "rewards", "engagement", "monolith"):
            # Prioritize the comparison without deleting or preempting any study.
            index = next((i for i, job in enumerate(items) if job["status"] in ("paused", "waiting")), len(items))
            items.insert(index, task)
        else:
            items.append(task)
    return number


def remove(root, number):
    with edit(root) as items:
        for item in items:
            if item["number"] == number and item["status"] == "waiting":
                if item["preset"] in EVOLUTION:
                    batch = [i for i in items if i["preset"] in EVOLUTION
                             and i["parentStudy"] == item["parentStudy"]]
                    if any(i["status"] != "waiting" for i in batch):
                        raise ValueError("Pause an active evolution batch instead")
                    items[:] = [i for i in items if i not in batch]
                    return
                items.remove(item)
                return
        raise ValueError("Only waiting studies can be removed")


def drain(root, execute, stop):
    # Caller holds trainer.lock for the entire run. Never hold queue.lock during a simulation.
    while not stop():
        with edit(root) as items:
            task = next((item for item in items if item["status"] != "done"), None)
            if task is None:
                return
            task["status"] = "running"
            key = task["preset"]
            if key in (*FOLLOW, "overnight", "architecture", "learning", "continuation", "rewards", "engagement", "monolith") or key.endswith("-opponents-chains"):
                raise ValueError("Opponent studies require the elastic dispatcher")
            plan = dict(
                number=task["number"],
                generations=task["generations"],
                openings=64,
                preset=key,
                question=PRESETS[key],
            )
        outcome = None
        status = "failed"
        try:
            record = execute(plan)
            if record["phase"] == "paused":
                status = "paused"
                return
            if record["phase"] != "review":
                raise RuntimeError("Study stopped before review")
            outcome = record["outcome"]
            status = "done"
        finally:
            with edit(root) as items:
                item = next(i for i in items if i["number"] == plan["number"])
                item.update(status=status, outcome=outcome)
