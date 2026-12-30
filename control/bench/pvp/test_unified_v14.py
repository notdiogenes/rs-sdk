"""Verify the shared model, the isolated Fleet path and the local replay receipt."""

import hashlib
import json
import unittest
from unittest.mock import patch

import arena
import build_unified_v14 as builder
import unified_parity as parity
import unified_v14 as unified


class UnifiedTests(unittest.TestCase):
    def test_reproducible(self):
        artifact = json.loads(unified.MODEL.read_text())
        self.assertEqual(artifact, builder.build())
        self.assertEqual(artifact["policy"]["network"], builder.reference(False)["network"])
        self.assertEqual(set(artifact), {"schema", "policy"})

    def test_isolated_inference(self):
        # Fail if the launcher asks for any of the source models, even via a parent.
        for dm in (False, True):
            expected = builder.reference(dm)
            read = type(unified.MODEL).read_text
            paths = []

            def isolated(path, paths=paths, read=read):
                self.assertEqual(path, unified.MODEL)
                paths.append(path)
                return read(path)

            with patch.object(type(unified.MODEL), "read_text", isolated):
                _, bot = arena.fleet_match("blue", 50, True, dm)
            self.assertEqual(paths, [unified.MODEL])
            self.assertEqual(bot["policy"], expected)

    def test_objective_required(self):
        for invalid in (None, "false", 2):
            with self.assertRaises(ValueError):
                unified.policy(invalid)

    def test_receipt(self):
        receipt = json.loads(parity.REPORT.read_text())
        self.assertEqual(receipt["modelSHA256"], hashlib.sha256(unified.MODEL.read_bytes()).hexdigest())
        self.assertEqual(receipt["rivals"], list(parity.ref.RIVALS))
        self.assertEqual(receipt["identicalPairs"], 384)
        self.assertEqual(receipt["fights"], 768)
        for cell, first, n in parity.DESIGN:
            row = receipt["cells"][cell]
            self.assertEqual((row["firstSeed"], row["seeds"], row["pairs"]), (first, n, n * 6))
            self.assertGreater(row["rolls"], 0)
            self.assertGreater(row["frames"], 0)
