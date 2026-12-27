"""Offline report contract checks. Run after integrating the primary plan."""
import os
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get('PLATEAU_TEST_PROJECT', HERE.parent)).resolve()
sys.path[:0] = [str(HERE.parents[2] / 'script-project'), str(HERE.parents[2])]
import main
import suite

project = main.load_adapter(ROOT / 'adapter.py')
adapter = project.report_checks
SPEC = suite.load_suite(ROOT / 'suite.json')


def cases(name):
    return suite.plan(SPEC, 'report', 228, only=name)


def action(name, tick, **fields):
    return dict(kind='action', name=name, before=dict(tick=tick), outcome='dispatched', **fields)


def contact(target, tick):
    return action('talkToNpc', tick, target=dict(id=target))


def debit(item, tick, combo=0):
    return dict(name='report-debit', id=item, previous=tick - 1, tick=tick, journal='in-progress',
                points=0, map=0, combination=combo, withheld=False)


def mixed():
    return [dict(name='quest-journal-read', component=8438, status='in-progress', checkpoints=['route','door']),
            contact(1060, 9), dict(name='quest-bank-loadout', outcome='needed', requiredSlots=2,
                                   missing=[dict(id=3104), dict(id=3102)]),
            dict(name='quest-bank-withdrawals', bank=[2809, 3441], supplies=[dict(id=3104), dict(id=3102)]),
            dict(name='report-bank-slot', id=3104, slot=0, count=1, amount=1, open=True, notes=False, tick=245),
            action('bankWithdraw', 245, parameters=dict(slot=0, amount=1)),
            dict(name='death-plateau-document', source='bank', itemId=3104, tick=250, carried=1, outcome='recovered'),
            contact(1078, 490),
            dict(name='death-plateau-document', source='Harold', itemId=3102, tick=510, carried=1, outcome='recovered'),
            contact(1060, 533), debit(3104, 540, 1), debit(3102, 547)]


class ReportTest(unittest.TestCase):
    def test_plan_and_exact_checkpoint(self):
        with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
            suite.plan(SPEC, 'report', 228)
        for c in SPEC['cohorts']['report']['cases']:
            for case in cases(c['id']):
                cfg = project.seed_config(case)
                self.assertEqual(case['steps'], ['report'])
                self.assertEqual(cfg['varps'][314], 70)
                self.assertEqual(cfg['varps'][315], 8)
                self.assertEqual(cfg['varps'][316] & ~(3 << 26), project.chain.AFTER_WAGER)
        full, = cases('capacity-full-report')
        self.assertEqual(len(project.seed_config(full)['inventory']), 28)
        self.assertIs(project.capacity_adapter(full), project.report_capacity)
        for name in ('bank-map', 'bank-combination', 'replace-map', 'replace-combination'):
            row, = cases(name)
            self.assertEqual(project.seed_config(row), adapter.seed_config(row))
            self.assertNotIn(row['supplyTarget']['id'], adapter.dt.counts(project.seed_config(row)['inventory']))

    def test_slot_thresholds_and_blocks(self):
        for required, name in ((1, 'stored-map-after-combination'), (2, 'both-stored')):
            entries = cases(name)
            self.assertEqual(sorted(int(c['values']['free']) for c in entries), list(range(required + 2)))
            for row in entries:
                free = int(row['values']['free'])
                self.assertEqual(len(project.seed_config(row)['inventory']), 28 - free)
                stores, released = adapter.expected(row)
                self.assertEqual(len(released), max(0, required - free))
                self.assertEqual(stores[2], adapter.dt.counts(released))
                self.assertEqual(stores[0][3097], 1)
                records = []
                for i, item in enumerate(released):
                    records.extend([action('bankDeposit', 8, parameters=dict(slot=27-free-i, amount=item['count'])),
                                    dict(name='quest-bank-space-release', item=item, requiredSlots=required,
                                         before=free+i, freeSlots=free+i+1)])
                adapter.capacity(records, row)
                if released:
                    with self.assertRaises(ValueError):
                        adapter.capacity(records[:-1], row)
        for name in ('protected-one', 'protected-two'):
            blocked, = cases(name)
            self.assertEqual(blocked['outcome'], 'block')
            self.assertEqual(len(project.seed_config(blocked)['inventory']), 28)

    def test_mixed_recovery(self):
        row, = cases('stored-map-lost-combination')
        result = adapter.verify_requests(mixed(), row)
        self.assertEqual(result['contacts'], [1060, 1078, 1060])
        for i, change in [(4, dict(notes=True)), (5, dict(outcome='rejected')),
                          (7, dict(target=dict(id=1071))), (8, dict(source='bank'))]:
            rows = mixed()
            rows[i].update(change)
            with self.assertRaises(ValueError):
                adapter.verify_requests(rows, row)

    def test_delivery_bits_and_no_repeated_debit(self):
        for name, item, bit in (('map-only', 3104, 27), ('combination-only', 3102, 26)):
            row, = cases(name)
            self.assertEqual(project.seed_config(row)['varps'][316], project.chain.AFTER_WAGER | 1 << bit)
            adapter.debit_proof([debit(item, 19)], row)
            with self.assertRaises(ValueError):
                adapter.debit_proof([debit(item, 19), debit(item, 25)], row)
            with self.assertRaises(ValueError):
                adapter.debit_proof(mixed(), row)
        for name in ('withhold-map','withhold-combination','withhold-award'):
            row, = cases(name)
            self.assertIn('R01', row['scenarios'])
            with self.assertRaisesRegex(ValueError, 'after checkpoint'):
                adapter.restart(None, None, row['fixture']['hold'], [dict(name='quest-journal-complete')])

    def test_ordinary_controller_outcome(self):
        row, = cases('stored-map-lost-combination')
        initial = dict(skills=[dict(name='Attack', experience=1)])
        state = dict(inGame=True, player=dict(worldX=2895, worldZ=3528, level=0, hp=99, isDead=False),
                     questJournal={'8438': 'complete'}, questPoints=1, dialog=dict(isOpen=False),
                     modalOpen=False, inventory=adapter.dt.items(3097), equipment=[],
                     skills=[dict(name='Attack', experience=75001)], tick=560)
        game = SimpleNamespace(directory=ROOT, state=lambda: state)
        cfg = project.seed_config(row)
        with patch.object(adapter.dt, 'check_entry'), patch.object(adapter.dt_terminal, 'clock', return_value=True), \
                patch.object(adapter.chain, 'saved_progress', return_value=cfg['varps']), \
                patch.object(adapter, 'invoke', side_effect=lambda *args: mixed()) as invoke:
            result = project.exercise(game, row, initial)
            main.verify_outcome(result, row)
            self.assertEqual(invoke.call_count, 1)
            state['skills'][0]['experience'] += 1
            with self.assertRaisesRegex(ValueError, 'Wrong reward'):
                project.exercise(game, row, initial)

    def test_cleared_flags_required_on_both_saves(self):
        case, = cases('capacity-full-report')
        cfg = project.seed_config(case)
        game = SimpleNamespace(directory=ROOT)
        for final, first in ((adapter.DONE, cfg['varps']), (adapter.DONE, adapter.DONE)):
            proof = {'saved-checkpoint': {}}
            with patch.object(adapter.chain, 'saved_progress', side_effect=[cfg['varps'], final, first]):
                if first != adapter.DONE:
                    with self.assertRaises(ValueError):
                        adapter.verify_saves(game, case, proof)
                else:
                    adapter.verify_saves(game, case, proof)
                    self.assertEqual(proof['saved-checkpoint']['flags'], adapter.DONE)


if __name__ == '__main__':
    unittest.main()
