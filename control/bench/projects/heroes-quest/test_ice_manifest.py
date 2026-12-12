"""Check the generated ice-kit fixtures against the ordered supply declarations."""
from copy import deepcopy
from pathlib import Path
import json
import sys
import unittest
from unittest.mock import Mock, patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import load_adapter, verify_outcome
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

    def test_binding_coin_options_preserves_the_replay_seeds(self):
        original = json.loads((PROJECT / 'suite.json').read_text())
        coin_ids = set()
        for case in original['cohorts']['ice-kit']['cases']:
            fixture = case.get('fixture', {})
            if fixture.get('group') == 'coins':
                del fixture['pickaxeOptions']
                coin_ids.add(case['id'])
        self.assertEqual(len(coin_ids), 16)
        before = plan(original, 'ice-kit', 151090084698025)
        after = plan(self.suite, 'ice-kit', 151090084698025)
        self.assertEqual([(c['id'], c['seed']) for c in before], [(c['id'], c['seed']) for c in after])
        self.assertEqual({a['id'] for a, b in zip(before, after) if a != b}, coin_ids)

    def test_coin_probe_uses_the_routes_recorded_in_its_fixture(self):
        bench = self.adapter.ice_bench
        expected = bench.pickaxe_cases.pickaxe_for_bob(self.suite)
        coins = [row for row in plan(self.suite, 'ice-kit', 123) if row['fixture']['group'] == 'coins']
        self.assertTrue(coins)
        for row in coins:
            self.assertEqual(row['fixture']['pickaxeOptions'], expected, row['id'])

        # A different route inventory must regenerate the options, even from an existing fixture.
        changed = json.loads((PROJECT / 'suite.json').read_text())
        bronze = next(r for r in changed['itemFallbacks'] if r['cohort'] == 'ice-kit' and r['itemId'] == 1265)
        bronze['sources'] = [s for s in bronze['sources'] if s['id'] != 'bank']
        updated = bench.pickaxe_cases.pickaxe_for_bob(changed)
        self.assertNotEqual(updated, expected)
        generated = {c['id']: c['fixture'] for c in bench.meal_cases.meal_cases(changed)}
        for row in coins:
            self.assertEqual(generated[row['id']]['pickaxeOptions'], updated, row['id'])

        # Stop at dispatch, before a world or controller is launched.
        row = next(c for c in coins if c['id'] == 'i995-inventory')
        case = dict(row, fixture=generated[row['id']])
        data = bench.seed(case)
        before = dict(tile=[data['position'][k] for k in ('x', 'z', 'level')], worn=[])
        initial = dict(inventory=data['inventory'] + [dict(id=995, count=data['coins'])])
        game = Mock()
        game.start_script.side_effect = StopIteration
        with patch.object(bench, 'inspect', return_value=before), self.assertRaises(StopIteration):
            bench.exercise(game, case, initial)
        launch = game.start_script.call_args.kwargs
        self.assertEqual(json.loads(launch['env']['RS_HEROES_PICKAXE_OPTIONS']), updated)
        self.assertIn(PROJECT / 'pickaxe-probe.ts', launch['preload'])

    def test_each_starting_save_matches_the_entry_stage(self):
        for cohort, stage in [('ice-kit', 1), ('accept--ice-kit', 0)]:
            for row in plan(self.suite, cohort, 123):
                with self.subTest(cohort=cohort, case=row['id']):
                    config = self.adapter.seed_config(row)
                    self.assertEqual(config['varps'].get(188, 0), stage)

class OwnedIceKitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.adapter = load_adapter(PROJECT / 'adapter.py')
        cls.bench = cls.adapter.ice_bench
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.paired = plan(cls.suite, 'accept--ice-kit', 193)
        cls.single = plan(cls.suite, 'ice-kit', 193)
        cls.targets = {(row['supplyTarget']['id'], row['supplyTarget']['source']): row
                       for row in cls.single + cls.paired
                       if row['fixture']['group'] == 'core' and 'supplyTarget' in row}

    def test_rebuild_preserves_ice_kit_sources_and_replay_seeds(self):
        import ice_cases
        rebuilt = json.loads(json.dumps(ice_cases.build(deepcopy(self.suite))))
        self.assertEqual(rebuilt, self.suite)
        self.assertEqual(plan(rebuilt, 'ice-kit', 193), self.single)
        self.assertEqual(plan(rebuilt, 'accept--ice-kit', 193), self.paired)
        for row in self.paired:
            seed = self.adapter.seed_config(row)
            self.assertEqual(seed['varps'][188], 0)
            for location in ('inventory', 'bank', 'equipment'):
                self.assertFalse({1583, 1584, 2149} & {i['id'] for i in seed[location]}, row['id'])

    def test_each_tool_is_alone_in_the_declared_location(self):
        items = (*self.bench.PICKS, 1580, 1583)
        expected = {(item, source) for item in items for source in ('pack', 'worn', 'bank')
                    if (item, source) != (1583, 'worn')}
        self.assertEqual(set(self.targets), expected)
        for (item, source), case in self.targets.items():
            with self.subTest(item=item, source=source):
                data = self.adapter.seed_config(case)
                self.assertEqual(data['varps'][188], int(item == 1583))
                self.assertEqual(case['fixture']['itemId'], item)
                self.assertEqual(case['fixture']['source'], source)
                for origin, field in [('pack', 'inventory'), ('worn', 'equipment'), ('bank', 'bank')]:
                    stock = self.bench.inventory(data[field])
                    self.assertEqual(stock[item], int(origin == source))
                    if item in self.bench.PICKS:
                        self.assertEqual(sum(stock[i] for i in items), stock[item])
                if item in self.bench.PICKS:
                    self.assertEqual(sum(i['count'] for i in data['inventory'] if i['id'] in self.bench.FOOD), 8)
                if source == 'worn':
                    self.assertEqual(data['equipment'][0]['slot'], 9 if item == 1580 else 3)

    def example(self, item, source):
        case = deepcopy(self.targets[item, source])
        cfg = self.adapter.seed_config(case)
        pair = case['steps'][0] == 'accept'
        journal = {str(id): 'complete' for id in (7345, 7367, 7368, 7383)}
        journal['7363'] = 'not-started' if pair else 'in-progress'
        initial = dict(inGame=True, tick=1, player=dict(worldX=2904, worldZ=3510, level=0, hp=70,
                       maxHp=70, lifeId=3, isDead=False), inventory=cfg['inventory'], equipment=cfg['equipment'],
                       questJournal=journal, questPoints=55, modalInterface=-1, dialog=dict(isOpen=False),
                       prayers=dict(prayerPoints=43, prayerLevel=43), skills=[dict(name='Mining', level=50)])
        live = deepcopy(initial)
        live['tick'] = 90
        live['questJournal']['7363'] = 'in-progress'
        events = [dict(name='heroes-preflight-result', step='eligible' if pair else 'resume', tick=2, questPoints=55)]
        if pair:
            events.extend(dict(name='clickDialogOption', option=choice, before=dict(tick=tick))
                          for tick, choice in [(3, "I'm a hero, may I apply to join?"),
                                               (4, "I'll start looking for all those things then.")])
        events.append(dict(name='heroes-accepted', journal='in-progress', tick=5, objectives=['feather', 'eel', 'band']))
        pick = item in self.bench.PICKS
        if source == 'bank':
            live['inventory'].extend(cfg['bank'])
            if not pick:
                events.append(dict(name='heroes-ice-bank', requested=item, stock=cfg['bank'], tick=7))
            events.append(dict(name='bankWithdraw', outcome='dispatched', parameters=dict(amount=1),
                               before=dict(tick=8), after=dict(tick=9)))
            events.append(dict(name='quest-bank-loadout', outcome='complete', supplies=[dict(id=item, count=1, carried=1)]))
            if pick:
                events.append(dict(name='requirement-source-outcome', goal='pickaxe', source='bank', itemId=item,
                                   requested=1, acquired=1, before=0, after=1, remaining=0, outcome='complete',
                                   state=dict(tick=7), resultState=dict(tick=10)))
        if pick:
            live['player'].update(worldX=2837, worldZ=3517)
            events.append(dict(name='requirement-satisfied', goal='pickaxe', source=source, itemId=item, target=1,
                               tick=11, carried=int(source != 'worn'), equipped=source == 'worn'))
        events.append(dict(name='heroes-ice-kit-ready', tick=89, source=source, itemId=item, lifeId=3,
                           next=case['fixture']['next'], pickaxe=item if pick else None, prayer=43,
                           position=dict(x=live['player']['worldX'], z=live['player']['worldZ'], level=0),
                           freeSlots=28-len(live['inventory']), meals=8 if pick else 0))
        return case, initial, live, events

    def exercise(self, case, initial, live, events):
        game = Mock(directory=PROJECT)
        game.start_script.return_value.wait.return_value = 0
        game.state.return_value = live
        with patch.object(self.bench, 'records', return_value=events):
            result = self.adapter.exercise(game, case, initial)
        verify_outcome(result, case)
        return result

    def test_sources_need_observed_handoffs_and_confirmed_withdrawals(self):
        for (item, source), row in self.targets.items():
            with self.subTest(item=item, source=source):
                result = self.exercise(*self.example(item, source))
                evidence = result['checks']['source-' + source]
                self.assertEqual(evidence['tick'], 11 if item in self.bench.PICKS else 89)
                self.assertEqual('withdrawal' in evidence, source == 'bank')
                self.assertEqual([h['step'] for h in result['handoffs']], row['steps'])

    def test_reject_wrong_origin_stale_receipts_and_unconfirmed_gains(self):
        for event, update in [
            ('bankWithdraw', dict(parameters=dict(amount=2))),
            ('bankWithdraw', dict(outcome='rejected')),
            ('bankWithdraw', dict(before=dict(tick=4))),
            ('quest-bank-loadout', dict(supplies=[dict(id=1275, count=1, carried=1)])),
            ('requirement-source-outcome', dict(acquired=0)),
            ('requirement-source-outcome', dict(resultState=dict(tick=8))),
            ('requirement-satisfied', dict(source='pack')),
            ('requirement-satisfied', dict(itemId=1275)),
            ('requirement-satisfied', dict(tick=4)),
            ('requirement-satisfied', dict(equipped=True)),
        ]:
            with self.subTest(event=event, update=update):
                case, initial, live, events = self.example(1265, 'bank')
                next(e for e in events if e['name'] == event).update(update)
                with self.assertRaises((AssertionError, ValueError)):
                    self.exercise(case, initial, live, events)

    def test_reject_extra_tool_wrong_slot_and_missing_feather_stock(self):
        case, initial, live, events = self.example(1265, 'pack')
        case['fixture']['bank'].append(1275)
        with self.assertRaises(AssertionError):
            self.exercise(case, initial, live, events)
        case, initial, live, events = self.example(1267, 'worn')
        initial['equipment'][0]['slot'] = case['fixture']['worn'][0][0] = 9
        with self.assertRaises(AssertionError):
            self.exercise(case, initial, live, events)
        case, initial, live, events = self.example(1583, 'bank')
        next(e for e in events if e['name'] == 'heroes-ice-bank')['stock'] = []
        with self.assertRaises(AssertionError):
            self.exercise(case, initial, live, events)
