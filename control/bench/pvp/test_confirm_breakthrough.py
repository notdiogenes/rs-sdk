from pathlib import Path
import tempfile
import unittest

import confirm_breakthrough as c

a = c.a
ROOT = Path(__file__).parent / "breakthroughs/cycle-000019"


class Confirmation(unittest.TestCase):
    def test_archived_evidence(self):
        original = a.read(ROOT / "original-summary.json")
        result = a.read(ROOT / "confirmation.json")
        model = c.verify_model(a.read(ROOT / "model.json"), original["candidate"])
        self.assertEqual(a.checkpoint_id(model), result["candidate"])
        self.assertEqual(a.checkpoint_id(a.PARENT), result["baseline"])
        self.assertEqual(original["baseline"], result["baseline"])
        for report in [original, result]:
            self.assertEqual(a.observer.gate(report["comparison"]), report["checks"])
            self.assertEqual(set(report["checks"]), c.referee.CHECKS)
            self.assertEqual((report["fights"], report["seeds"]), (7808, 704))
        self.assertTrue(all(original["checks"].values()))
        self.assertFalse(result["passed"])
        self.assertEqual(
            {k for k, v in result["checks"].items() if not v}, {"duel", "allCombat"}
        )
        self.assertEqual(result["execution"]["1305"], {})
        self.assertEqual(result["inputs"], a.b.parity.sha(ROOT / "inputs.json"))
        m, d, f = c.design(19)
        blocks = c.referee.batches(m, 8) + c.referee.batches(d, 16) + f
        inputs = a.read(ROOT / "inputs.json")
        self.assertEqual(inputs["blocks"], list(map(list, blocks)))
        self.assertEqual(inputs["actors"], [result["baseline"], result["candidate"]])
        self.assertEqual(set(result["records"]), {a.train.path(z).name for z in blocks})

    def test_separation(self):
        used = set()
        for n in range(19, 116):
            seeds = {
                t
                for group in c.design(n)
                for _, _, s, k in group
                for t in range(s, s + k)
            }
            self.assertEqual(len(seeds), 704)
            self.assertTrue(used.isdisjoint(seeds))
            used.update(seeds)
        self.assertLess(max(used), 4131600000)
        for n in (18, 117):
            with self.assertRaises(ValueError):
                c.design(n)

    def test_invalid_export_and_weights(self):
        with self.assertRaisesRegex(ValueError, "checksum"):
            c.read_export(ROOT / "model.json", "bad")
        model = a.read(ROOT / "model.json")
        a.weights(model)[0][0] += 1
        with self.assertRaises(ValueError):
            c.verify_model(model, a.read(ROOT / "original-summary.json")["candidate"])

    def test_external_resume_requires_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            (path / "referee").mkdir()
            with self.assertRaisesRegex(ValueError, "Untracked"):
                c.confirm(path, 19, a.initial(), {}, 1)
