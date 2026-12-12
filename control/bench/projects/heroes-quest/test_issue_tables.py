"""Regression tests for the Heroes compact issue registry and nonadjacent history."""
from collections import defaultdict
import unittest

import issue_tables as check


class IssueTableTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = check.load(check.PROJECT / 'suite.json')
        generated = check.issue_body(cls.spec).split('## Readiness', 1)[1]
        cls.archive = ('| `accept--eel-kit` | ⚪ Nonadjacent at J0 | pair | Eligible J0 | Historical proposal '
                       '| — | 0 | 0 | — | [reason](eel-sources.md#which-handoffs-are-adjacent) |')
        next_pair = '| `ice-kit--rockslide` |'
        generated = generated.replace(next_pair, cls.archive + '\n' + next_pair, 1)
        items = cls.spec['itemFallbacks']
        grouped = defaultdict(list)
        for item in items:
            grouped[item['cohort']].append(item)
        cls.sources = sum(len(item['sources']) for item in items)
        solo = [k for k in grouped if '--' not in k]
        keys = [k for k in grouped if '--' in k]
        count = sum(len(item['sources']) for k in solo for item in grouped[k])
        header = (f"{len(items):,} item rows for {len({i['itemId'] for i in items})} IDs and {cls.sources:,} I02 cases. "
                  f"The {len(solo)} individual stages account for {count:,} cases and "
                  f"{len(keys)} pairs account for {cls.sources-count:,}.")
        cls.registry = [
            f"| {k} | {i['item']} | {i['itemId']} × {i['count']} | {len(i['sources'])} | 🟡 Pending |"
            for k, group in grouped.items() for i in group
        ]
        cls.text = '\n'.join([check.ITEMS, '', header, '', '| ' + ' | '.join(check.ITEM_COLUMNS) + ' |',
                              '| --- | --- | --- | ---: | --- |', *cls.registry, '', '## Readiness', generated])

    def test_full_registry_allows_status_updates_and_repeated_ids_across_cohorts(self):
        updated = self.text.replace('`preflight` | 🟡 Pending', '`preflight` | 🟢 Local pass', 1)
        updated = updated.replace('0/10 | 0 | 0', '13/13 | 4 | 0', 1)
        result = check.validate(self.spec, updated)
        self.assertEqual(result['stages'], len(self.spec['checkpoints']))
        self.assertEqual(result['pairs'], sum(len(c['next']) for c in self.spec['checkpoints']))
        self.assertEqual(result['historical'], 1)
        self.assertEqual(result['items'], len(self.spec['itemFallbacks']))
        self.assertEqual(result['sources'], self.sources)

    def test_only_one_explicit_nonadjacent_history_row_without_credit(self):
        for entry in ('', self.archive + '\n' + self.archive,
                      self.archive.replace('Nonadjacent at J0', 'Pending'),
                      self.archive.replace('— | 0 | 0', '10/10 | 0 | 0')):
            with self.subTest(entry=entry), self.assertRaisesRegex(ValueError, 'accept--eel-kit'):
                check.validate(self.spec, self.text.replace(self.archive + '\n', entry + '\n' if entry else ''))

    def test_reject_missing_duplicate_or_reordered_stages_and_wrong_pair_handoff(self):
        a, b = [next(line for line in self.text.splitlines() if line.startswith(f'| `{name}` |'))
                for name in ('preflight', 'ice-kit')]
        pair = next(line for line in self.text.splitlines() if line.startswith('| `preflight--accept` |'))
        for change in (self.text.replace(a + '\n', ''), self.text.replace(a, a + '\n' + a),
                       self.text.replace(a + '\n' + b, b + '\n' + a),
                       self.text.replace(pair, pair.replace(' → ', ' ← ')),
                       self.text.replace(pair, pair.replace('| pair |', '| scene |')),
                       self.text.replace(pair, pair.replace('| 0/10 |', '| 0 |'))):
            with self.assertRaises(ValueError):
                check.validate(self.spec, change)

    def test_item_summary_order_quantity_and_source_counts_are_bound_to_cohorts(self):
        a, b = self.registry[:2]
        pair = next(line for line in self.registry if line.startswith('| accept--ice-kit | Bronze pickaxe |'))
        for change in (self.text.replace(a + '\n', ''), self.text.replace(a, b),
                       self.text.replace(a + '\n' + b, b + '\n' + a),
                       self.text.replace(pair, pair.replace('× 1', '× 2')),
                       self.text.replace(pair, pair.replace('| 3 |', '| 4 |')),
                       self.text.replace(f'{self.sources:,} I02 cases', '1 I02 cases')):
            with self.assertRaises(ValueError):
                check.validate(self.spec, change)

    def test_an_individual_source_cannot_fill_a_missing_paired_case(self):
        key = 'accept--ice-kit'
        single = self.spec['cohorts']['ice-kit']['cases']
        self.assertIn('i1265-pack', [r['id'] for r in single])
        group = self.spec['cohorts'][key]
        missing = dict(group, cases=[r for r in group['cases'] if r['id'] != 'i1265-pack'])
        invalid = dict(self.spec, cohorts={**self.spec['cohorts'], key: missing})
        with self.assertRaisesRegex(ValueError, 'missing local source case'):
            check.validate(invalid, self.text)

    def test_wrong_report_receipt_or_item_anchor_cannot_bind_to_a_pair(self):
        row = next(line for line in self.registry if line.startswith('| accept--ice-kit | Bronze pickaxe |'))
        stage = next(line for line in self.text.splitlines() if line.startswith('| `preflight` |'))
        for link in ('[pass](evidence/ice-kit-run.json)', '[source](item-fallbacks.md#ice-kit-1265)'):
            with self.subTest(link=link), self.assertRaisesRegex(ValueError, 'accept--ice-kit'):
                check.validate(self.spec, self.text.replace(row, row.replace('🟡 Pending', link)))
        for link in ('[report](stage-reports/preflight--accept.md)', '[replay][wrong]'):
            changed = self.text.replace(stage, stage.replace('— | —', '— | ' + link))
            with self.subTest(link=link), self.assertRaisesRegex(ValueError, 'preflight'):
                check.validate(self.spec, changed + '\n[wrong]: evidence/preflight--accept-other.json\n')
