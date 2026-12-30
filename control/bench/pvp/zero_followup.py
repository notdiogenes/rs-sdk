"""Compare the same five recurrent fighters before and after self-play."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import project_zero as z

BASE = z.BASE.parent / "zero-followup"


def demonstration_batch(path, seed, count, init, resume=None):
    """Run exactly one local chunk, with no self-play or evaluation."""
    games, networks = z.fixtures(seed, count)
    spec = {
        "method": "imitation",
        "init": init,
        "population": 1,
        "demonstrations": count,
        "generation": 64,
        "saveDemoState": True,
    }
    if resume is not None:
        spec["resumeDemo"] = resume
    networks["__zeroTraining"] = spec
    result = z.learn.run(
        path,
        "direct",
        seed,
        count,
        2,
        [50, 50],
        games,
        networks=networks,
        mobile=games[0]["mobile"],
        gear=games[0]["gear"],
    )
    net = result["zero"]
    state = net["demoState"]
    expected = count // 2 + (resume["optimizer"]["t"] if resume else 0)
    if (
        net["beforeRL"] != state["model"]
        or state["model"] != net["checkpoint"]
        or state["optimizer"]["t"] != expected
        or net["updates"] != count // 2
        or any(
            row["seed"] != seed + i // 2 or row["training"]["opponent"] != "v12"
            for i, row in enumerate(result["results"])
        )
        or len(result["results"]) != count
    ):
        raise ValueError("Incomplete demonstration batch")
    return state, result["results"]


def originals():
    return [r for r in z.read(z.BASE / "training.json.gz") if r["summary"]["method"] == "imitation"]


def recover_states(folder, before, jobs):
    """Check an interrupted training replay against every original 256-start prefix."""
    folder.mkdir(parents=True)

    def one(item):
        i, old = item
        s = old["summary"]
        state, x = demonstration_batch(folder / f"a{i}", s["first"], 128, s["init"])
        z.save(folder / f"split{i}.json.gz", state)
        state, y = demonstration_batch(
            folder / f"b{i}", s["first"] + 64, 128, s["init"], z.read(folder / f"split{i}.json.gz")
        )
        if state["model"] != before[i] or x + y != old["rows"][:256]:
            raise ValueError(("Split demonstration replay diverged", i))
        z.save(folder / f"state{i}.json.gz", state)
        print("Resume check passed", i, flush=True)

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        list(pool.map(one, enumerate(originals())))


def rollout(path, games, networks, spec):
    networks["__zeroTraining"] = dict(spec, saveRLState=True)
    r = z.learn.run(
        path,
        "direct",
        games[0]["seed"],
        len(games),
        2,
        [50, 50],
        games,
        networks=networks,
        mobile=games[0]["mobile"],
        gear=games[0]["gear"],
    )
    rows = r["results"]
    if any(g["seed"] != row["seed"] for g, row in zip(games, rows, strict=True)):
        raise ValueError("Unmatched self-play seed")
    return r["zero"], rows


def recover_rl(folder, jobs=5):
    """Reconstruct all optimizer moments, reward baselines, hall and RNG progress."""
    folder.mkdir(parents=True)

    def one(item):
        i, r = item
        s = r["summary"]
        spec = {k: s[k] for k in ("method", "init", "demonstrations", "population", "generation")}
        games, nets = z.fixtures(s["first"], s["count"])
        data, rows = rollout(folder / str(i), games, nets, spec)
        if (
            data["updates"] != s["updates"]
            or data["beforeRL"] == data["checkpoint"]
            or data["checkpoint"] != r["checkpoint"]
            or data["history"] != r["history"]
            or rows != r["rows"]
            or data["rollout"]["games"] != 768
        ):
            raise ValueError("Could not reproduce pilot state")
        z.save(folder / f"state{i}.json.gz", data["rollout"])
        print("Recovered", i, flush=True)
        return data["beforeRL"]

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        return list(pool.map(one, enumerate(originals())))


def extend(folder, states, jobs=5, total=3072, batch=768):
    if total <= 768 or total > 1_000_000 or total % 64 or not 64 <= batch <= 2048 or batch % 64:
        raise ValueError("Expected whole 64-fight generations")
    folder.mkdir(parents=True, exist_ok=True)

    def one(i):
        current = z.read(states / f"state{i}.json.gz")
        init = 45000 + i
        if current["init"] != init or current["games"] != 768:
            raise ValueError("Wrong starting checkpoint")
        return advance(folder, i, current, total, batch)

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        return list(pool.map(one, range(5)))


def advance(folder, i, current, total, batch, prayer=None, experiment=None, *, transfer=False):
    """Continue the fixed pilot seed stream from a complete generation."""
    init = 45000 + i
    experiment = experiment or {}
    if transfer:
        if set(experiment) - {"discovery"} or prayer != "measure":
            raise ValueError("Unexpected transfer override")
    elif set(experiment) - {"system", "rivals"} or (experiment and prayer):
        raise ValueError("Unexpected training override")
    start = (3740000000 if transfer else 3900000000) + 1000000 * i
    receipts = []
    for pos in range(current["games"], total, batch):
        n = min(total - pos, batch)
        first = start + (pos - 768) // 2
        path = folder / f"{i}-{pos}-{n}.json.gz"
        previous = z.digest(current)
        if path.exists():
            saved = z.read(path)
            current, receipt = saved["state"], saved["receipt"]
            if (
                receipt["previous"] != previous
                or receipt["state"] != z.digest(current)
                or receipt["first"] != first
                or receipt["count"] != n
                or receipt["init"] != init
            ):
                raise ValueError("Inconsistent cached continuation")
        else:
            with TemporaryDirectory(dir=folder) as tmp:
                games, nets = z.fixtures(first, n)
                spec = {
                    "init": init,
                    "method": "imitation",
                    "population": 1,
                    "demonstrations": 0,
                    "generation": 64,
                    "resumeRL": current,
                }
                if prayer:
                    spec["prayer"] = prayer
                spec.update(experiment)
                data, rows = rollout(Path(tmp) / "engine", games, nets, spec)
            current = data["rollout"]
            if (
                current["games"] != pos + n
                or current["optimizer"]["t"] != (pos + n) // 8
                or current["model"] != data["checkpoint"]
                or len(rows) != n
            ):
                raise ValueError("Incomplete chunk")
            receipt = {
                "init": init,
                "first": first,
                "count": n,
                "ticks": sum(r["ticks"] for r in rows),
                "timeouts": sum(r["training"]["timeout"] for r in rows),
                "previous": previous,
                "state": z.digest(current),
                "checkpoint": z.digest(current["model"]),
                "rows": rows,
                "history": data["history"],
            }
            if prayer:
                receipt["prayer"] = prayer
            if experiment:
                if not transfer:
                    receipt["system"] = experiment["system"]
                receipt["configuration"] = z.digest(experiment)
            temp = path.with_suffix(".tmp.gz")
            z.save(temp, {"state": current, "receipt": receipt})
            temp.replace(path)
        if receipt.get("prayer") != prayer:
            raise ValueError("Wrong prayer experiment")
        if receipt.get("configuration") != (z.digest(experiment) if experiment else None):
            raise ValueError("Wrong learning experiment")
        check_batch(receipt, init, first, n)
        if receipt["checkpoint"] != z.digest(current["model"]):
            raise ValueError("Wrong checkpoint digest")
        receipts.append(receipt)
        print(
            f"Replica {i} · {pos + n} self-play fights · {receipt['ticks']} ticks · {receipt['timeouts']} timeouts",
            flush=True,
        )
    return current, receipts


def publish(results, dest, chunks, batch):
    middle = [z.read(chunks / f"{i}-{3072 - batch}-{batch}.json.gz")["state"]["model"] for i in range(5)]
    z.save(dest / "scaled.json.gz", middle)
    z.save(dest / "long.json.gz", [x[0]["model"] for x in results])
    z.save(dest / "extensions.json.gz", [x[1] for x in results])


def uninterrupted(folder, chunks, batch=768):
    """Compare an uninterrupted pilot + extension with the first saved continuation."""
    old = originals()[0]
    s = old["summary"]
    games, nets = z.fixtures(s["first"], s["count"])
    extra, _ = z.fixtures(3900000000, batch)
    spec = {k: s[k] for k in ("method", "init", "demonstrations", "population", "generation")}
    data, rows = rollout(folder, games + extra, nets, spec)
    chunk = z.read(chunks / f"0-768-{batch}.json.gz")
    if rows != old["rows"] + chunk["receipt"]["rows"] or data["rollout"] != chunk["state"]:
        raise ValueError("Split self-play diverged")
    print("Uninterrupted and resumed trajectories and states match", len(rows), flush=True)


def check_batch(r, init, first, n, *, population_pairs=None, mode=None):
    if mode not in (None, "escape", "deathmatch"):
        raise ValueError("Unexpected training mode")
    rows = r["rows"]
    if (
        r["first"] != first
        or r["init"] != init
        or r["count"] != n
        or len(rows) != n
        or n % 64
        or n <= 0
        or len(r["history"]) != n // 64
        or r["ticks"] != sum(x["ticks"] for x in rows)
        or r["timeouts"] != sum(x["training"]["timeout"] for x in rows)
    ):
        raise ValueError("Missing training records")
    for j, row in enumerate(rows):
        t = row["training"]
        opponent = "archive" if (j // 8) % 4 == 2 else "self"
        if population_pairs is not None:
            rival = population_pairs[j // 2]
            opponent = "population" if rival >= 0 else "self"
            if t.get("rivalIndex") != (rival if rival >= 0 else None):
                raise ValueError("Wrong population opponent")
        dm = (mode or z.CELLS[(j // 2) % 4]).startswith("deathmatch")
        score = 0 if t["timeout"] else int(t["win"]) if dm else (t["win"] + 0.8 * t["alive"]) / 1.8
        if (
            row["seed"] != first + j // 2
            or t["score"] != score
            or t["member"] != 0
            or t["opponent"] != opponent
            or len(t["orders"]) != 5
            or row["ticks"] != sum(t["orders"])
        ):
            raise ValueError("Unexpected self-play trajectory")
    for k, h in enumerate(r["history"]):
        games = [x["training"] for x in rows[k * 64 : k * 64 + 64]]
        member = {
            "games": 64,
            "score": 0.0,
            "wins": sum(x["win"] for x in games),
            "orders": [sum(x["orders"][i] for x in games) for i in range(5)],
        }
        for x in games:
            member["score"] += x["score"]
        if h != {"played": (k + 1) * 64, "champion": 0, "members": [member]}:
            raise ValueError("Inconsistent generation history")


def manifest(dest, total=5376, batch=768):
    before = z.read(dest / "before.json.gz")
    scaled = z.read(dest / "scaled.json.gz")
    long = z.read(dest / "long.json.gz")
    records = z.read(dest / "extensions.json.gz")
    old = originals()
    if (
        [r["summary"]["init"] for r in old] != list(range(45000, 45005))
        or len(before) != 5
        or len(scaled) != 5
        or len(long) != 5
        or len(records) != 5
    ):
        raise ValueError("Expected five matched replicas")
    metadata = []
    for i, chunks in enumerate(records):
        first = 3900000000 + 1000000 * i
        pos = 768
        previous = None
        middle = None
        for r in chunks:
            n = min(total - pos, batch)
            check_batch(r, 45000 + i, first + (pos - 768) // 2, n)
            if previous is not None and previous != r["previous"]:
                raise ValueError("Broken continuation")
            previous = r["state"]
            pos += n
            if pos == 3072:
                middle = r["checkpoint"]
        if (
            not chunks
            or pos != total
            or middle != z.digest(scaled[i])
            or chunks[-1]["checkpoint"] != z.digest(long[i])
        ):
            raise ValueError("Unexpected final checkpoint")
        metadata.append(
            {
                "init": 45000 + i,
                "first": first,
                "ticks": sum(r["ticks"] for r in chunks),
                "timeouts": sum(r["timeouts"] for r in chunks),
                "initialState": chunks[0]["previous"],
                "finalState": previous,
                "before": z.digest(before[i]),
                "after": z.digest(old[i]["checkpoint"]),
                "scaled": middle,
                "long": z.digest(long[i]),
                "extensions": z.digest(chunks),
            }
        )
    return {
        "demonstrations": 256,
        "originalSelfPlay": 768,
        "scaledSelfPlay": 3072,
        "longSelfPlay": total,
        "chunk": batch,
        "extraStarts": 5 * (total - 768),
        "ticks": sum(m["ticks"] for m in metadata),
        "timeouts": sum(m["timeouts"] for m in metadata),
        "replicas": metadata,
    }


def run(folder, jobs, total, batch):
    dest = folder / "zero-followup"
    states = folder / "pilot"
    chunks = folder / "chunks"
    if (
        total <= 3072
        or total > 1_000_000
        or total % 64
        or not 64 <= batch <= 2048
        or batch % 64
        or 2304 % batch
    ):
        raise ValueError("Expected a generation boundary after 3072 and a batch that divides 2304")
    if (dest / "referee").exists():
        raise ValueError("Keep existing Referee trials paired with their own weights")
    # Never accept a partial reconstruction as an initial checkpoint.
    if not (states / "complete.json").exists():
        with TemporaryDirectory(dir=folder) as tmp:
            recovered = Path(tmp) / "pilot"
            models = recover_rl(recovered, jobs)
            recover_states(Path(tmp) / "demos", models, jobs)
            z.save(recovered / "before.json.gz", models)
            z.save(
                recovered / "complete.json",
                [z.digest(z.read(recovered / f"state{i}.json.gz")) for i in range(5)],
            )
            recovered.rename(states)
    if z.read(states / "complete.json") != [z.digest(z.read(states / f"state{i}.json.gz")) for i in range(5)]:
        raise ValueError("Damaged pilot states")
    before = z.read(states / "before.json.gz")
    results = extend(chunks, states, jobs, total, batch)
    with TemporaryDirectory(dir=folder) as tmp:
        uninterrupted(Path(tmp) / "continuous", chunks, min(batch, total - 768))
    z.save(dest / "before.json.gz", before)
    publish(results, dest, chunks, batch)
    data = manifest(dest, total, batch)
    (dest / "training.json").write_text(json.dumps(data, indent=2) + "\n")
    return data


def verify(dest=BASE):
    saved = z.read(dest / "training.json")
    data = manifest(dest, saved["longSelfPlay"], saved["chunk"])
    if data != saved:
        raise ValueError("Follow-up evidence changed")
    return data


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--run",
        type=Path,
        help="Scratch directory for fresh or resumed training. Defaults to archive verification.",
    )
    p.add_argument("--jobs", type=int, choices=range(1, 6), default=5)
    p.add_argument(
        "--total", type=int, default=5376, help="Self-play fights per replica including the first 768"
    )
    p.add_argument("--batch", type=int, default=768)
    args = p.parse_args()
    if args.run:
        folder = args.run.resolve()
        folder.mkdir(parents=True, exist_ok=True)
        report = run(folder, args.jobs, args.total, args.batch)
    else:
        report = verify()
    print({k: v for k, v in report.items() if k != "replicas"})
