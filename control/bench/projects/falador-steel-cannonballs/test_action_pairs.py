"""Numeric target rechecks must never repeat a transfer after the initial load."""
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "script-project")]
from action_pairs import observe
import standard


class ActionPairEvidence(unittest.TestCase):
    def setUp(self):
        ore, bar = {440: 1, 453: 2}, {2353: 1}
        self.case = dict(steps=["load", "steel"], fixture=dict(product="steel", bank=ore, target=1,
                         expected=[dict(bag=ore, bank={}), dict(bag=bar, bank={})],
                         actionFault=dict(step="steel", mode="retry")))
        self.initial = dict(tick=1, player=dict(lifeId=1), inventory=[])
        self.journal = []
        self.trace = []

        def milestone(step, tick, bag):
            return dict(kind="milestone", name="falador-handoff", step=step, lifeId=1,
                        tick=tick, bag=bag, bank={}, tile=[3012, 3355, 0] if step == "load" else [2974, 3368, 0],
                        state=dict(equipment=[], inventory=[dict(id=i, count=n) for i, n in bag.items()]))

        for tick, cause, outcome in [(20, "no-effect", "dispatched"), (80, "rejection", "failed"),
                                     (110, "forward", "dispatched")]:
            self.journal.append(dict(event=cause, life=1, bag=ore, bank=None, xp=7345,
                                     type="useItemOnLoc", tick=tick, age=0))
            self.trace.append(milestone("load", tick-10, ore))
            self.trace.append(dict(kind="action", name="useItemOnLoc", before=dict(tick=tick),
                                   outcome=outcome, parameters=dict(locId=2781, x=2975, z=3368),
                                   item=dict(id=453)))
            if cause != "forward":
                self.trace.append(dict(kind="setback", name="falador-reconcile"))
        self.trace.append(milestone("steel", 116, bar))
        self.trace.append(dict(kind="milestone", name="script-finish", outcome="complete"))

    def check_pair(self):
        return observe(self.case, self.initial, self.trace, self.journal, vars(standard))

    def test_keeps_all_handoffs(self):
        pair, details = self.check_pair()
        self.assertEqual([e["tick"] for e in pair], [10,116])
        self.assertEqual([e["tick"] for e in details["loadRechecks"]], [70,100])

    def test_extra_transfer_fails(self):
        self.trace.insert(3, dict(kind="action", name="bankWithdraw"))
        with self.assertRaisesRegex(ValueError, "Repeated transaction"):
            self.check_pair()

    def test_changed_stock_fails(self):
        self.trace[3]["bank"] = {440: 1}
        with self.assertRaisesRegex(ValueError, "Wrong load bank"):
            self.check_pair()


if __name__ == "__main__":
    unittest.main()
