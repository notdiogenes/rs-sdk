"""One goal-conditioned policy with asymmetric self-play and terminal returns."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

import v15_horizon as h
import v15_train as v

OUT = v.q.ROOT / "v15-roles"
SOURCE = v.q.ROOT / "v15-parallel/model.json"
FIRST = 4_207_000_000
ROLES = ("escape", "pursuit", "deathmatch")
VENUES = ("arena", "browser")
WIDTH = 80
STEPS = 8
N = 12


def initial():
    source = json.loads(SOURCE.read_bytes())["step18"]["weights"]
    actor = np.pad(h.actor(source), ((0, 0), (0, 24)))
    return h.base.pack(actor, h.TEMP)


def design(cell, first, n, weights, step):
    games, nets = [], {}
    for venue_id, venue in enumerate(VENUES):
        for role in ROLES[:2] if cell.startswith("escape") else ROLES[2:]:
            rival = "hunter" if role == "escape" else "v14"
            chunk, net = v.build(cell, first, n, {"learner": weights}, venue, (rival,))
            nets.update(net)
            for g in chunk:
                m = g["mixed"]
                seed = g["seed"]
                m.update(
                    development=True,
                    explore=(4 * seed + 2 * venue_id + g["side"]) & 0xFFFFFFFF,
                )
                if role == "pursuit":
                    m["pursuing"] = True
                    if "fleet" in m:
                        m["fleet"] = v.q.SUPPORT["deathmatch"]
                # Matched role reversals against both the frozen frontier and a snapshot.
                if (seed - first + step) % 2:
                    m.pop("rivalWeights")
                    m.update(
                        opponent="v15",
                        rivalV15=weights,
                        rivalExplore=m["explore"] ^ 0x55555555,
                    )
                    g["rival"] = "self"
                else:
                    g["rival"] = "v14"
                if role != "deathmatch":
                    # Equal mix of standard starts and log-spaced opening distances.
                    idx = (seed - first) // 2
                    if idx % 2 == 0:
                        rng = np.random.default_rng(seed)
                        lo = (4, 16, 64)[idx // 2 % 3]
                        m["curriculumDepth"] = int(rng.integers(lo, lo * 2))
                games.append(g)
    return games, nets


def simulate(folder, step, weights, n=N):
    layout = v.q.bt.blocks(FIRST + step * 10000, n, v.CELLS)
    return v.q.bt.batch(
        folder / str(step),
        "roles",
        layout,
        lambda *args: design(*args, weights, step),
        2,
    )


def outcome(raw, role):
    us, them = raw["dead"][:: 1 - 2 * raw["side"]]
    kind = raw["outcome"]
    if kind not in ("ko", "timeout", "exit", "logout") or (us or them) != (
        kind == "ko"
    ):
        raise ValueError("Invalid ending")
    runner = 1 - raw["side"] if role == "pursuit" else raw["side"]
    if kind == "logout":
        proof = raw["sample"]["logoutProof"]
        if not proof["accepted"] or proof["seat"] != runner:
            raise ValueError("Wrong logout")
    away = int(
        kind == "logout"
        or (
            kind == "exit"
            and raw["sample"]["frames"][-1][3 if role == "pursuit" else 1] < 3520
        )
    )
    win = int(them and not us)
    reward = (int(not us and kind != "timeout") + away) / 2 if role == "escape" else win
    return win, away, reward


def collect(path, games):
    rows = []
    with gzip.open(path) as stream:
        for game, r in zip(games, map(json.loads, stream), strict=True):
            m = game["mixed"]
            role = (
                "pursuit"
                if m.get("pursuing")
                else "escape"
                if m["verifyEscape"]
                else "deathmatch"
            )
            win, away, reward = outcome(r, role)
            a = r["sample"]["full"]
            if (
                (r["arm"], r["seed"], r["side"], r["rival"])
                != (game["candidate"], game["seed"], game["side"], game["rival"])
                or a["targetErrors"]
                or a.get("unconfirmed")
            ):
                raise ValueError("Invalid start")
            audit = a["v15"]
            spell_menu = 0
            for t in audit["trace"]:
                logits = t[3 + WIDTH : 3 + WIDTH + 7]
                if logits[t[0]] <= -999:
                    raise ValueError("Unavailable action selected")
                spell_menu += int(max(logits[3:5]) > -999)
                if [t[i] for i in (59, 67, 75)] != [int(role == k) for k in ROLES]:
                    raise ValueError("Wrong role")
            rows.append(
                {
                    "seed": r["seed"],
                    "side": r["side"],
                    "rival": r["rival"],
                    "venue": "browser" if "fleet" in m else "arena",
                    "role": role,
                    "level": int(m["backbone"].split("-")[0][-2:]),
                    "depth": m.get("curriculumDepth"),
                    "reward": reward,
                    "away": away,
                    "win": win,
                    "ending": r["outcome"],
                    "audit": audit,
                    "contact": a["contact"],
                    "castChoices": spell_menu,
                }
            )
    return rows


def update(weights, rows):
    w = np.array(weights[290:-1]).reshape(16, WIDTH)
    grads = []
    stats = {}
    for role in ROLES:
        group = [r for r in rows if r["role"] == role]
        for venue in VENUES:
            batch = [r for r in group if r["venue"] == venue]
            stats[venue + "/" + role] = [
                sum(r[k] for r in batch) for k in ("win", "away")
            ] + [sum(r["audit"]["steps"] == 0 for r in batch)]
        strata = {}
        for r in group:
            key = r["venue"], r["level"], r["rival"], r["depth"] is None
            strata.setdefault(key, []).append(r["reward"])
        credit = []
        for r in group:
            a = strata[r["venue"], r["level"], r["rival"], r["depth"] is None]
            credit.append((len(a) * r["reward"] - sum(a)) / (len(a) - 1))
        grads.append(h.gradient(group, w, credit))
    g = sum(grads) / len(grads)
    if not np.isfinite(g).all():
        raise ValueError("Invalid gradient")
    return h.base.pack(w + h.prior.RATE * g, h.TEMP), stats


def train(folder, output):
    weights = initial()
    bank = {"step0": weights}
    records = []
    stages = []
    for step in range(1, STEPS + 1):
        rows = collect(*simulate(folder, step, weights))
        if len(rows) != 24 * N:
            raise ValueError("Incomplete update")
        weights, stats = update(weights, rows)
        bank[f"step{step}"] = weights
        stages.append(stats)
        for row in rows:
            row["step"] = step
        records.extend(h.base.strip(rows))
        print(step, stats, flush=True)
        output.mkdir(parents=True, exist_ok=True)
        payload = gzip.compress(
            json.dumps(records, separators=(",", ":")).encode(), mtime=0
        )
        model = h.prior.encode(bank)
        report = {
            "stages": stages,
            "starts": len(records),
            "source": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            "model": hashlib.sha256(model).hexdigest(),
            "sha256": hashlib.sha256(payload).hexdigest(),
        }
        for file, data in [
            ("starts.json.gz", payload),
            ("training.json", h.prior.encode(report)),
            ("model.json", model),
        ]:
            tmp = output / (file + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(output / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=OUT)
    args = parser.parse_args()
    train(args.folder.resolve(), args.output)
