"""Run with python -m unittest -v test_recorder from this directory."""
import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from websockets.asyncio.server import serve
from recorder import Capture, Follow, record


class FollowTests(unittest.TestCase):
    def test_follow_state(self):
        f = Follow("Goondelf", 384, 64)
        sub, changed = f.apply_roster({"p": [[7, "GOONDELF", 3000, 3500, 0, 99]]})
        self.assertTrue(changed)
        self.assertEqual(sub, {"t":"sub", "x":2808, "z":3308, "w":384, "h":384})
        f.apply_tick({"k":1,"p":[{"i":7,"f":1,"x":3000,"z":3500,"l":0}]})
        f.apply_tick({"k":2,"p":[{"i":7,"m":[4,1]}]})
        self.assertEqual(f.position,(3001,3501,0))
        _, gap, visibility = f.apply_tick({"k":4,"rp":[7]})
        self.assertEqual(gap,{"t":"tick_discontinuity","previous":2,"next":4})
        self.assertFalse(visibility["visible"])
        sub, changed = f.apply_roster({"d":1,"m":[[7,2400,4600,0]]})
        self.assertFalse(changed)
        self.assertEqual((sub["x"],sub["z"]),(2208,4408))
        _, _, visibility = f.apply_tick({"k":5,"reset":1,"p":[{"i":7,"f":1,"x":2400,"z":4600,"l":0}]})
        self.assertTrue(visibility["visible"])
        self.assertEqual(f.apply_roster({"d":1,"lv":[7]})[0]["w"],0)
        self.assertIsNone(f.slot)
        self.assertTrue(f.apply_roster({"d":1,"j":[[8,"Goondelf",3000,3500,0,99]]})[1])
        self.assertEqual(f.slot,8)


class IntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_real_websocket_reconnect_and_raw_capture(self):
        connections = 0
        done = asyncio.Event()
        observed = []
        events = [
            {"t":"tick","k":11,"p":[{"i":7,"f":1,"x":3000,"z":3500,"l":0},
                                          {"i":8,"f":1,"x":3001,"z":3500,"l":0}]},
            {"t":"tick","k":12,"p":[{"i":7,"an":[1,0],"hm":[[3,1]],"hp":[96,99]}],
                                      "w":[{"t":"pj","x":3000,"z":3500,"tg":-9}]},
            {"t":"tick","k":14,"rp":[7]},
        ]
        async def server(ws):
            nonlocal connections
            connections += 1
            n = connections
            await ws.send(json.dumps({"t":"hello","v":2,"tick":10 if n == 1 else 20,"tickMs":400}))
            observed.append(json.loads(await ws.recv()))
            await ws.send(json.dumps({"t":"roster","k":10 if n == 1 else 20,
                                      "p":[[7,"Goondelf",3000,3500,0,99]]}))
            observed.append(json.loads(await ws.recv()))
            if n == 1:
                for msg in events:
                    await ws.send(json.dumps(msg))
                await ws.send(json.dumps({"t":"roster","k":20,"d":1,"m":[[7,2400,4600,0]]}))
                observed.append(json.loads(await ws.recv()))
                await ws.send(json.dumps({"t":"tick","k":20,"reset":1,
                                         "p":[{"i":7,"f":1,"x":2400,"z":4600,"l":0}]}))
                await ws.close()
            else:
                await ws.send(json.dumps({"t":"tick","k":21,"p":[{"i":7,"f":1,"x":3000,"z":3500,"l":0}]}))
                done.set()
                await ws.wait_closed()

        with tempfile.TemporaryDirectory() as tmp:
            cap = Capture(tmp)
            async with serve(server, "127.0.0.1", 0) as listener:
                port = listener.sockets[0].getsockname()[1]
                args = SimpleNamespace(player="Goondelf", size=384, recenter=64,
                                       url=f"ws://127.0.0.1:{port}")
                task = asyncio.create_task(record(args,cap))
                try:
                    await asyncio.wait_for(done.wait(), 8)
                    for _ in range(100):
                        rows = [json.loads(line) for p in Path(tmp).glob("*.jsonl") for line in p.read_text().splitlines()]
                        if any(r[2]=="recv" and r[3].get("k")==21 for r in rows):
                            break
                        await asyncio.sleep(.01)
                    else:
                        self.fail("reconnect tick not recorded")
                finally:
                    task.cancel()
                    with self.assertRaises(asyncio.CancelledError):
                        await task
                    cap.close()
            self.assertEqual(connections,2)
            self.assertEqual(observed[0],{"t":"roster","on":True})
            self.assertEqual(observed[1]["w"],384)
            self.assertEqual(observed[2]["x"],2208)
            self.assertEqual(observed[3],{"t":"roster","on":True})
            raw = [r[3] for r in rows if r[2]=="recv"]
            self.assertTrue(all(e in raw for e in events))
            markers = [r[3] for r in rows if r[2]=="marker"]
            self.assertIn({"t":"tick_discontinuity","previous":12,"next":14},markers)
            self.assertTrue(any(m["t"]=="visibility" and not m["visible"] for m in markers))
            self.assertTrue(any(m["t"]=="feed_reset" for m in markers))
            self.assertTrue(any(m["t"]=="connection_boundary" and m["previous"]==20 and m["next"]==21 for m in markers))


if __name__=="__main__":
    unittest.main()
