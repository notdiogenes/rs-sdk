"""Keep the Heroes source tables current and protect historical evidence."""
from copy import deepcopy
import json
import re
import unittest
from unittest.mock import patch

import item_fallbacks as items


class ItemTableTests(unittest.TestCase):
    def test_source_tables_and_links_match_manifest(self):
        project = items.PROJECT
        spec = json.loads((project / 'suite.json').read_text())
        text = (project / 'item-fallbacks.md').read_text()
        self.assertEqual(text, items.render(spec, text, project.parents[3]))
        self.assertEqual(len(re.findall(r'^\| \d+ \|', text, re.M)),
                         sum(len(r['sources']) for r in spec['itemFallbacks']))
        titles = {line[3:] for line in text.splitlines() if line.startswith('## ')}
        for row in spec['itemFallbacks']:
            title = f"{row['cohort']} {row['itemId']}"
            self.assertIn(title, titles)
            self.assertIn('](#' + title.replace(' ', '-') + ')', text)
        for link in re.findall(r'\]\(([^)]+)\)', text):
            path = link.partition('#')[0]
            if path and '://' not in path:
                self.assertTrue((project / path).is_file(), link)

    def example(self):
        row = dict(cohort='ice-kit', itemId=1265, item='Bronze pickaxe', count=1,
                   resolver='ensureUsablePickaxe', limits='Existing tool', handoff='J1',
                   sources=[dict(id=s, case='i1265-' + s, requires='One tool', fault='No other tool')
                            for s in ('pack', 'bank')])
        pair = dict(deepcopy(row), cohort='accept--ice-kit')
        spec = dict(itemFallbacks=[row, pair])
        text = items.render(spec, items.START + items.END, items.PROJECT)
        result = '[Recorded attempt](evidence/example.json)'
        return spec, text.replace('No matching run |', result + ' |', 1), result

    def test_setup_is_recomputed_per_cohort_without_losing_evidence(self):
        spec, text, result = self.example()
        spec['cohorts'] = {}
        old = 'Earlier probe · [old](evidence/old.json)'
        text = text.replace('No matching run |', old + ' |', 1).replace('No matching run |', 'Pending |')
        with patch.object(items, 'missing_sources', return_value={('ice-kit', 'i1265-bank')}):
            new = items.render(spec, text, items.PROJECT)
            self.assertIn('i1265-bank | Needs setup · ' + old, new)
            self.assertIn('i1265-bank | No matching run |', new)
            self.assertEqual(items.render(spec, new, items.PROJECT), new)
        with patch.object(items, 'missing_sources', return_value=set()):
            ready = items.render(spec, new, items.PROJECT)
            self.assertIn('i1265-bank | No matching run · ' + old, ready)
            self.assertNotIn('Needs setup', ready)
            self.assertEqual(set(items.statuses(ready).values()), {old, result})

    def test_duplicate_case_names_do_not_transfer_history(self):
        spec, text, result = self.example()
        spec['itemFallbacks'][0]['sources'].reverse()
        new = items.render(spec, text, items.PROJECT)
        self.assertEqual(items.statuses(new), {('ice-kit', 1265, 1, 'pack', 'i1265-pack'): result})
        self.assertIn('| 2 | pack | One tool | No other tool | i1265-pack | ' + result, new)
        self.assertEqual(items.render(spec, new, items.PROJECT), new)

    def test_retired_or_changed_requirements_need_history_preserved_first(self):
        for change in ('remove', 'count', 'source', 'case'):
            with self.subTest(change=change):
                spec, text, _ = self.example()
                item = spec['itemFallbacks'][0]
                if change == 'remove':
                    item['sources'].pop(0)
                elif change == 'count':
                    item['count'] = 2
                else:
                    item['sources'][0]['id' if change == 'source' else 'case'] = 'changed'
                with self.assertRaisesRegex(ValueError, 'retired results'):
                    items.render(spec, text, items.PROJECT)
