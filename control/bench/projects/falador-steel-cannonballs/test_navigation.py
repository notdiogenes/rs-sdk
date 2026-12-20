"""Refuse navigation credit without released faults and a witnessed recovery."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "script-project")]
from navigation import cases, verify_stall, verify_upstairs


class NavigationEvidence(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.game = SimpleNamespace(directory=Path(temp.name))
        self.pos = [2974, 3368, 0]
        self.trace = [
            dict(name="walkTo", outcome="dispatched", before={"tick": 4}),
            dict(name="travel-movement-observation", reason="no-new-tile",
                 positions=[dict(tick=t, x=2974, z=3368) for t in range(4, 8)]),
            dict(name="walkTo", outcome="dispatched", before={"tick": 7}),
        ]

    def write_moves(self, second):
        rows = [dict(result=result, tick=tick, tile=self.pos, target=[3012,3355])
                for tick, result in ((5, "interrupted"), (8, second))]
        (self.game.directory / "engine.log").write_text(
            "".join("FALADOR_MOVE " + json.dumps(row) + "\n" for row in rows))

    def test_missing_release(self):
        self.write_moves("interrupted")
        with self.assertRaisesRegex(ValueError, "not released"):
            verify_stall(self.game, self.trace)

    def test_contradictory_position(self):
        self.write_moves("open")
        verify_stall(self.game, self.trace)
        self.trace[1]["positions"][1]["x"] += 1
        with self.assertRaisesRegex(ValueError, "stationary"):
            verify_stall(self.game, self.trace)

    def test_missing_retry(self):
        self.write_moves("open")
        with self.assertRaisesRegex(ValueError, "subsequent dispatch"):
            verify_stall(self.game, self.trace[:-1])

    def test_exact_staircase(self):
        case = cases("deposit", {})[0]
        initial = dict(player=dict(worldX=2971, worldZ=3373, level=1), tick=5)
        stairs = dict(kind="action", name="interactLoc", outcome="dispatched",
                      parameters=dict(locId=1723, x=2971, z=3371), before=dict(player=dict(plane=1), tick=7))
        verify_upstairs(self.game, case, initial, [stairs], [])
        stairs["parameters"]["z"] += 1
        with self.assertRaisesRegex(ValueError, "Unexpected stair route"):
            verify_upstairs(self.game, case, initial, [stairs], [])


if __name__ == "__main__":
    unittest.main()
