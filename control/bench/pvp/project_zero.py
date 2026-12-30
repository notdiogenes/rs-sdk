"""Project Zero. One offline engine per independent learner. No hosted accounts."""

import argparse
import gzip
import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import learn
import timed_close as timed

BASE = Path(__file__).resolve().parent / "zero"
TIMED = json.loads((timed.BASE / "policies.json").read_text())
CELLS = tuple(timed.ix.CELLS)
METHODS = ("pure", "imitation", "evolution")


def fixtures(first, count, train=True):
    if count % 8:
        raise ValueError("Both seats and all four settings are required")
    games, nets = [], {}
    for i, cell in enumerate(CELLS):
        rows, models = timed.old.schedule("arena", cell, first + i, 1, candidate=TIMED)
        for row in rows:
            if row["candidate"] != "timed" or row["rival"] != "frozen":
                continue
            row["encounter"]["rivalPolicy"] = TIMED[cell[:-2]]
            row["agents"] = ["timed", "timed"]
            row["zero"] = dict(actor="zero", train=train)
            row["measureCombat"] = not train
            row["recordTimeout"] = True
            games.append(row)
        nets.update({cell + "-timed": models["timed"]})
        for g in games[-2:]:
            g["agents"] = [cell + "-timed"] * 2
    if len(games) != 8:
        raise ValueError("Missing fixture")
    return [dict(games[i % 8], seed=first + i // 2) for i in range(count)], nets


def train(out, method, first, count, init):
    games, nets = fixtures(first, count)
    pop = 8 if method == "evolution" else 1
    demos = count // 4 if method == "imitation" else 0
    gen = min(64 if pop == 1 else 32, (count - demos) // pop)
    spec = dict(method=method, init=init, population=pop, demonstrations=demos, generation=gen)
    if (count - demos) % (pop * gen):
        raise ValueError("Schedule must end at generation boundary")
    nets["__zeroTraining"] = spec
    start = time.monotonic()
    result = learn.run(
        out,
        "direct",
        first,
        count,
        2,
        [50, 50],
        games,
        networks=nets,
        mobile=games[0]["mobile"],
        gear=games[0]["gear"],
    )
    seconds = time.monotonic() - start
    data = result["zero"]
    if data["history"][-1]["played"] != count or not data["updates"]:
        raise ValueError("Missing updates")
    rows = result["results"]
    if any(
        g["seed"] != r["seed"]
        or r["ticks"] != sum(r["training"]["orders"])
        and r["training"]["opponent"] != "v12"
        for g, r in zip(games, rows, strict=True)
    ):
        raise ValueError("Missing orders")
    summary = dict(
        spec,
        first=first,
        count=count,
        ticks=result["ticks"],
        seconds=seconds,
        engineMs=result["ms"],
        updates=data["updates"],
        timeouts=sum(r["training"]["timeout"] for r in rows),
    )
    print(summary, flush=True)
    return summary, data, rows


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    encoded = (json.dumps(data, sort_keys=True, separators=(",", ":"), allow_nan=False) + "\n").encode()
    path.write_bytes(gzip.compress(encoded, mtime=0) if path.suffix == ".gz" else encoded)


def benchmark(out, jobs=6):
    # Repeat worker 0's exact training in the parallel test.
    out.mkdir(parents=True)

    def task(i):
        return train(out / str(i), "pure", 3000020000 + max(0, i) * 1000, 128, 3101 + max(0, i))

    single = task(-1)
    start = time.monotonic()
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        parallel = list(pool.map(task, range(jobs)))
    seconds = time.monotonic() - start
    if single[1:] != parallel[0][1:]:
        raise ValueError("Parallel training changed checkpoint, history or starts")
    results = dict(
        single=single[0],
        parallel=[r[0] for r in parallel],
        jobs=jobs,
        seconds=seconds,
        matched=True,
        fightsPerSecond=jobs * 128 / seconds,
        ticksPerSecond=sum(r[0]["ticks"] for r in parallel) / seconds,
    )
    save(out / "throughput.json", results)
    print(results["fightsPerSecond"], results["ticksPerSecond"], flush=True)


def fit(out, replica, method, count):
    first = 3100000000 + replica * 10000000 + METHODS.index(method) * 2000000
    name = f"{method}-{replica}"
    record = out / (name + ".json.gz")
    if record.exists():
        old = json.loads(gzip.decompress(record.read_bytes()))
        if old["summary"]["count"] != count or old["summary"]["first"] != first:
            raise ValueError("Stale training record")
        return old
    summary, data, rows = train(out / name, method, first, count, 45000 + replica)
    result = dict(summary=summary, checkpoint=data["checkpoint"], history=data["history"], rows=rows)
    save(record, result)
    return result


def parallel(out, jobs, count=1024, repeats=5):
    """Interleave the three methods at launch. Never train on validation seeds."""
    if count % 256 or not 256 <= count <= 1000000 or not 1 <= repeats <= 32 or jobs < 3:
        raise ValueError("Expected a multiple of 256 and at least three workers")
    out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        futures = [pool.submit(fit, out, r, m, count) for r in range(repeats) for m in METHODS]
        return [f.result() for f in futures]


def validate(out, records, jobs):
    games, networks = fixtures(3600000000, 128, False)
    matches = []
    for k, rec in enumerate(records):
        key = f"z{k}"
        networks[key] = rec["checkpoint"]
        matches.extend(dict(g, zero=dict(actor=key)) for g in games)
    # Bound the per-engine trace and JSON size.
    rows = []
    for start in range(0, len(matches), jobs * 256):
        part = matches[start : start + jobs * 256]
        dest = out / str(start)
        learn.simulate(dest, part, min(jobs, len(part)), networks=networks)
        for g, r in zip(part, learn.load(dest, part, mobile=True), strict=True):
            key = g["zero"]["actor"]
            i = g["side"]
            if (
                r["sample"]["zeroActor"] != key
                or r["sample"]["zeroSteps"] != r["ticks"]
                or g["gear"] != r["gear"]
            ):
                raise ValueError("Validation actor or kit mismatch")
            rows.append(
                dict(
                    index=int(key[1:]),
                    cell=CELLS[(g["seed"] - 3600000000) % 4],
                    seed=g["seed"],
                    side=i,
                    ticks=r["ticks"],
                    outcome=r["outcome"],
                    dead=r["dead"][i],
                    win=not r["dead"][i] and r["dead"][1 - i],
                )
            )
    return rows


def rank(records, rows):
    scores = []
    for k, record in enumerate(records):
        summary = record["summary"]
        block = rows[128 * k : 128 * (k + 1)]
        if len(block) != 128 or any(
            (r["index"], r["cell"], r["seed"], r["side"])
            != (k, CELLS[j // 2 % 4], 3600000000 + j // 2, j % 2)
            for j, r in enumerate(block)
        ):
            raise ValueError("Incomplete or mispaired validation")
        dm = [r for r in block if r["cell"].startswith("deathmatch")]
        esc = [r for r in block if r["cell"].startswith("escape")]
        d = sum(r["win"] for r in dm)
        e = sum(r["win"] for r in esc)
        s = sum(not r["dead"] for r in esc)
        scores.append(
            dict(
                index=k,
                method=summary["method"],
                init=summary["init"],
                dmWins=d,
                escapeWins=e,
                escapeSurvived=s,
                timeouts=sum(r["outcome"] == "timeout" for r in block),
                units=9 * d + 5 * e + 4 * s,
            )
        )
    winners = {
        m: min(
            (r for r in scores if r["method"] == m), key=lambda r: (r["timeouts"], -r["units"], r["init"])
        )["index"]
        for m in METHODS
    }
    return scores, winners


def read(path):
    data = path.read_bytes()
    return json.loads(gzip.decompress(data) if path.suffix == ".gz" else data)


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def publish(records, rows, throughput, dest):
    scores, winners = rank(records, rows)
    dest.mkdir(parents=True, exist_ok=False)
    save(dest / "throughput.json", throughput)
    save(dest / "validation.json.gz", rows)
    save(dest / "training.json.gz", records)
    for method, k in winners.items():
        save(dest / (method + ".json"), records[k]["checkpoint"])
    report = dict(
        scores=scores,
        winners=winners,
        starts=sum(r["summary"]["count"] for r in records),
        ticks=sum(r["summary"]["ticks"] for r in records),
        validationStarts=len(rows),
        validationTicks=sum(r["ticks"] for r in rows),
        trainingSHA256=digest(records),
        validationSHA256=digest(rows),
        throughputSHA256=digest(throughput),
    )
    (dest / "selection.json").write_text(json.dumps(report, indent=2) + "\n")
    audit(dest)


def audit(dest=BASE):
    report = read(dest / "selection.json")
    records = read(dest / "training.json.gz")
    rows = read(dest / "validation.json.gz")
    throughput = read(dest / "throughput.json")
    scores, winners = rank(records, rows)
    if (
        report["scores"] != scores
        or report["winners"] != winners
        or len(records) % 3
        or len(rows) != 128 * len(records)
        or report["trainingSHA256"] != digest(records)
        or report["validationSHA256"] != digest(rows)
        or report["throughputSHA256"] != digest(throughput)
        or not throughput["matched"]
        or any(read(dest / (m + ".json")) != records[k]["checkpoint"] for m, k in winners.items())
    ):
        raise ValueError("Selection or checkpoint drift")
    for k, rec in enumerate(records):
        s = rec["summary"]
        if (
            s["method"] != METHODS[k % 3]
            or s["init"] != 45000 + k // 3
            or s["first"] != 3100000000 + k // 3 * 10000000 + k % 3 * 2000000
            or s["count"] != len(rec["rows"])
            or s["ticks"] != sum(r["ticks"] for r in rec["rows"])
            or rec["history"][-1]["played"] != s["count"]
            or s["updates"] != s["demonstrations"] // 2 + (s["count"] - s["demonstrations"]) // 8
        ):
            raise ValueError(("Training summary mismatch", k))
        for j, row in enumerate(rec["rows"]):
            data = row["training"]
            dm = CELLS[j // 2 % 4].startswith("deathmatch")
            reward = (
                0
                if data["timeout"]
                else int(data["win"])
                if dm
                else (int(data["win"]) + 0.8 * int(data["alive"])) / 1.8
            )
            if (
                row["seed"] != s["first"] + j // 2
                or not 0 < row["ticks"] <= 256
                or data["timeout"] != (row["outcome"] == "timeout")
                or abs(data["score"] - reward) > 1e-10
                or (data["opponent"] == "v12") != (j < s["demonstrations"])
            ):
                raise ValueError(("Wrong training row", k, j))
    if (
        report["starts"] != sum(len(r["rows"]) for r in records)
        or report["ticks"] != sum(r["summary"]["ticks"] for r in records)
        or report["validationStarts"] != len(rows)
        or report["validationTicks"] != sum(r["ticks"] for r in rows)
    ):
        raise ValueError("Incorrect run totals")
    print("Verified", report["starts"], "training and", len(rows), "validation starts", winners, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path, help="New scratch directory. Default checks archived training.")
    parser.add_argument("--jobs", type=int, default=6, choices=range(3, 9))
    parser.add_argument("--count", type=int, default=1024, help="Starts per run, a multiple of 256")
    parser.add_argument("--repeats", type=int, default=5)
    args = parser.parse_args()
    if not args.run:
        audit()
    else:
        out = args.run.resolve()
        benchmark(out / "benchmark", args.jobs)
        records = parallel(out / "fit", args.jobs, args.count, args.repeats)
        (out / "validation").mkdir()
        selected = validate(out / "validation", records, min(4, args.jobs))
        publish(records, selected, read(out / "benchmark/throughput.json"), out / "zero")
