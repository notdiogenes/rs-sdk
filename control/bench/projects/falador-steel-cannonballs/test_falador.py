"""Regression checks for observation and save verification, with no gameplay credit."""

from copy import deepcopy
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "script-project")]
from suite import load_suite
from standard import observed
from runtime import completion_credit
from support import (BALLS, BANK, BAR, COAL, FURNACE, MOULD,
                     saved, seed_config)


def route_trace(case):
    trace = []
    for tick, (step, state) in enumerate(zip(case["fixture"].get("route", case["steps"]),
                                               case["fixture"]["expected"]), 2):
        furnace = step in ("steel", "cast")
        if furnace:
            trace.append(dict(kind="action", name="useItemOnLoc", outcome="dispatched",
                              item={"id": COAL if step == "steel" else BAR},
                              before={"tick": tick - 1}, parameters=dict(locId=2781, x=2975, z=3368)))
        trace.append(dict(kind="milestone", name="falador-handoff", step=step, tick=tick,
                          tile=FURNACE if furnace else BANK, bag=state["bag"], bank=state["bank"],
                          lifeId=1, state={"inventory": [dict(id=int(i),count=n)
                                                       for i,n in state["bag"].items()]}))
    return trace + [dict(kind="milestone", name="script-finish", outcome="complete")]


class Boundaries(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = load_suite(HERE / "suite.json")

    def case(self, key, index=0):
        cohort = self.spec["cohorts"][key]
        return dict(cohort["cases"][index], steps=cohort["steps"])

    def verify(self, case, trace):
        initial = dict(tick=1, player=dict(lifeId=1), inventory=seed_config(case)["inventory"])
        return observed(case, initial, trace)

    def test_clean_and_capacity_routes_conserve_all_items(self):
        for key, cohort in self.spec["cohorts"].items():
            for i, row in enumerate(cohort["cases"]):
                if row["fixture"].get("group") in ("finish", "finish-pair"):
                    continue
                if not (row["id"] == "clean" or row["fixture"].get("group") == "stock"
                        or key == "end-to-end"):
                    continue
                with self.subTest(key=key, case=row["id"]):
                    case = self.case(key, i)
                    handoffs = self.verify(case, route_trace(case))
                    self.assertEqual(case["steps"], [h["step"] for h in handoffs])

    def test_missing_second_conversion_fails(self):
        case = self.case("steel--steel")
        trace = route_trace(case)
        with self.assertRaisesRegex(ValueError, "out-of-order"):
            self.verify(case, trace[:2] + trace[4:])

    def test_wrong_furnace_or_duplicate_attempt_fails(self):
        case = self.case("cast")
        trace = route_trace(case)
        with self.assertRaisesRegex(ValueError, "one furnace"):
            self.verify(case, trace[:1] + trace)
        trace[0]["parameters"]["locId"] += 1
        with self.assertRaisesRegex(ValueError, "Wrong furnace"):
            self.verify(case, trace)

    def test_stale_life_or_tick_fails(self):
        case = self.case("steel")
        trace = route_trace(case)
        trace[1]["lifeId"] += 1
        with self.assertRaisesRegex(ValueError, "unexpected death"):
            self.verify(case, trace)
        trace[1]["lifeId"] -= 1
        trace[0]["before"]["tick"] = trace[1]["tick"]
        with self.assertRaisesRegex(ValueError, "advancing tick"):
            self.verify(case, trace)

    def test_missing_mould_fails_even_if_expected(self):
        case = deepcopy(self.case("cast"))
        del case["fixture"]["expected"][0]["bag"][str(MOULD)]
        with self.assertRaisesRegex(ValueError, "Mould"):
            self.verify(case, route_trace(case))

    def test_excess_actions_fail(self):
        case = self.case("steel")
        trace = route_trace(case)
        with self.assertRaisesRegex(ValueError, "after stop"):
            self.verify(case, trace + trace[:1])

    def test_stackable_capacity(self):
        case = deepcopy(self.case("cast"))
        case["fixture"]["inventory"] = {BALLS: 100, BAR: 26, MOULD: 1}
        self.assertEqual(len(seed_config(case)["inventory"]), 28)
        case["fixture"]["inventory"][BAR] += 1
        with self.assertRaisesRegex(ValueError, "exceeds capacity"):
            seed_config(case)

    def test_duplicate_and_below_goal_credit_fail(self):
        case = self.case("end-to-end", 1)
        credit = dict(name="mining-bank-target-confirmed", item=BALLS, banked=8,
                      kind="milestone", target=7)
        self.assertEqual(completion_credit([credit], case)["banked"], 8)
        for trace in ([], [credit, credit], [dict(credit, banked=6)], [dict(credit, item=BAR)]):
            with self.assertRaisesRegex(ValueError, "milestone"):
                completion_credit(trace, case)

    def test_checksum_mismatch_fails(self):
        with TemporaryDirectory() as directory:
            checkpoint = Path(directory) / "checkpoint.sav"
            checkpoint.write_bytes(b"corrupt save")
            with self.assertRaisesRegex(ValueError, "CRC"):
                saved(checkpoint)
