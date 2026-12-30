import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import zero_systems as s


class SystemsTest(unittest.TestCase):
    def test_no_same_lineage_in_pool(self):
        pool = s.pool_weights()
        for i in range(5):
            other = s.rivals(pool, i)
            self.assertEqual(len({s.z.digest(net) for net in other}), 12)
            for stage in pool:
                self.assertNotIn(stage[i], other)
            for arm in s.ARMS:
                self.assertEqual("rivals" in s.config(arm, pool, i), arm == "diversity")

    def test_wrong_condition_in_cache(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)
            initial = {"games": 5376}
            state = {"games": 6144}
            receipt = {
                "previous": s.z.digest(initial),
                "state": s.z.digest(state),
                "first": 3900002304,
                "count": 768,
                "init": 45000,
                "configuration": s.z.digest({"system": "exploration"}),
            }
            s.z.save(path / "0-5376-768.json.gz", {"state": state, "receipt": receipt})
            with self.assertRaisesRegex(ValueError, "Wrong learning experiment"):
                s.f.advance(path, 0, initial, 6144, 768, experiment={"system": "credit"})
            for key in ("prayer", "teacher", "demonstrations", "method", "init"):
                with self.assertRaisesRegex(ValueError, "Unexpected training override"):
                    s.f.advance(path, 0, initial, 6144, 768, experiment={key: "test"})

    def test_archive(self):
        summary = s.verify()
        self.assertEqual(summary["additionalStarts"], 46080)
        self.assertEqual(len(summary["replicas"]), 5)
        for row in summary["replicas"]:
            self.assertEqual(set(row["branches"]), set(s.ARMS))
            self.assertEqual(row["branches"]["capacity"]["parameters"], 5301)
            self.assertEqual(sum(x["starts"] for x in row["branches"]["diversity"]["rivals"]), 576)

    def test_label_and_opponent_contamination(self):
        control = s.z.read(s.prior.BASE / "extensions.json.gz")["plain"][0]
        chunks = s.z.read(s.BASE / "extensions.json.gz")["diversity"][0]
        net = s.z.read(s.BASE / "diversity.json.gz")[0]
        first = s.z.read(s.f.BASE / "training.json")["replicas"][0]["finalState"]
        pool = s.pool_weights()

        def audit():
            return s.audit_run(0, "diversity", chunks, net, first, pool, control)

        audit()
        row = chunks[0]["rows"][16]["training"]
        row["prayer"] = {}
        with self.assertRaisesRegex(ValueError, "labels"):
            audit()
        del row["prayer"]
        row["rivalIndex"] = 12
        with self.assertRaisesRegex(ValueError, "diversity index"):
            audit()
