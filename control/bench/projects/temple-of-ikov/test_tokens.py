"""The Ikov source checks must satisfy the real I02 receipt contract."""
import json
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
adapter = runpy.run_path(str(HERE / 'adapter.py'))
from main import verify_outcome
from suite import plan


class TokenEvidence(unittest.TestCase):
    def check(self, name, rows):
        step = 'staff' if name == 'bank-staff' else 'armadyl'
        case, = plan(json.loads((HERE / 'suite.json').read_text()), step, 216, only=name)
        checks = dict(entry=True, clock=True, observed=True)
        faults = {}
        with patch.object(adapter['native'], 'verify', return_value={'unit': 'source only'}):
            adapter['restored_tokens'](None, rows, case, checks, faults)
        verify_outcome(dict(outcome='pass', checks=checks, faults=faults,
                            handoffs=[dict(step=step, tick=90, evidence=True)]), case)
        return faults['I02']['tick'], checks['required-items']['counts']

    def test_bank_tokens(self):
        for name, token in [('staff', 84), ('lucien', 86), ('armadyl', 87)]:
            rows = [dict(name='ikov-journal-item', id=token, tick=12, banked=1, held=1, restored=True)]
            self.assertEqual(self.check('bank-' + name, rows), (12, [1]))
            rows[0]['held'] = 0
            with self.assertRaisesRegex(ValueError, 'one journal item'):
                self.check('bank-' + name, rows)

    def test_quest_pendants(self):
        def replacement(tick):
            return [dict(name='quest-resumed'),
                    dict(name='ikov-journal-item', id=token, tick=tick, banked=0, held=0, restored=False),
                    dict(name='ikov-talk', id=npc, success=True),
                    dict(name='ikov-pendant-received', id=token, tick=tick + 1, held=1)]

        for name, token, npc in [('lucien', 86, 273), ('armadyl', 87, 274), ('armadyl', 87, 275)]:
            rows = replacement(13) + replacement(21)
            self.assertEqual(self.check('loss-' + name, rows), (22, [1, 1]))
            with self.assertRaisesRegex(ValueError, 'dialogue count'):
                self.check('loss-' + name, rows + [rows[-2]])
