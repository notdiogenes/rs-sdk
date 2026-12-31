import unittest
import v164_bench as b
import v164_referee as ref
import v164_train as train


class Population(unittest.TestCase):
    def setUp(self):
        self.blocks = b.schedule(1)
        self.pool = train.population(1, train.START)
        self.rows = ref.read(b.OUT / "round-1.json.gz")

    def assess(self):
        return train.assess(self.blocks, self.pool, self.rows)

    def test_independent_and_reproducible(self):
        self.assertEqual(self.pool, train.population(1, train.START))
        self.assertEqual(len(set(b.parity.digest(x) for x in self.pool)), b.WIDTH)
        self.assertNotEqual(self.pool, train.population(2, train.START))

    def test_no_tactic_rewards(self):
        before = self.assess()
        for r in self.rows:
            r.update(damage=100000, walks=1000, choices=[99] * 5, snare=999)
        self.assertEqual(before, self.assess())

    def test_rejects_different_gear(self):
        self.rows[0]["kit"] = "unexpected"
        with self.assertRaisesRegex(ValueError, "Unmatched trial"):
            self.assess()

    def test_missing_match(self):
        self.rows.pop()
        with self.assertRaisesRegex(ValueError, "Missing trial"):
            self.assess()

    def test_motion_switch_and_keep(self):
        group = {g["index"]: g for g in self.assess()}
        self.assertEqual(group[0]["retained"], 0)
        self.assertGreater(group[1]["retained"], 0)
        self.assertEqual(group[1]["windows"], 0)
        self.assertGreater(group[3]["windows"], 0)
        self.assertTrue(
            all(not sum(r["choices"]) for r in self.rows if r["trial"] in (1, 3))
        )

    def test_only_verified_knockouts(self):
        for r in self.rows:
            r["timeout"] = 1
        self.assertTrue(all(g["ko"] == 0 for g in self.assess()))


class Evaluation(unittest.TestCase):
    def test_frozen_runner_and_evolved_hunter(self):
        model, _ = ref.check()
        self.assertEqual(model["roles"]["escape"], b.PARENT["roles"]["escape"])
        self.assertNotIn(model["roles"]["pursuit"], train.START)

    def test_no_keep_for_previous_versions(self):
        rows = ref.read(ref.path(ref.DESIGN[0]))
        r = next(r for r in rows if r["arm"] == "v16.3")
        r["retained"] = 1
        with self.assertRaisesRegex(ValueError, "Keep option leaked"):
            ref.validate(ref.DESIGN[0], rows)

    def test_all_versions_against_both_opponents(self):
        rows = ref.read(ref.path(ref.DESIGN[0]))
        ref.validate(ref.DESIGN[0], rows)
        for arm in b.ARMS:
            for rival in b.RIVALS:
                self.assertEqual(
                    sum(r["arm"] == arm and r["rival"] == rival for r in rows), 32
                )

    def test_changed_runner_is_rejected(self):
        rows = ref.read(ref.path(ref.DESIGN[2]))
        row = next(
            r
            for r in rows
            if r["arm"] == b.CANDIDATE and r["cell"].startswith("escape")
        )
        row["actions"] = "different"
        with self.assertRaisesRegex(ValueError, "Runner drift"):
            ref.validate(ref.DESIGN[2], rows)

    def test_deferred_logout_needs_confirmation(self):
        block = ref.DESIGN[3]
        rows = ref.read(ref.path(block))
        ref.validate(block, rows)
        deferred = [r for r in rows if r.get("pendingTicks")]
        self.assertTrue(deferred)
        self.assertTrue(all(r["result"] == "logout" and r["away"] for r in deferred))
        deferred[0]["result"] = "timeout"
        with self.assertRaisesRegex(ValueError, "Deferred logout lacks proof"):
            ref.validate(block, rows)
