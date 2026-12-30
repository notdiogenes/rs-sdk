"""One sparse residual policy. Paired terminal rewards and no action labels."""

import gzip
import hashlib
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import browser_qualifier as q
from tide_study import schedule, score

OUT = q.ROOT / "unified"
BASE = q.read(q.ROOT / "adaptive/model.json")
START = 4215000000
PANELS = ("escape", "wild", "duel")
CONTROLS = ("reversal", "incumbent")
FACTORS = ("offense", "equipment", "food", "prayer", "movement", "horizon", "routes")


def wild(dest, start, n, pool, contrast, validation):
    design = [
        (panel + str(lvl), start + offset + i * n // 2, n // 2)
        for panel, offset in [("escape", 0), ("deathmatch", 1000)]
        if not contrast or panel == "deathmatch"
        for i, lvl in enumerate((22, 30))
    ]

    def build(cell, first, count):
        games, nets = schedule(cell, first, count, pool, "browser", ("reversal",))
        for g in games:
            m = g["mixed"]
            m.pop("session")
            m["fleet"] = q.SUPPORT[cell[:-2]]
            m["defender"], m["attacker"] = q.pair(g["seed"])
            g["safety"] = m["safety"] = (
                (0, 25, 50, 75, 100)[(g["seed"] + 2 * g["side"]) % 5]
                if cell.startswith("escape") and not validation
                else 50
            )
        return games, nets

    path, games = q.bt.batch(dest / "wild", "unified", design, build, 2)
    with gzip.open(path) as src:
        for g, r in zip(games, map(json.loads, src), strict=True):
            c = r["sample"]["full"]
            assert (r["seed"], r["side"], r["arm"]) == (
                g["seed"],
                g["side"],
                g["candidate"],
            )
            if (
                c["skull"]
                or c["unconfirmed"]
                or c["targetErrors"]
                or 0 <= c["first"] < c["contact"]
                or (r["arm"] != "reversal" and c["policySafety"] != g["safety"])
            ):
                raise ValueError("Invalid dispatcher")
            esc = g["mixed"]["verifyEscape"]
            win, alive, away, reward = score(r, esc, g["safety"])
            frames = r["sample"]["frames"]
            v = [
                f[:2]
                for i, f in enumerate(frames)
                if not i or f[:2] != frames[i - 1][:2]
            ]
            loop = any(v[i : i + 2] * 3 == v[i : i + 6] for i in range(len(v) - 5))
            yield {
                "panel": "escape" if esc else "wild",
                "seed": g["seed"],
                "side": g["side"],
                "arm": r["arm"],
                "safety": g["safety"],
                "reward": reward,
                "timeout": int(r["outcome"] == "timeout"),
                "win": win,
                "alive": alive,
                "away": away,
                "ticks": r["ticks"],
                "loop": loop,
                "opening": frames[0][:4],
                "actions": [
                    c[k] for k in ("attack", "cast", "equip", "eat", "pray", "walk")
                ],
            }


def duel(dest, start, n, pool):
    spec = []
    for g in q.duel_starts(start, n):
        if g["arm"] != "v14":
            continue
        for k, m in pool.items():
            spec.append(
                dict(
                    g,
                    arm="reversal" if k == "reversal" else "v14",
                    adaptive=k == "incumbent",
                    unified=k not in CONTROLS,
                    weights=m["weights"] if k not in CONTROLS else None,
                    name=k,
                )
            )
    src = dest / f"{start}.json"
    dst = dest / f"{start}.jsonl"
    src.write_text(json.dumps(spec))
    with (dest / f"{start}.log").open("w") as f:
        subprocess.run(
            ["bun", "test/sim/browser-qualification.sim.ts", str(src), str(dst)],
            cwd=q.ENGINE,
            env=dict(os.environ, NODE_ENV="test"),
            stdout=f,
            stderr=f,
            check=True,
        )
    with dst.open() as f:
        for g, r in zip(spec, map(json.loads, f), strict=True):
            assert (r["seed"], r["side"], r["arm"]) == (g["seed"], g["side"], g["arm"])
            if r["unconfirmed"] or r["targetErrors"]:
                raise ValueError("Invalid duel")
            yield {
                "panel": "duel",
                "seed": r["seed"],
                "side": r["side"],
                "arm": g["name"],
                "safety": 50,
                "win": r["win"],
                "reward": r["win"],
                "timeout": r["timeout"],
                "ticks": r["ticks"],
                "opening": r["opening"],
                "actions": [
                    r[k] for k in ("attacks", "casts", "equip", "eat", "pray", "walk")
                ],
            }


def run(root, name, start, n, models):
    dest = root / name
    dest.mkdir(parents=True)
    pool = {"reversal": None, "incumbent": BASE, **models}
    print(name, start, n, list(pool), flush=True)
    with ThreadPoolExecutor(2) as ex:
        jobs = [
            ex.submit(
                lambda i: list(duel(dest, start + 2000 + i * n // 2, n // 2, pool)), i
            )
            for i in range(2)
        ]
        rows = list(
            wild(dest, start, n, pool, name == "contrast", name in ("screen", "validation"))
        )
        for future in jobs:
            rows.extend(future.result())
    assert len(rows) == len(pool) * n * (4 if name == "contrast" else 6)
    openings = {}
    for r in rows:
        assert r["opening"] == openings.setdefault((r["seed"], r["side"]), r["opening"])
    (OUT / f"{name}.json.gz").write_bytes(
        gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    )
    print(name, "completed", len(rows), flush=True)
    return rows


def contrast(root):
    models = {}
    for i, k in enumerate(FACTORS[:5]):
        masks = [1.0] * 7
        masks[i] = -1.0
        models[k] = {"weights": BASE["weights"] + masks}
    return run(root, "contrast", START, 32, models)


def summarize(rows, models):
    panels = PANELS if any(r["panel"] == "escape" for r in rows) else PANELS[1:]
    result = {}
    for k in (*CONTROLS, *models):
        group = [r for r in rows if r["arm"] == k]
        result[k] = {
            p: float(np.mean([r["reward"] for r in group if r["panel"] == p]))
            for p in panels
        }
        result[k]["timeouts"] = sum(r["timeout"] for r in group)
        result[k]["loops"] = sum(
            r.get("loop", False) for r in group if r["panel"] == "escape"
        )
    for k in models:
        m = result[k]
        m["value"] = sum(m[p] for p in panels) / len(panels)
        m["margins"] = {
            p: min(m[p] - result[a][p] for a in CONTROLS) for p in ("wild", "duel")
        }
        m["eligible"] = min(m["margins"].values()) >= -0.05 and (
            "escape" not in panels or m["escape"] > result["reversal"]["escape"]
        )
    return {
        "scores": {k: result[k] for k in models},
        "controls": {k: result[k] for k in CONTROLS},
        "models": models,
        "starts": len(rows),
        "seeds": sorted({r["seed"] for r in rows}),
    }


def ranking(stage):
    scores = stage["scores"]
    return sorted(
        scores, key=lambda a: (not scores[a]["eligible"], -scores[a]["value"])
    )


def stage(root, name, offset, n, models):
    rows = run(root, name, START + offset, n, models)
    result = summarize(rows, models)
    print(name, "controls", result["controls"], "scores", result["scores"], flush=True)
    return result


def train(root):
    rows = contrast(root)
    diagnostic = summarize(rows, {k: {} for k in FACTORS[:5]})
    # The measured improvement upon removing each residual sets its prior
    # probability, without rewarding a particular style, item, or action.
    gains = np.array(
        [
            diagnostic["scores"][k]["value"]
            - np.mean([diagnostic["controls"]["incumbent"][p] for p in PANELS[1:]])
            for k in FACTORS[:5]
        ]
    )
    prob = np.r_[np.clip(0.5 - gains * 6, 0.15, 0.85), [0.75, 0.75]]
    rng = np.random.default_rng(345274)
    mean = np.array(BASE["weights"])
    sd = np.repeat([0.055, 0.075, 0.21], [59, 108, 56])
    finalists = {}
    record = {"contrast": diagnostic}
    for g in range(3):
        pool = {}
        for i in range(6):
            enabled = rng.random(7) < prob
            if i < 2:
                enabled[:5] = bool(i)
            if i < 2:
                enabled[5:] = True
            w = mean + sd * rng.normal(size=223)
            pool[f"g{g}p{i}"] = {
                "weights": np.r_[w, np.where(enabled, 1.0, -1.0)].tolist()
            }
        name = f"g{g}"
        stage_data = stage(root, name, (g + 1) * 10000, 24, pool)
        record[name] = stage_data
        ranks = ranking(stage_data)
        valid = [k for k in ranks if stage_data["scores"][k]["eligible"]]
        if not valid:
            raise ValueError("No generation candidate clears both controls")
        finalists[valid[0]] = pool[valid[0]]
        elite = np.array([pool[k]["weights"] for k in valid[:3]])
        mean = 0.25 * mean + 0.75 * elite[:, :223].mean(axis=0)
        sd = 0.80 * sd + 0.20 * elite[:, :223].std(axis=0)
        prob = np.clip(
            0.35 * prob + 0.65 * (elite[:, 223:] > 0).mean(axis=0), 0.12, 0.88
        )
        (root / "progress.json").write_text(json.dumps(record))
    finalists["mean"] = {
        "weights": np.r_[mean, np.where(prob > 0.5, 1.0, -1.0)].tolist()
    }
    record["screen"] = stage(root, "screen", 100000, 64, finalists)
    finish(root, record)


def finish(root, record):
    # Refine one navigation parameter with fresh paired starts. No changes
    # to the terminal objective, venue constraints or combat authorizations.
    screen = record["screen"]
    winner = screen["models"][ranking(screen)[0]]
    finalists = {}
    for radius in (4, 6, 8, 10, 12):
        weights = winner["weights"].copy()
        weights[228] = radius / 12
        finalists[f"radius{radius}"] = {"weights": weights}
    val = stage(root, "validation", 200000, 64, finalists)
    record["validation"] = val
    sel = ranking(val)[0]
    checkpoint = {
        "schema": "unified-v1",
        "selected": sel,
        "baseSHA256": BASE["baseSHA256"],
        "weights": finalists[sel]["weights"],
    }
    payload = (json.dumps(checkpoint, indent=2) + "\n").encode()
    (OUT / "model.json").write_bytes(payload)
    receipt = {
        "seeds": sorted({s for entry in record.values() for s in entry["seeds"]}),
        "selected": sel,
        "sha256": hashlib.sha256(payload).hexdigest(),
        **record,
    }
    (OUT / "training.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print("Frozen", sel, receipt["sha256"], flush=True)


if __name__ == "__main__":
    import sys

    train(Path(sys.argv[1]).resolve())
