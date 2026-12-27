"""Offline fixture and rejection tests. No engine or credit."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'script-project'))
from main import load_adapter, verify_outcome
from suite import load_suite, plan

adapter = load_adapter(HERE / 'adapter.py')
manifest = load_suite(HERE / 'suite.json')


def sample(stage, name):
    case, = plan(manifest, stage, 228, only=name)
    cfg = adapter.seed_config(case)
    _, item, shop, _, threshold = adapter.STAGES[stage]
    rows = [dict(name='death-plateau-equipment-room', journalStage=4 if stage == 'ale' else 5)]
    bag = adapter.dt.counts(cfg['inventory'])
    if target := case.get('supplyTarget'):
        rows.append(dict(name='quest-bank-withdrawals', supplies=[target]))
    if name == 'buy':
        rows.extend([dict(name='supply-shop-stock', source=shop, itemId=item, requested=1,
                          stock=10, price=3, coins=bag[995]),
                     dict(name='supply-shop-purchase', source=shop, itemId=item, requested=1,
                          before=0, quantity=1, acquired=1, coinsSpent=3, state=dict(tick=12)),
                     dict(name='requirement-satisfied', source=shop, itemId=item, carried=1)])
        bag[item] = 1
        bag[995] -= 3
    elif name == 'earn':
        rows.extend([dict(name='quest-coin-pickpocket', target=threshold, source='citizens', before=threshold-1,
                          after=threshold+2, state=dict(tick=13)),
                     dict(name='requirement-satisfied', target=threshold, itemId=995,
                          source='citizens', carried=threshold+2)])
        bag[995] += 3
    elif name.endswith('-bank'):
        rows.append(dict(name='bankWithdraw', before=dict(tick=15), outcome='dispatched',
                         parameters=dict(slot=0, amount=1)))
        bag.update(adapter.dt.counts(cfg['bank']))

    def mark(position, tick):
        return dict(name='plateau-' + position + '-harold', stage=stage, tick=tick, tile=[2905, 3541, 1],
                    lifeId=1, hp=99, journal='in-progress', points=0,
                    inventory=[dict(id=i, count=n) for i, n in bag.items()])
    rows.append(mark('before', 20))
    rows.append(dict(name='talkToNpc', target=dict(name='Harold'), outcome='dispatched'))
    del bag[item]
    if stage == 'ale':
        rows.append(dict(name='death-plateau-equipment-room', journalStage=5))
    else:
        rows.append(dict(name='death-plateau-premade-served', item=2028))
    rows.append(mark('after', 30))
    initial = {'player': {'lifeId': 1}}
    live = dict(player=dict(worldX=2905, worldZ=3541, level=1), inventory=rows[-1]['inventory'])
    return case, rows, initial, live


class HaroldPlan(unittest.TestCase):
    def test_all_ten_plans_and_receipt_shapes(self):
        for stage in ('ale', 'special'):
            for name in ('clean', 'drink-bank', 'buy', 'coin-bank', 'earn'):
                with self.subTest(stage=stage, name=name):
                    case, rows, initial, live = sample(stage, name)
                    cfg = adapter.seed_config(case)
                    self.assertEqual(cfg['varps'], {314: 40 if stage == 'ale' else 50, 315: 8, 316: 51200})
                    pack = adapter.dt.counts(cfg['inventory'])
                    if name in ('coin-bank', 'earn'):
                        self.assertEqual(pack[995], 100 if stage == 'ale' else 999)
                    if stage == 'ale':
                        self.assertEqual(pack[2028], 1)
                    result = adapter.observe(case, rows, initial, live)
                    result['checks']['clock'] = {'test': True}
                    verify_outcome(result, case)

    def test_duplicate_sale_and_incorrect_debit(self):
        case, rows, initial, live = sample('special', 'buy')
        sale = next(e for e in rows if e['name'] == 'supply-shop-purchase')
        sale['coinsSpent'] += 1
        with self.assertRaisesRegex(ValueError, 'payment'):
            adapter.observe(case, rows, initial, live)
        rows.insert(3, sale)
        with self.assertRaisesRegex(ValueError, 'repeated acquisition'):
            adapter.observe(case, rows, initial, live)

    def test_no_coin_gain(self):
        case, rows, initial, live = sample('special', 'earn')
        rows[2]['after'] = 999
        with self.assertRaisesRegex(ValueError, 'citizen earnings'):
            adapter.observe(case, rows, initial, live)

    def test_bank_must_be_checked_before_purchase(self):
        case, rows, initial, live = sample('ale', 'buy')
        rows.insert(4, rows.pop(1))
        with self.assertRaisesRegex(ValueError, 'before bank check'):
            adapter.observe(case, rows, initial, live)

    def test_no_duplicate_or_early_wager(self):
        case, rows, initial, live = sample('special', 'coin-bank')
        rows.append(dict(name='death-plateau-wager-submitted'))
        with self.assertRaisesRegex(ValueError, 'wager'):
            adapter.observe(case, rows, initial, live)

    def test_ale_must_preserve_special(self):
        case, rows, initial, live = sample('ale', 'drink-bank')
        rows[-1]['inventory'] = [i for i in rows[-1]['inventory'] if i['id'] != 2028]
        with self.assertRaisesRegex(ValueError, 'one drink debit'):
            adapter.observe(case, rows, initial, live)

    def test_saved_drunk_bit_required_for_special(self):
        case, rows, _, live = sample('special', 'clean')
        live.update(inGame=True, modalOpen=False, dialog={'isOpen': False}, questPoints=0,
                    questJournal={'8438': 'in-progress'}, equipment=[])
        live['player'].update(isDead=False, hp=99)
        saved = adapter.seed_config(case)['varps']
        game = type('Game', (), {'directory': HERE})()
        with patch.object(adapter.chain, 'saved_progress', return_value=saved):
            with self.assertRaisesRegex(ValueError, 'drink flag'):
                adapter.verify_reload(game, case, live, live)

    def test_all_qualification_remains_pending(self):
        for group in manifest['cohorts']:
            with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
                plan(manifest, group, 228)


if __name__ == '__main__':
    unittest.main()
