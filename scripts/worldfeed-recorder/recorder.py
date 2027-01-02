#!/usr/bin/env python3
"""Unattended RS World spectator recorder. Python 3.10+; pip install websockets."""
import argparse
import asyncio
import datetime as dt
import json
import signal
import sys
import time
import uuid
from pathlib import Path

from websockets import connect

# Worldfeed movement directions: NW N NE W E SW S SE.
STEPS = [(-1, 1), (0, 1), (1, 1), (-1, 0), (1, 0), (-1, -1), (0, -1), (1, -1)]


class Capture:
    def __init__(self, directory):
        self.dir = Path(directory)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.run = uuid.uuid4().hex[:12]
        self.hour = None
        self.file = None
        self.origin = None

    def write(self, direction, msg):
        now = dt.datetime.now(dt.timezone.utc)
        hour = now.strftime("%Y%m%dT%H")
        if hour != self.hour:
            self.close()
            self.file = (self.dir / f"stream-{hour}Z-{self.run}.jsonl").open(
                "a", encoding="utf-8", buffering=1
            )
            self.hour = hour
        if direction == "recv" and msg.get("t") == "tick" and self.origin is None:
            self.origin = time.monotonic()
        elapsed = None if self.origin is None else round(time.monotonic() - self.origin, 6)
        self.file.write(json.dumps([now.isoformat(), elapsed, direction, msg],
                                   separators=(",", ":"), ensure_ascii=False) + "\n")

    def close(self):
        if self.file is not None:
            self.file.close()
            self.file = None


class Follow:
    def __init__(self, name, size, recenter):
        self.name = name.casefold()
        self.size = size
        self.recenter = recenter
        self.roster = {}
        self.slot = None
        self.position = None
        self.center = None
        self.last_tick = None
        self.visible = None
        self.last_area = None

    def subscription(self, x, z):
        if self.center is not None and max(abs(x - self.center[0]),
                                           abs(z - self.center[1])) <= self.recenter:
            return None
        self.center = (x, z)
        return {"t": "sub", "x": x - self.size // 2, "z": z - self.size // 2,
                "w": self.size, "h": self.size}

    def apply_roster(self, msg):
        if not msg.get("d"):
            self.roster = {row[0]: list(row) for row in msg.get("p", [])}
        else:
            for slot in msg.get("lv", []):
                self.roster.pop(slot, None)
            for row in msg.get("j", []):
                self.roster[row[0]] = list(row)
            for row in msg.get("m", []):
                if row[0] in self.roster:
                    self.roster[row[0]][2:5] = row[1:4]
                    if len(row) > 4:
                        self.roster[row[0]][5] = row[4]
        match = next((r for r in self.roster.values()
                      if r[1].casefold() == self.name), None)
        slot = None if match is None else match[0]
        changed = slot != self.slot
        if changed:
            self.slot = slot
            self.position = None
            self.visible = None
        if match is None:
            if self.center is not None:
                self.center = None
                self.last_tick = None
                self.last_area = None
                return {"t": "sub", "x": 0, "z": 0, "w": 0, "h": 0}, changed
            return None, changed
        return self.subscription(match[2], match[3]), changed

    def apply_tick(self, msg):
        k = msg["k"]
        gap = None
        if self.last_tick is not None and k != self.last_tick + 1:
            gap = {"t": "tick_discontinuity", "previous": self.last_tick, "next": k}
        self.last_tick = k
        self.last_area = time.monotonic()
        if msg.get("reset") or self.slot in msg.get("rp", []):
            self.position = None
        for p in msg.get("p", []):
            if p["i"] != self.slot:
                continue
            if all(key in p for key in ("x", "z", "l")):
                self.position = (p["x"], p["z"], p["l"])
            elif p.get("f"):
                self.position = None
            elif self.position is not None:
                x, z, level = self.position
                for direction in p.get("m", []):
                    dx, dz = STEPS[direction]
                    x += dx
                    z += dz
                self.position = (x, z, level)
        visible = self.position is not None
        change = None
        if self.visible != visible:
            change = {"t": "visibility", "tick": k, "slot": self.slot,
                      "visible": visible, "position": self.position}
        self.visible = visible
        sub = self.subscription(*self.position[:2]) if visible else None
        return sub, gap, change


async def record(args, capture):
    backoff = 1
    previous_connection_tick = None
    while True:
        tracker = Follow(args.player, args.size, args.recenter)
        capture.origin = None
        try:
            print(f"connecting to worldfeed for {args.player}", flush=True)
            async with connect(args.url, open_timeout=15, close_timeout=5,
                               ping_interval=20, ping_timeout=20,
                               max_size=16 * 1024 * 1024) as ws:
                capture.write("marker", {"t": "connection_open"})
                async def send(msg):
                    await ws.send(json.dumps(msg, separators=(",", ":")))
                    capture.write("send", msg)

                await send({"t": "roster", "on": True})
                last_ping = last_receive = last_report = time.monotonic()
                observed_ticks = visible_ticks = 0
                while True:
                    now = time.monotonic()
                    if now - last_report >= 60:
                        print(f"status ticks={observed_ticks} visible_ticks={visible_ticks} "
                              f"last_tick={tracker.last_tick} slot={tracker.slot}", flush=True)
                        last_report = now
                    if now - last_ping >= 20:
                        await send({"t": "ping"})
                        last_ping = now
                    if now - last_receive > 30:
                        raise TimeoutError("no feed messages for 30 seconds")
                    if tracker.center is not None and tracker.last_area is not None:
                        if now - tracker.last_area > 20:
                            raise TimeoutError("no subscribed area ticks for 20 seconds")
                    try:
                        raw = await asyncio.wait_for(ws.recv(), 1)
                    except asyncio.TimeoutError:
                        continue
                    last_receive = time.monotonic()
                    msg = json.loads(raw)
                    capture.write("recv", msg)
                    if msg.get("t") == "hello":
                        if msg.get("v") != 2:
                            raise RuntimeError(f"unsupported protocol: {msg.get('v')}")
                        backoff = 1
                    elif msg.get("t") == "roster":
                        sub, changed = tracker.apply_roster(msg)
                        if changed:
                            capture.write("marker", {"t": "subject_slot", "tick": msg["k"],
                                                      "slot": tracker.slot})
                            print(f"subject slot={tracker.slot} tick={msg['k']}", flush=True)
                        if sub:
                            await send(sub)
                            if tracker.center is not None and tracker.last_area is None:
                                tracker.last_area = time.monotonic()
                    elif msg.get("t") == "tick" and tracker.center is not None:
                        if tracker.last_tick is None and previous_connection_tick is not None:
                            capture.write("marker", {"t": "connection_boundary",
                                                      "previous": previous_connection_tick,
                                                      "next": msg["k"]})
                            previous_connection_tick = None
                        sub, gap, visibility = tracker.apply_tick(msg)
                        observed_ticks += 1
                        visible_ticks += int(tracker.visible)
                        if gap:
                            capture.write("marker", gap)
                            print(gap, flush=True)
                        if msg.get("reset"):
                            capture.write("marker", {"t": "feed_reset", "tick": msg["k"]})
                        if visibility:
                            capture.write("marker", visibility)
                        if sub:
                            await send(sub)
        except asyncio.CancelledError:
            raise
        except (OSError, EOFError, TimeoutError, ValueError, RuntimeError) as exc:
            reason = f"{type(exc).__name__}: {exc}"
        except Exception as exc:
            # ConnectionClosed and handshake failures vary by websockets release.
            reason = f"{type(exc).__name__}: {exc}"
        if tracker.last_tick is not None:
            previous_connection_tick = tracker.last_tick
        capture.write("marker", {"t": "connection_lost", "reason": reason,
                                  "last_tick": tracker.last_tick, "retry_s": backoff})
        print(f"{reason}; reconnecting in {backoff}s", file=sys.stderr, flush=True)
        await asyncio.sleep(backoff)
        backoff = min(backoff * 2, 60)


async def main(args):
    capture = Capture(args.output)
    task = asyncio.create_task(record(args, capture))
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, task.cancel)
    try:
        await task
    except asyncio.CancelledError:
        pass
    finally:
        capture.write("marker", {"t": "end"})
        capture.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--player", default="Goondelf")
    parser.add_argument("--url", default="wss://rs-sdk.maxbittker.com/worldfeed")
    parser.add_argument("--output", default="./captures")
    parser.add_argument("--size", type=int, default=384)
    parser.add_argument("--recenter", type=int, default=64)
    args = parser.parse_args()
    if not 1 <= args.size <= 384 or not 0 <= args.recenter < args.size / 2:
        parser.error("require 1 <= size <= 384 and 0 <= recenter < size/2")
    asyncio.run(main(args))
