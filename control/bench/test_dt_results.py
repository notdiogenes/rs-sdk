import copy
import json
from pathlib import Path
import runpy
import unittest

HERE = Path(__file__).resolve().parent
VERIFY = runpy.run_path(str(HERE / 'dt-results.py'))['verify']


class EmptyResultTests(unittest.TestCase):
    def setUp(self):
        self.quest = 'waterfall-quest'
        self.receipt = json.loads((HERE / 'evidence/dt/empty/waterfall-quest-shared.json').read_text())

    def test_known_saved_result(self):
        self.assertEqual(VERIFY(self.quest, self.receipt)[1], 1)

    def test_false_positives(self):
        for section, field, value in [
            ('fixture', 'bank', [{'id': 995, 'count': 3}]),
            ('fixture', 'inventory', [{'id': 954, 'count': 1}]),
            ('fixture', 'equipment', [{'id': 1424, 'count': 1}]),
            ('fixture', 'varps', {'65': 4}),
            ('fixture', 'skills', {**self.receipt['fixture']['skills'], 'Prayer': 43}),
            ('initial', 'journal', 'in-progress'),
            ('finish', 'modal', True),
            ('reload', 'journal', 'in-progress'),
            ('reload', 'points', 0),
            ('reload', 'rewards', {}),
            (None, 'status', 'FAIL'),
            (None, 'freshGatePasses', 1),
            (None, 'auditSha256', ''),
        ]:
            with self.subTest(section=section, field=field):
                changed = copy.deepcopy(self.receipt)
                (changed[section] if section else changed)[field] = value
                with self.assertRaises(ValueError):
                    VERIFY(self.quest, changed)

    def test_prerequisite_reward_requires_a_saved_journal(self):
        quest = 'priest-in-peril'
        receipt = json.loads((HERE / 'evidence/dt/empty/priest-in-peril-shared.json').read_text())
        self.assertEqual(VERIFY(quest, receipt)[1], 2)
        receipt['reload']['runeMysteries'] = 'not-started'
        with self.assertRaises(ValueError):
            VERIFY(quest, receipt)


if __name__ == '__main__':
    unittest.main()
