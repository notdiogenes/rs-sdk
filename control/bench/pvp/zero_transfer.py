"""Local trajectory contrasts, alternating policy search and matched self-play."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from shutil import copyfile

import zero_transfer_contrast as contrast
import zero_transfer_league as league
import zero_transfer_learning as learning
from zero_transfer_learning import old, z

BASE = z.BASE.parent / "zero-transfer"


def manifest(base):
    gate = contrast.verify(base / "contrast")
    rounds = league.summarize(base / "league")
    learned = learning.verify(base / "learning")
    actors = {"timed": z.digest(z.TIMED), "contrast": z.digest(gate)}
    for name in ("red", "blue"):
        actors[name] = z.digest(z.read(base / "league" / f"{name}.json"))
    for i, actor in enumerate(z.read(old.prior.BASE / "plain.json.gz")):
        actors[f"plain{i}"] = z.digest(actor)
    runs = []
    for arm, replicas in learned["arms"].items():
        for i, r in enumerate(replicas):
            actors[f"{arm}{i}"] = r["checkpoint"]
            runs.append(r)
    if len(actors) != 24:
        raise ValueError("Missing transfer actor")
    return {
        "actors": actors,
        "league": rounds,
        "learning": learned,
        "contrast": {k: v for k, v in gate.items() if k != "weights"},
        **{k: sum(r[k] for r in [gate, *rounds, *runs]) for k in ("starts", "ticks", "timeouts")},
    }


def verify(base=BASE):
    data = manifest(base)
    if data != z.read(base / "development.json"):
        raise ValueError("Transfer archive differs from development")
    return data


def publish(root):
    dest = root / "zero-transfer"
    if (dest / "referee").exists():
        raise ValueError("Use a fresh directory for a new study")
    for arm in ("contrast", "league", "learning"):
        for path in (root / arm).rglob("*.json*"):
            if len(path.relative_to(root / arm).parts) > 1 and arm != "learning":
                continue
            target = dest / path.relative_to(root)
            target.parent.mkdir(parents=True, exist_ok=True)
            copyfile(path, target)
    gate = contrast.fit(z.read(dest / "contrast/probes.json.gz"))
    z.save(dest / "contrast/gate.json", gate)
    data = manifest(dest)
    (dest / "development.json").write_text(json.dumps(data, indent=2) + "\n")
    return data


def run(root, states=None, jobs=2):
    if (root / "zero-transfer/referee").exists():
        raise ValueError("Keep previously scored models frozen")
    if states is None:
        states = old.recover_parents(root, jobs)
    with ThreadPoolExecutor(max_workers=3) as pool:
        work = [
            pool.submit(contrast.simulate, root / "contrast", 1),
            pool.submit(league.run, root / "league", 1),
            pool.submit(learning.train, root, states, jobs),
        ]
        for task in work:
            task.result()
    return publish(root)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--states", type=Path)
    parser.add_argument(
        "--jobs", type=int, choices=(1, 2, 3), default=2, help="Learning workers, plus one each for A and B."
    )
    args = parser.parse_args()
    if args.states and not args.run:
        parser.error("--states requires --run")
    data = run(args.run.resolve(), args.states, args.jobs) if args.run else verify()
    print(data["starts"], "starts", data["ticks"], "ticks", data["timeouts"], "timeouts")
