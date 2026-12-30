"""Disposable game runner. All economic results come from reloaded saves."""

import json
import secrets
import shutil
import subprocess
import sys
import zipfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent / "script-project"))
from bench_resources import ResourceMonitor
from doric_mining import stock
from local_game import LocalGame


def run(d, seed, ticks, mode, model=None, food=8, tile=(2654, 3300), hp=99, loot=0):
    d = d.resolve()
    d.mkdir(exist_ok=False, parents=True)
    g = LocalGame(
        ROOT, ROOT, shutil.which("bun"), d, None, "sp" + secrets.token_hex(5)[:9]
    )
    g.simulate(seed, [], 0)
    probe = HERE / "observe.ts"
    archive = d / "district.zip"
    with (
        zipfile.ZipFile(
            ROOT / "server/engine/data/pack/.cache/maps-server.zip"
        ) as source,
        zipfile.ZipFile(archive, "w") as target,
    ):
        squares = {f"{x}_{z}" for x in range(40, 43) for z in range(50, 53)} | {"50_50"}
        for name in source.namelist():
            if name[1:] in squares:
                target.writestr(name, source.read(name))
    g.prepare_engine(
        probe,
        {"RS_BENCH_LEDGER": str(d / "ledger.jsonl"), "RS_BENCH_DISTRICT": str(archive)},
        {probe},
    )
    g.task_env.update(RS_ACTIVITY_AUDIT="0")
    levels = dict.fromkeys(
        ["Attack", "Strength", "Defence", "Hitpoints", "Thieving"], 99
    )
    cfg = {
        "position": {"x": tile[0], "z": tile[1], "level": 0},
        "skills": levels,
        "inventory": [{"id": 385, "count": 1}] * food,
        "bank": [{"id": 385, "count": 1000}],
    }
    checkpoint = None
    if hp != 99 or loot:
        if mode != "train" or not (0 < hp <= 99 and 0 <= loot <= 100000):
            raise ValueError("Varied saves are training only")
        if loot:
            cfg["inventory"].append({"id": 995, "count": loot})
        config = d / "input.json"
        config.write_text(json.dumps(cfg))
        checkpoint = d / "training.sav"
        subprocess.run(
            [g.bun, HERE.parent / "script-project/seed.ts", ROOT, checkpoint, config],
            check=True,
        )
        data = bytearray(checkpoint.read_bytes())
        # Current HP byte in disposable v6 skill records. Leave XP and base HP intact.
        current_hp = 4 + 5 + 13 + 2 + 4 + 3 * 5 + 4
        assert int.from_bytes(data[2:4], "big") == 6 and data[current_hp] == 99
        assert zlib.crc32(data[:-4]) == int.from_bytes(data[-4:], "big")
        data[current_hp] = hp
        data[-4:] = zlib.crc32(data[:-4]).to_bytes(4, "big")
        checkpoint.write_bytes(data)
    monitor = ResourceMonitor(d, g.resource_processes)
    monitor.start()
    try:
        with g.started(None if checkpoint else cfg, checkpoint=checkpoint) as s:
            assert {
                e["name"]: e["baseLevel"] for e in s["skills"] if e["name"] in levels
            } == levels
            assert stock.tile(s) == [*tile, 0] and stock.counts(s["inventory"]) == {
                k: v for k, v in ((385, food), (995, loot)) if v
            }
            assert s["player"]["hp"] == hp
            monitor.phase = "exercise"
            p = g.start_script(
                HERE / "play.ts",
                env={
                    "DIR": str(d),
                    "SEED": str(seed),
                    "BUDGET": str(ticks),
                    "MODE": mode,
                    "INPUT": str(model.resolve()) if model else "",
                },
            )
            if p.wait(timeout=900) != 0:
                raise RuntimeError(f"See {d}/task.log")
            monitor.phase = "reload"
            re = g.reload()
            inv, _, bank = stock.saved(d / "checkpoint.sav")
            assert inv == stock.counts(re["inventory"])
            obs = json.loads((d / "play.json").read_text())
            xp = next(a["experience"] for a in re["skills"] if a["name"] == "Thieving")
            assert obs["settled"]["xp"] == xp
            elapsed = obs["settled"]["tick"] - obs["start"]["tick"]
            assert elapsed >= ticks + 48
            late = d / "controller.ack.late"
            result = dict(
                seed=seed,
                mode=mode,
                budget=ticks,
                ticks=elapsed,
                food=food,
                tile=tile,
                savedGP=inv[995] + bank[995],
                bankGP=bank[995],
                heldGP=inv[995],
                sharks=food + 1000 - inv[385] - bank[385],
                xp=xp - obs["start"]["xp"],
                late=len(late.read_text().splitlines()) if late.exists() else 0,
                **({"startingGP": loot, "startingHP": hp} if mode == "train" else {}),
                **obs,
            )
            (d / "result.json").write_text(json.dumps(result))
            print(d.name, json.dumps(result), flush=True)
            return result
    finally:
        monitor.finish()
