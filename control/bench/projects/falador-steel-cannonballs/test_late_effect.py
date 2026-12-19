"""Offline evidence checks for the isolated delayed-effect launcher."""
from unittest import TestCase, main

from late_effect import case_for, verify_fault


def action(name):
    return dict(name=name, kind="action", outcome="dispatched", before=dict(tick=7))


class LateCases(TestCase):
    def test_furnace(self):
        for name in ["furnace-steel","furnace-cast"]:
            case=case_for(name)
            fixture=case["fixture"]
            origin=dict(tick=7, tile=[2974,3368,0], life=1,bag=fixture["inventory"], xp=10)
            fault=[dict(origin,event="dispatch"),dict(origin,event="acknowledged"),
                   dict(origin,event="observation-expired",frames=30,age=12000,elapsed=12000,timeout=12000),
                   {**origin,"event":"release","tick":38,"frames":31,"age":2,"xp":15,"bag":fixture["expected"][0]["bag"]}]
            calls=[action("useItemOnLoc"),dict(kind="milestone",name="falador-handoff",step=case["steps"][0],tick=39)]
            verify_fault(case,fault,calls)
            with self.assertRaisesRegex(ValueError, "Duplicate furnace"):
                verify_fault(case,fault,[calls[0],*calls])
            fault[-1]["bag"] = origin["bag"]
            with self.assertRaisesRegex(ValueError, "lacked the conversion"):
                verify_fault(case,fault,calls)
            with self.assertRaisesRegex(ValueError, "wait expiry"):
                verify_fault(case,fault[:2],calls)

    def test_deposit(self):
        for name in ["deposit-steel","deposit-cast"]:
            case=case_for(name)
            f=case["fixture"]
            item = 2353 if name=="deposit-steel" else 2
            qty=f["inventory"][item]
            base=dict(tile=[3012,3355,0],life=1)
            fault=[dict(base,event="dispatch",tick=7,bag=f["inventory"],bank=f["bank"]),
                   dict(base,event="lost-deposit-reply",tick=8,bag={946:1} if item==2 else {},
                        transferred=qty,bank={**f["bank"],item:qty})]
            calls=[action("bankDeposit"),dict(kind="setback",name="falador-reconcile",message="Action timed out")]
            if item==2: calls.append(action("bankDeposit"))
            calls.append(dict(kind="milestone",name="falador-handoff",step="deposit",tick=15))
            verify_fault(case,fault,calls)
            with self.assertRaisesRegex(ValueError,"another batch"):
                verify_fault(case,fault,[*calls[:-1],action("bankWithdraw"),calls[-1]])
            fault[1]["bank"]=f["bank"]
            with self.assertRaisesRegex(ValueError,"No matching bank"):
                verify_fault(case,fault,calls)


if __name__ == "__main__":
    main()
