"""Offline fixture and negative observer tests, never campaign evidence."""
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'script-project'))
from main import load_adapter, verify_outcome
from suite import load_suite, plan

PROJECT = load_suite(HERE / 'suite.json')
adapter = load_adapter(HERE / 'adapter.py')
from harold.test_harold import sample
import equipment
import stages


def selected(name):
    case, = plan(PROJECT, 'equipment', 228, only=name)
    return case


def fixture(name):
    case = selected(name)
    cfg = adapter.seed_config(case)
    entry, method = (case['fixture'][key] for key in ('entry', 'method'))
    initial = dict(inventory=cfg['inventory'], player={'lifeId': 1})
    purse = adapter.dt.counts(initial['inventory'])[995]
    rows = []

    def phase(step):
        rows.append(dict(name='death-plateau-equipment-room', journalStage=step))

    def contact(npc):
        rows.append(dict(name='talkToNpc', target=dict(name=npc), outcome='dispatched'))

    if entry in equipment.DRINKS:
        isolated, rows, _, live = sample(equipment.DRINKS[entry], method)
        assert equipment.bar.seed_config(isolated) == cfg
        purse = adapter.dt.counts(live['inventory'])[995]
    elif entry <= 30:
        if entry == 20:
            phase(2)
            contact('Harold')
        phase(3)
        contact('Eohric')
        phase(4)
        contact('Harold')
        phase(5)
    if entry <= 50:
        if entry != 50:
            contact('Harold')
            rows.append(dict(name='death-plateau-premade-served', item=2028))
        contact('Harold')
        bet = 1000 if entry == 50 else 101
        rows.extend([dict(name='death-plateau-wager-submitted', bet=bet, outcome='complete'),
                     dict(name='clickComponent', parameters=dict(componentId=8421), before=dict(modal=6675),
                          outcome='dispatched'),
                     dict(name='death-plateau-wager-result', bet=bet, iou=True, coinsChanged=100)])
        purse += 100
    if entry <= 55:
        phase(6)
    else:
        phase(7)
    if entry in equipment.PAPERS and method != 'clean':
        item = equipment.PAPERS[entry]
        bank = method == 'bank'
        request = dict(id=item, count=1)
        rows.append(dict(name='quest-bank-withdrawals', supplies=[request]))
        if bank:
            rows.append(dict(name='bankWithdraw', parameters=dict(slot=0, amount=1), outcome='dispatched'))
        rows.append(dict(name='quest-bank-loadout', outcome='complete' if bank else 'shortage',
                         supplies=[dict(request, carried=int(bank))]))
        if not bank:
            contact('Harold')
        if entry == 60:
            rows.append(dict(name='death-plateau-document', source='bank' if bank else 'Harold',
                             outcome='recovered', itemId=item, carried=1, tick=40))
    if entry <= 55:
        rows.append(dict(name='useInventoryItem', item=dict(id=3103, count=1), before=dict(tick=40),
                         parameters=dict(optionIndex=1), outcome='dispatched'))
        phase(7)
    for item, x, z in stages.STONES:
        rows.append(dict(name='useItemOnLoc', item=dict(id=item),
                         parameters=dict(x=x, z=z, locId=3677 if z == 3563 else 3676),
                         outcome='dispatched'))
    rows.append(dict(name='quest-journal-read', checkpoints=['door']))
    rows.append(dict(name='plateau-handoff', step='equipment', tick=90, player=[2896, 3564, 0], hp=99,
                     journal='in-progress', points=0, inventory=adapter.dt.items(3104, 3102, (995, purse))))
    return case, rows, initial


def run(case, rows, initial):
    game = Mock()
    game.start_script.return_value.wait.return_value = 86
    game.state.return_value = dict(player=dict(worldX=2896, worldZ=3564, level=0),
                                   inventory=rows[-1].get('inventory', []))
    with patch.object(adapter.dt, 'check_entry'), patch.object(adapter.dt, 'events', return_value=rows), \
            patch.object(adapter.dt_terminal, 'clock', return_value={'test': True}):
        outcome = adapter.exercise(game, case, initial)
    verify_outcome(outcome, case)
    game.start_script.assert_called_once()
    opts = game.start_script.call_args.kwargs
    if case['fixture']['entry'] in equipment.DRINKS:
        assert opts['env']['RS_BENCH_HAROLD_CONTINUE'] == '1'
        assert opts['preload'] == [HERE / 'harold/boundary.mjs']
    return outcome


class EquipmentPlan(unittest.TestCase):
    def test_all_starts_and_targets(self):
        expected = {'bank-ale': (1905, 'bank'), 'buy-ale': (1905, 'tostig'),
                    'bank-special': (2028, 'bank'), 'buy-special': (2028, 'blurberry-bar'),
                    'bank-coins': (995, 'bank'), 'earn-coins': (995, 'citizens'),
                    'bank-iou': (3103, 'bank'), 'replace-iou': (3103, 'harold'),
                    'bank-combination': (3102, 'bank'), 'replace-combination': (3102, 'harold')}
        controls = ['first-harold', 'second-eohric', 'clean-ale', 'clean-special', 'clean-iou']
        for name in [*controls, *expected]:
            with self.subTest(name=name):
                case, rows, initial = fixture(name)
                config = adapter.seed_config(case)
                entry = case['fixture']['entry']
                self.assertEqual(config['varps'], {314: entry, 315: 8,
                                                   316: 51200 if entry < 55 else equipment.chain.AFTER_WAGER})
                if name in expected:
                    item, source = expected[name]
                    count = 1000 if item == 995 else 1
                    self.assertEqual(case['supplyTarget'], dict(id=item, count=count, source=source))
                    self.assertEqual(adapter.dt.counts(initial['inventory'])[item], count - 1)
                    self.assertEqual(adapter.dt.counts(config['bank'])[item], int(source == 'bank'))
                result = run(case, rows, initial)
                self.assertEqual(result['handoffs'][0]['step'], 'equipment')
                self.assertEqual(result['handoffs'][0]['tick'], 90)

    def test_reject_intermediate_mark_wrong_payout_and_duplicates(self):
        for event in ('plateau-handoff', 'useItemOnLoc', 'death-plateau-wager-result',
                      'useInventoryItem', 'clickComponent'):
            case, rows, initial = fixture('buy-special')
            row = next(r for r in rows if r['name'] == event)
            if event == 'death-plateau-wager-result':
                row['coinsChanged'] = 0
            elif event in ('useInventoryItem', 'clickComponent'):
                rows.insert(rows.index(row), row.copy())
            else:
                rows.remove(row)
            with self.subTest(event=event), self.assertRaises(ValueError):
                run(case, rows, initial)

    def test_reject_wrong_document_source_and_replay(self):
        for name in ('replace-iou', 'bank-iou', 'replace-combination', 'bank-combination'):
            case, rows, initial = fixture(name)
            next(r for r in rows if r['name'] == 'quest-bank-loadout')['supplies'][0]['carried'] = 2
            with self.assertRaisesRegex(ValueError, 'paper bank check'):
                run(case, rows, initial)
        case, rows, initial = fixture('clean-iou')
        rows.insert(1, dict(name='death-plateau-wager-submitted'))
        with self.assertRaisesRegex(ValueError, 'Repeated drink or wager'):
            run(case, rows, initial)

    def test_checkpoint_requires_door_and_preserved_settled_rolls(self):
        case = selected('replace-iou')
        before = adapter.seed_config(case)['varps']
        after = {**before, 314: 70}
        for saved in (before, {**after, 316: before[316] + 1}):
            with patch.object(equipment.chain, 'saved_progress', side_effect=[before, saved]), \
                    self.assertRaises(ValueError):
                equipment.verify_saves(HERE, case)
        with patch.object(equipment.chain, 'saved_progress', side_effect=[before, after]):
            self.assertEqual(equipment.verify_saves(HERE, case)['checkpoint'], after)

    def test_pending_scenarios_keep_gate_closed(self):
        if None in PROJECT['cohorts']['equipment']['coverage'].values():
            with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
                plan(PROJECT, 'equipment', 228)


if __name__ == '__main__':
    unittest.main()
