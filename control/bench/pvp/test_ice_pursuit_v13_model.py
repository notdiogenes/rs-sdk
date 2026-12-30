"""Verify the shared model, the isolated Fleet path and the local replay receipt."""

import hashlib
import json
import unittest
from unittest.mock import patch

import arena
import build_ice_pursuit_v13 as builder
import ice_pursuit_v13 as ice_pursuit
import ice_pursuit_v13_parity as parity


class IcePursuitModelTests(unittest.TestCase):
    def test_reproducible(self):
        artifact = json.loads(ice_pursuit.MODEL.read_text())
        self.assertEqual(artifact, builder.build())
        self.assertEqual(artifact["policy"]["network"], builder.reference(False)["network"])
        self.assertEqual(set(artifact), {"schema", "policy"})

    def test_isolated_inference(self):
        # Fail if the launcher asks for any of the source models, even via a parent.
        for dm in (False, True):
            expected = builder.reference(dm)
            read = type(ice_pursuit.MODEL).read_text
            paths = []

            def isolated(path, paths=paths, read=read):
                self.assertEqual(path, ice_pursuit.MODEL)
                paths.append(path)
                return read(path)

            with patch.object(type(ice_pursuit.MODEL), "read_text", isolated):
                _, bot = arena.fleet_match("blue", 50, True, dm)
            self.assertEqual(paths, [ice_pursuit.MODEL])
            self.assertEqual(bot["policy"], expected)

    def test_objective_required(self):
        for invalid in (None, "false", 2):
            with self.assertRaises(ValueError):
                ice_pursuit.policy(invalid)

    def test_receipt(self):
        receipt = json.loads(parity.REPORT.read_text())
        self.assertEqual(receipt["modelSHA256"], hashlib.sha256(ice_pursuit.MODEL.read_bytes()).hexdigest())
        self.assertEqual(receipt["rivals"], list(parity.ref.RIVALS))
        self.assertEqual(receipt["identicalPairs"], 384)
        self.assertEqual(receipt["fights"], 768)
        for cell, first, n in parity.DESIGN:
            row = receipt["cells"][cell]
            self.assertEqual((row["firstSeed"], row["seeds"], row["pairs"]), (first, n, n * 6))
            self.assertGreater(row["rolls"], 0)
            self.assertGreater(row["frames"], 0)
