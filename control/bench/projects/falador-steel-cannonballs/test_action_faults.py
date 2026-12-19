"""Evidence validation without launching a game. Run with unittest from the repo root."""
from pathlib import Path
import unittest
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "script-project")]
from action_faults import cases, validate_retry, validate_stale


class ActionEvidence(unittest.TestCase):
    def test_no_change_and_verified_send(self):
        record = dict(life=1, bag={"453": 2, "440": 1}, bank=None, xp=7345, type="useItemOnLoc", age=0)
        observations = [dict(record, tick=t, event=kind) for t, kind in ((2, "no-effect"), (32, "rejection"), (34, "forward"))]
        audit = [dict(kind="action", name="useItemOnLoc", outcome=outcome, before={"tick": t})
                 for t, outcome in ((2,"dispatched"),(32,"failed"),(34,"dispatched"))]
        self.assertEqual(validate_retry(dict(step='steel'), observations, audit), audit[2:])
        observations[1]["bag"] = {"2353": 1}
        with self.assertRaises(ValueError):
            validate_retry(dict(step='steel'), observations, audit)

    def test_early_credit(self):
        record = dict(life=1, bag={"4": 1, "2353": 1}, bank=None, xp=10847, type="useItemOnLoc", age=0)
        observations = [dict(record, tick=t, event=kind) for t,kind in ((2,'no-effect'),(32,'rejection'),(34,'forward'))]
        audit = [dict(kind="action",name="useItemOnLoc",outcome=outcome,before={"tick":t})
                 for t,outcome in ((2,'dispatched'),(32,'failed'),(34,'dispatched'))]
        audit.insert(2, {"kind":"milestone","name":"falador-handoff"})
        with self.assertRaises(ValueError):
            validate_retry(dict(step='cast'), observations, audit)

    def test_delayed_frames(self):
        journal = []
        for start, phase in ((2,"before"),(34,"during")):
            journal.extend([dict(event="freeze", phase=phase, tick=start),
                            dict(event="stale", tick=start, frames=27, age=11000),
                            dict(event="fresh", tick=start+28, frames=28, age=50)])
        journal.insert(3, dict(event="forward",tick=34,age=60))
        trace = [dict(name="falador-reconcile",tick=2)]
        validate_stale(journal, trace)
        with self.assertRaises(ValueError):
            validate_stale(journal[:3], trace)
        with self.assertRaises(ValueError):
            validate_stale(journal + [dict(event="stale-dispatch")], trace)

    def test_restart_only_on_standalone(self):
        self.assertEqual({c["fixture"]["actionFault"]["mode"] for c in cases('steel', {})},
                         {"retry", "stale", "interrupt"})
        self.assertEqual({c["fixture"]["actionFault"]["mode"] for c in cases('steel--steel', {})},
                         {"retry", "stale"})


if __name__ == "__main__":
    unittest.main()
