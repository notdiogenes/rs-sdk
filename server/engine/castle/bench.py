"""Run in a disposable copy of the engine. Playwright, Chromium and psutil required."""

import json
import os
import pathlib
import statistics
import subprocess
import time

import psutil
from playwright.sync_api import sync_playwright

Path = pathlib.Path
small = Path("start.ts").exists()
names = ["arenaone", "arenatwo"]
tick = int(os.getenv("TICK", "40"))
page = Path("view/client.ejs")
original = page.read_text()
page.write_text(original.replace("new Client(", "window.c=new Client("))
before = time.monotonic()
with open("trial.log", "w") as log:
    proc = subprocess.Popen(
        ["bun", "trial.ts"],
        env=dict(
            os.environ,
            WEB_TRANSPORT_WORKER="false",
            BUILD_LIVE_RELOAD="false",
            NODE_TICKRATE=str(tick),
        ),
        stdout=log,
        stderr=log,
    )
server = psutil.Process(proc.pid)


def cpu():
    u = server.cpu_times()
    return u.user + u.system


def state(p):
    return p.evaluate(
        "[c.ingame,c.sceneState,c.mapBuildBaseX+(c.localPlayer?.x>>7),c.mapBuildBaseZ+(c.localPlayer?.z>>7),c.minusedlevel,c.statBaseLevel?.slice(0,4),c.errorMessage]"
    )


def loc(p, x, z, num):
    result = p.evaluate(
        """([x,z,id])=>{
        x-=c.mapBuildBaseX; z-=c.mapBuildBaseZ;
        const a=[c.world.sceneType(c.minusedlevel,x,z),c.world.wallType(c.minusedlevel,x,z),c.world.gdType(c.minusedlevel,x,z)].find(t=>((t>>14)&32767)===id);
        if(((a>>14)&32767)!==id)return ['wrong location',x,z,(a>>14)&32767];
        c.menuAction[0]=625; c.menuParamA[0]=a; c.menuParamB[0]=x; c.menuParamC[0]=z;
        c.doAction(0); return true
    }""",
        [x, z, num],
    )
    assert result is True, result


def checkpoint(key):
    Path("request.tmp").write_text(key)
    Path("request.tmp").replace("checkpoint")
    deadline = time.monotonic() + 5
    while Path("checkpoint").exists():
        assert time.monotonic() < deadline, key
        assert proc.poll() is None
        time.sleep(0.03)
    time.sleep(0.08)


def expect(fn, seconds=8):
    start = time.monotonic()
    while True:
        try:
            a, b = json.loads(Path("state.json").read_text())
        except (FileNotFoundError, ValueError):
            assert time.monotonic() - start < seconds
            time.sleep(0.03)
            continue
        if fn(a, b):
            return a, b
        assert time.monotonic() - start < seconds, (a, b)
        time.sleep(0.06)


def route(pages):
    p, q = pages

    def act(page, x, z, num):
        print("action", x, z, num, state(page))
        loc(page, 2368 + x, 3072 + z, num)

    def step(page, x, z, num, level):
        act(page, x, z, num)
        wait(page, f"c.minusedlevel==={level} && c.sceneState===2", 7000)
        page.wait_for_timeout(200)

    def walk(x, z):
        print("walk", x, z, state(p))
        ok = p.evaluate(
            """([x,z])=>c.tryMove(c.localPlayer.routeX[0],c.localPlayer.routeZ[0],
             x-c.mapBuildBaseX,z-c.mapBuildBaseZ,true,0,0,0,0,0,0)""",
            [2368 + x, 3072 + z],
        )
        if not ok:
            print(
                "base and position",
                p.evaluate(
                    "[c.mapBuildBaseX,c.mapBuildBaseZ,c.localPlayer.routeX[0],c.localPlayer.routeZ[0]]"
                ),
            )
        assert ok, (x, z)
        wait(
            p,
            f"Math.abs(c.mapBuildBaseX+(c.localPlayer.x>>7)-{2368 + x})<=1 && Math.abs(c.mapBuildBaseZ+(c.localPlayer.z>>7)-{3072 + z})<=1 && c.sceneState===2",
            8000,
        )

    act(p, 54, 4, 4469)
    act(q, 9, 59, 4470)
    wait(p, "c.mapBuildBaseX+(c.localPlayer.x>>7)<=2422", 6000)
    wait(q, "c.mapBuildBaseX+(c.localPlayer.x>>7)>=2377", 6000)
    step(p, 51, 8, 4415, 0)
    step(q, 12, 55, 4415, 0)
    act(p, 55, 1, 4458)
    expect(lambda a, b: a["bandages"] == 1)
    act(p, 58, 16, 4423)
    wait(p, "!c.world.wallType(0,2426-c.mapBuildBaseX,3088-c.mapBuildBaseZ)", 7000)
    walk(31, 31)
    walk(13, 42)
    wait(p, "c.mapBuildBaseX < 2370 && c.sceneState===2", 5000)
    walk(5, 44)
    act(q, 5, 47, 4427)
    wait(p, "!c.world.wallType(0,2373-c.mapBuildBaseX,3119-c.mapBuildBaseZ)", 7000)
    walk(5, 50)
    for i, (x, z) in enumerate([(12, 55), (1, 54), (6, 59)]):
        step(p, x, z, 4418, i + 1)
    act(p, 2, 61, 4903)
    print("pickup", expect(lambda a, b: a["flag"] == 1))
    for i, (x, z) in enumerate([(6, 61), (1, 54), (12, 55)]):
        step(p, x, z, 4415, 2 - i)
    walk(31, 31)
    if os.getenv("SIDE_DOOR"):
        walk(44, 20)
        wait(p, "c.mapBuildBaseZ < 3073 && c.sceneState===2", 5000)
        walk(45, 2)
        act(p, 47, 1, 4465)
        wait(
            p,
            "((c.world.wallType(0,2415-c.mapBuildBaseX,3073-c.mapBuildBaseZ)>>14)&32767)!==4465",
            7000,
        )
        walk(49, 2)
    else:
        walk(49, 20)
        wait(p, "c.mapBuildBaseX + 103 > 2429 && c.sceneState===2", 5000)
        walk(58, 19)
        p.wait_for_timeout(650)
        gate = p.evaluate(
            """()=>[2426,2427].map(x=>(c.world.wallType(0,x-c.mapBuildBaseX,3088-c.mapBuildBaseZ)>>14)&32767)"""
        )
        print("gate", gate)
        for x, num in enumerate(gate, 58):
            if num in [4423, 4424]:
                act(p, x, 16, num)
                wait(
                    p,
                    "!c.world.wallType(0,2426-c.mapBuildBaseX,3088-c.mapBuildBaseZ)",
                    7000,
                )
                break
        walk(58, 13)
    for i, (x, z) in enumerate([(51, 6), (60, 9), (57, 2)]):
        step(p, x, z, 4417, i + 1)
    act(p, 61, 2, 4902)
    print("capture", expect(lambda a, b: a["flag"] == 0))
    print(
        "result",
        expect(
            lambda a, b: (
                a["tickets"] == 2
                and b["tickets"] == 0
                and a["x"] >= 2432
                and b["x"] >= 2432
                and a["team"] == b["team"] == -1
                and a["bandages"] == 0
            ),
            tick * 2.5 + 15,
        ),
    )


def play(pages):
    p = pages[0]
    lobby = bool(os.getenv("LOBBY"))
    if lobby:
        p.wait_for_timeout(5000)
        print("lobby check", expect(lambda a, b: a["x"] == b["x"] == 2441))
    else:
        print("spawn", expect(lambda a, b: a["level"] == b["level"] == 1))
    renderers = [
        r
        for r in psutil.Process().children(recursive=True)
        if "--type=renderer" in r.cmdline()
    ]

    def browser_cpu():
        return sum(sum(r.cpu_times()[:2]) for r in renderers if r.is_running())

    checkpoint("measure")
    renderer_start = browser_cpu()
    renderer_rss = []
    start = time.monotonic()
    initial = cpu()
    rss = []
    while time.monotonic() - start < (20 if lobby else 10):
        renderer_rss.append(
            sum(r.memory_info().rss for r in renderers if r.is_running()) / 1048576
        )
        rss.append(server.memory_info().rss / 1048576)
        time.sleep(0.1)
    pct = 100 * (cpu() - initial) / (time.monotonic() - start)
    client_cpu = 100 * (browser_cpu() - renderer_start) / (time.monotonic() - start)
    checkpoint("finish")
    ticks = json.loads(Path("ticks.json").read_text())
    result = {
        "small": small,
        "renderer_cpu": client_cpu,
        "renderer_rss": statistics.mean(renderer_rss),
        "tick_ms": tick,
        "ready": ready,
        "cpu": pct,
        "rss": statistics.mean(rss),
        "ticks": len(ticks),
        "mean": statistics.mean(ticks),
        "p95": sorted(ticks)[int(0.95 * len(ticks))],
    }
    result["heap"] = sum(p.evaluate("performance.memory.usedJSHeapSize") for p in pages)
    result["lobby_s"] = lobby_s
    result["phase"] = "lobby" if lobby else "spawn"
    print("RESULT", json.dumps(result))
    if lobby or os.getenv("BENCH_ONLY"):
        return
    checkpoint("combat")
    wait(p, "c.minusedlevel===0 && c.sceneState===2 && c.playerCount>0")
    p.evaluate("()=>{c.menuAction[0]=499;c.menuParamA[0]=c.playerIds[0];c.doAction(0)}")
    print("hit", expect(lambda a, b: min(a["hp"], b["hp"]) < 99))
    print(
        "respawn",
        expect(
            lambda a, b: any(
                u["level"] == 1 and u["hp"] == 99 and u["sword"] == 1 for u in [a, b]
            ),
            22,
        ),
    )
    checkpoint("supply")
    wait(
        p,
        "c.mapBuildBaseX>2350 && c.sceneState===2 && c.minusedlevel===0 && (c.localPlayer.z>>7)+c.mapBuildBaseZ===3073",
    )
    loc(p, 2423, 3073, 4458)
    print("bandage", expect(lambda a, b: a["bandages"] == 1))
    checkpoint("enemy")
    wait(p, "c.minusedlevel===3 && c.sceneState===2 && c.mapBuildBaseX<2350")
    loc(p, 2370, 3133, 4903)
    print("pickup", expect(lambda a, b: a["flag"] == 1))
    checkpoint("home")
    wait(p, "c.sceneState===2 && c.mapBuildBaseX>2350")
    loc(p, 2429, 3074, 4902)
    print("capture", expect(lambda a, b: a["flag"] == 0))
    print(
        "result",
        expect(
            lambda a, b: (
                a["tickets"] == 2
                and b["tickets"] == 0
                and a["x"] >= 2432
                and b["x"] >= 2432
                and a["team"] == b["team"] == -1
                and a["bandages"] == 0
            ),
            tick * 2.2 + 10,
        ),
    )
    p.wait_for_timeout(1000)
    p.screenshot(path="result.png")


def wait(p, cond, ms=45000):
    try:
        p.wait_for_function("window.c && (" + cond + ")", timeout=ms)
    except Exception:
        print(
            "failed",
            cond,
            state(p),
            p.evaluate(
                "[c.lastProgressPercent,c.lastProgressMessage,c.loginMessage1,c.loginMessage2]"
            ),
        )
        p.screenshot(path="error.png")
        raise


try:
    for i in range(300):
        if "World ready" in Path("trial.log").read_text():
            break
        assert proc.poll() is None
        time.sleep(0.05)
    assert "World ready" in Path("trial.log").read_text()
    ready = time.monotonic() - before
    print("ready", ready)
    with sync_playwright() as w:
        b = w.chromium.launch(
            executable_path=os.environ["CHROME"],
            args=[
                "--enable-precise-memory-info",
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--disable-background-timer-throttling",
                "--disable-renderer-backgrounding",
            ],
        )
        pages = [b.new_page() for _ in names]
        loading = time.monotonic()
        for p, name in zip(pages, names):
            p.on("pageerror", lambda e: print("error", str(e)[:160]))
            p.on(
                "console", lambda m: print(m.text[:120]) if m.type == "error" else None
            )
            p.goto("http://127.0.0.1:8888/vanilla")
        for p, name in zip(pages, names):
            wait(p, "c.lastProgressPercent>=100", 35000)
            if os.getenv("ROUTE"):
                p.bring_to_front()

                def click(x, y, p=p):
                    box = p.locator("canvas#canvas").bounding_box()
                    p.mouse.click(
                        box["x"] + box["width"] * x / 765,
                        box["y"] + box["height"] * y / 503,
                    )

                click(462, 291)
                wait(p, "c.loginscreen===2", 5000)
                p.keyboard.type(name, delay=45)
                p.keyboard.press("Tab")
                p.keyboard.type("temporary", delay=45)
                wait(p, "c.loginUser.length===8 && c.loginPass.length===9", 5000)
                click(302, 321)
            else:
                p.evaluate(
                    "name=>{c.loginUser=name;c.loginPass='temporary';return c.login(name,c.loginPass,false)}",
                    name,
                )
            wait(
                p,
                "c.ingame && c.sceneState===2 && c.localPlayer?.x>0 && c.statBaseLevel[3]===99",
            )
            assert state(p)[5] == [99] * 4
            print("lobby", name, state(p))
        lobby_s = time.monotonic() - loading
        pages[0].screenshot(path="lobby.png")
        if os.getenv("LOBBY"):
            play(pages)
        else:
            for i, p in enumerate(pages):
                loc(p, 2436, 3096 - i * 14, 4387 + i)
            for p in pages:
                wait(p, "c.mapBuildBaseZ>9300 && c.sceneState===2")
                print("waiting", state(p))
            for p in pages:
                wait(
                    p,
                    "c.mapBuildBaseZ<3200 && c.minusedlevel===1 && c.sceneState===2",
                    tick * 650 + 45000,
                )
                print("arena", state(p))
            pages[0].screenshot(path="arena.png")
            if os.getenv("ROUTE"):
                route(pages)
            else:
                play(pages)
        b.close()
        assert "ERROR" not in Path("trial.log").read_text()
finally:
    proc.kill()
    proc.wait()
    page.write_text(original)
