"""Check the generated ice-kit fixtures against the ordered supply declarations."""
from pathlib import Path
import json
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import load_adapter
    from suite import plan
finally:
    sys.path.pop(0)


class IceManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.adapter = load_adapter(PROJECT / 'adapter.py')

    def test_isolated_sources_match_the_declared_item_and_order(self):
        rows = plan(self.suite, 'ice-kit', 123)
        targets = {row['id']: row for row in rows if 'supplyTarget' in row}
        self.assertEqual(len(targets), sum('supplyTarget' in row for row in rows))
        for item in self.suite['itemFallbacks']:
            if item['cohort'] != 'ice-kit':
                continue
            earlier = []
            for source in item['sources']:
                with self.subTest(case=source['case']):
                    row = targets.pop(source['case'])
                    fixture = row['fixture']
                    self.assertEqual(row['supplyTarget'], dict(id=item['itemId'],
                                     count=item['count'], source=source['id']))
                    self.assertEqual(fixture['itemId'], item['itemId'])
                    self.assertEqual(fixture['source'], source['id'])
                    self.assertEqual(fixture['force'], source['id'])
                    self.assertTrue(fixture['disableEarlier'])
                    self.assertFalse(fixture['unproven'])
                    if fixture['group'] == 'tool':
                        self.assertEqual(fixture['earlier'], earlier)
                earlier.append(source['id'])
        self.assertFalse(targets)

    def test_each_starting_save_matches_the_entry_stage(self):
        for cohort, stage in [('ice-kit', 1), ('accept--ice-kit', 0)]:
            for row in plan(self.suite, cohort, 123):
                with self.subTest(cohort=cohort, case=row['id']):
                    config = self.adapter.seed_config(row)
                    self.assertEqual(config['varps'].get(188, 0), stage)
