"""Verify the second holdout is separate and binds the pruned controller."""

import gzip
import json
import unittest
from dataclasses import replace
from unittest.mock import patch

import stride_stable_referee as ref


class StableTest(unittest.TestCase):
    def test_unused_schedule(self):
        held = set(ref.RELEASE.seeds)
        self.assertEqual(len(held), 1536)
        self.assertEqual(
            ref.parent.digest([ref.RELEASE.browser, ref.RELEASE.arena]),
            ref.RELEASE.plan,
        )
        for earlier in ref.EARLIER:
            self.assertFalse(held.intersection(earlier.seeds))
            dev = ref.read(earlier.model.with_name("training.json"))["seeds"]
            self.assertFalse(held.intersection(dev))
        self.assertFalse(held & ref.historical_failures())
        self.assertTrue(all(s not in ref.DEVELOPMENT for s in held))

    def test_parent_timeout_regression(self):
        (failure,) = ref.read(ref.parent.STUDY.out / "timeouts.json")
        self.assertEqual(
            [failure[k] for k in ("seed", "side", "safety", "maxClearTicks")],
            [4140002036, 1, 100, 0],
        )
        self.assertIn(failure["seed"], ref.historical_failures())
        self.assertNotIn(failure["seed"], ref.RELEASE.seeds)

    def test_regression_provenance(self):
        previous = ref.historical_failures()
        cases = {}
        for stem in ("endings", "regression", "confirmed", "final"):
            with gzip.open(ref.MODEL.with_name(stem + ".json.gz")) as stream:
                rows = json.load(stream)
            cases[stem] = {(r["seed"], r["side"], r["safety"]) for r in rows}
            self.assertEqual(len(cases[stem]), len(rows))
            self.assertTrue({r["seed"] for r in rows} <= previous)
            if stem == "final":
                self.assertFalse(any(r["timeout"] for r in rows))
        self.assertEqual(len(cases["final"]), 38)
        self.assertTrue(cases["endings"] <= cases["final"])
        self.assertEqual(cases["regression"], cases["final"])
        self.assertEqual(cases["confirmed"], cases["final"])
        self.assertIn((4140002036, 1, 100), cases["final"])

    def test_mixed_studies_rejected(self):
        with self.assertRaisesRegex(ValueError, "Mismatched schedule"):
            replace(ref.PROTOCOL, study=ref.parent.STUDY)

    def test_binding(self):
        models, ids = ref.frozen()
        self.assertEqual(ids["parent"], ref.parent.RELEASE.sha256)
        self.assertEqual(ids["v14"], ref.RELEASE.sha256)
        games = ref.STUDY.fixtures(ref.RELEASE.first + 128)
        self.assertEqual({g["arm"] for g in games}, {"v14", "reversal"})
        for g in games:
            self.assertEqual(
                g.get("weights"),
                models["v14"]["weights"] if g["arm"] == "v14" else None,
            )
        with (
            patch.object(ref, "RELEASE", replace(ref.RELEASE, sha256="0" * 64)),
            self.assertRaises(ValueError),
        ):
            ref.frozen()

    def test_receipts(self):
        result = ref.verify()
        self.assertEqual(len(result["browser"]), 5)
        arena = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(arena["starts"], 4608)
        self.assertEqual(arena["candidate"], "stride-stable")
        self.assertEqual(arena["parentSHA256"], ref.parent.RELEASE.sha256)
        self.assertEqual(arena["sha256"]["stride"], ref.RELEASE.sha256)
        self.assertEqual(ref.read(ref.STUDY.out / "study.json")["starts"], 5120)
        with gzip.open(ref.STUDY.out / "starts.jsonl.gz") as src:
            self.assertEqual(
                {r["seed"] for r in map(json.loads, src)}, ref.STUDY.holdout
            )
        self.assertEqual(
            result["promote"], arena["promote"] and all(result["browser"].values())
        )
        self.assertFalse(result["promote"])
        self.assertEqual(
            result["qualified"],
            result["aligned"]["qualified"]
            and result["runnerRetained"]
            and all(result["browser"].values()),
        )
