"""Regression checks on the retrained field selector."""

from unittest import TestCase
from unittest.mock import patch
import v164_transfer_referee as ref
from v164_transfer import b, OUT, robust, paired, blocks


class Transfer(TestCase):
    def test_partitions(self):
        for block in [ref.last.DIRECT[-1], blocks(3)[-1]]:
            with patch.object(ref, "DESIGN", ref.DESIGN + [block]):
                with self.assertRaisesRegex(ValueError, "overlap"):
                    ref.check()

    def test_duel_and_fallback(self):
        parent = b.parity.read(robust.OUT / "model.json")
        policy = b.parity.read(OUT / "model.json")
        self.assertEqual(parent["heads"], policy["heads"])
        self.assertEqual(parent["tree"]["split"][3], policy["tree"]["split"][3])
        for r in policy["field"]:
            stock = [0] * 7
            for f, x in zip(policy["summary"]["features"], r["context"], strict=True):
                stock[f] = x
            j = paired.context.select(stock, policy["tree"])
            self.assertEqual(j, r["selected"])
            if any(t > 0 for t in r["extraTimeouts"]):
                self.assertEqual(j, 0)

    def test_policy_substitution(self):
        from v164_qualify import checkpoint
        from v164_qualify import OUT as release_out
        from copy import deepcopy

        model = b.parity.read(release_out / "model.json")
        child = dict(
            ref.BASE, cf=deepcopy({"heads": model["heads"], "tree": model["tree"]})
        )
        child["cf"]["heads"][1]["w"][0] += 1
        # Isolate the identity check from the separate failed-gate tests.
        with patch.object(ref.observer, "gate", return_value={"mock": True}):
            with self.assertRaisesRegex(ValueError, "Policy changed"):
                checkpoint(
                    {"passed": True, "checks": {"mock": True}, "comparison": {}}, child
                )
