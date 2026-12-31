from unittest import TestCase
import v165_retry_referee as ref
from v165_retry_diagnostic import report
from v165_retry import b, OUT, BASE, read, fit


class Retry(TestCase):
    def test_frozen_cases(self):
        result = report()
        self.assertEqual(result, b.parity.read(OUT / "diagnostic.json"))
        self.assertEqual(result["original"]["sword"], 72)
        self.assertEqual(result["duel"]["whip"], 72)
        self.assertEqual(result["duel"]["sword"], 0)

    def test_fit(self):
        candidate = fit()
        policy = candidate.pop("retry")
        self.assertEqual(candidate, BASE)
        self.assertEqual(
            policy, dict(duel=dict(limit=1, wait=0), field=dict(limit=1, wait=2))
        )

    def test_referee(self):
        result = ref.report()
        self.assertEqual(result, b.parity.read(ref.FOLDER / "comparison.json"))
        self.assertEqual(result["seeds"], 416)
        self.assertEqual(result["fights"], 3200)

    def test_browser(self):
        result = b.parity.read(OUT / "browser-parity.json")
        self.assertEqual(len(result["blocks"]), 2)
        for part in result["blocks"]:
            rows = read(ref.FOLDER / f"duel-duel-{part['firstSeed']}.json.gz")
            actions = [r["actions"] for r in rows if r["trial"]]
            self.assertEqual(part["matched"], len(actions))
            self.assertEqual(part["actionDigests"], b.parity.digest(actions))
