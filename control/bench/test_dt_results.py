import copy
import json
from pathlib import Path
import runpy
import unittest

HERE = Path(__file__).resolve().parent
CHECKS = runpy.run_path(str(HERE / 'dt-results.py'))
VERIFY = CHECKS['verify']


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

    def test_observed_empty_entry_and_plateau_reward(self):
        quest = 'death-plateau'
        receipt = json.loads((HERE / 'evidence/dt/empty/death-plateau-shared-recheck.json').read_text())
        receipt['initial']['observedEntry'] = dict(inventory={}, equipment={}, bank={}, liveInventory={},
            liveEquipment={}, hp=99, levels={**receipt['fixture']['skills'], 'Fishing': 1},
            tile=[2896, 3528, 0], initialSaveSha256='1' * 64)
        for state in ('finish', 'reload'):
            receipt[state]['rewards'] = {'3097': 1, '3104': 0, '3102': 0}
        self.assertEqual(VERIFY(quest, receipt)[1], 1)
        for field, value in [('bank', {'995': 1}), ('liveInventory', {'309': 1}),
                             ('levels', {**receipt['fixture']['skills'], 'Fishing': 20}), ('hp', 98)]:
            with self.subTest(field=field):
                bad = copy.deepcopy(receipt)
                bad['initial']['observedEntry'][field] = value
                with self.assertRaises(ValueError):
                    VERIFY(quest, bad)
        receipt['reload']['rewards']['3097'] = 2
        with self.assertRaises(ValueError):
            VERIFY(quest, receipt)

    def test_prerequisite_reward_requires_a_saved_journal(self):
        quest = 'priest-in-peril'
        receipt = json.loads((HERE / 'evidence/dt/empty/priest-in-peril-shared.json').read_text())
        self.assertEqual(VERIFY(quest, receipt)[1], 2)
        receipt['reload']['runeMysteries'] = 'not-started'
        with self.assertRaises(ValueError):
            VERIFY(quest, receipt)


class RepeatResultTests(unittest.TestCase):
    def test_completed_repeat(self):
        quest = 'waterfall-quest'
        receipt = json.loads((HERE / 'evidence/dt/repeat/candidate/waterfall-quest.json').read_text())
        # Test the validator independently of later SDK edits. The CLI
        # compares the actual recorded hashes against the working tree.
        receipt['inputs'] = CHECKS['REPEAT']['inputs'](quest)
        verify = CHECKS['verify_repeat']
        self.assertEqual(verify(quest, receipt)[1], 0)
        for section, field, value in [
            ('sourceReload', 'journal', 'in-progress'),
            ('before', 'points', 0),
            ('finish', 'hp', 0),
            ('finish', 'closed', False),
            ('reload', 'points', 2),
            ('reload', 'unchanged', False),
            ('inputs', 'control/tasks/quests/recover-life.ts', '0' * 64),
            (None, 'freshGatePasses', 1),
            (None, 'alreadyComplete', False),
            (None, 'sourceAuditSha256', '0' * 64),
        ]:
            with self.subTest(section=section, field=field):
                changed = copy.deepcopy(receipt)
                (changed[section] if section else changed)[field] = value
                with self.assertRaises(ValueError):
                    verify(quest, changed)


if __name__ == '__main__':
    unittest.main()
