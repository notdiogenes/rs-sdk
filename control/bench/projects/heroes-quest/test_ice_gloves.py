"""Reject fabricated gains, stale credit, a missed ladder and incomplete glove saves."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import load_adapter, verify_outcome
    from suite import plan
finally:
    sys.path.pop(0)

import ice_gloves_cases as manifest


class GloveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.adapter = load_adapter(PROJECT / 'adapter.py')
        cls.g = cls.adapter.ice_gloves
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.rows = {key: plan(cls.suite, key, 193) for key in manifest.COHORTS}

    def test_both_plans_repeat_and_isolate(self):
        self.assertEqual(manifest.build(deepcopy(self.suite)), self.suite)
        for index, (key, rows) in enumerate(self.rows.items()):
            self.assertEqual(rows, plan(self.suite, key, 193))
            self.assertEqual(len(rows), 16 if index else 20)
            self.assertEqual(len(rows), len({r['seed'] for r in rows}))
            self.assertEqual([r['id'] for r in rows if not r['scenarios']], ['clean'])
            self.assertEqual({r['values']['gang'] for r in rows}, {'phoenix', 'black-arm'})
            self.assertEqual({r['fixture']['slots'] for r in rows if 'I01' in r['scenarios']}, {0, 1, 2})
            sources = {r['fixture']['fault']: r['supplyTarget'] for r in rows if 'supplyTarget' in r}
            self.assertEqual(sources, {mode: dict(id=1580, count=1, source=source)
                                      for mode, source in [('rival', 'queen'), ('loss', 'queen-again')]})
            self.assertEqual(len([r for r in rows if r['outcome'] == 'block']), 0 if index else 3)
            for row in rows:
                f = row['fixture']
                data = self.adapter.seed_config(row)
                self.assertEqual(data['varps'][188], 1)
                self.assertEqual([data['position'][k] for k in ('x', 'z', 'level')], f['start'])
                self.assertEqual(row['reloadChecks'], ['saved-checkpoint'])
                self.assertTrue(all(i['id'] not in (1580, 1583) for k in ('equipment', 'inventory', 'bank') for i in data[k]))
                if 'slots' in f:
                    self.assertEqual(28-len(data['inventory']), f['slots'])
                if 'supplyTarget' in row:
                    self.assertFalse(data['bank'])
                    self.assertIn('source-' + f['source'], row['checks'])
                if row['outcome'] == 'pass':
                    self.assertIn('handoff-1', row['checks'])
                    self.assertEqual('handoff-2' in row['checks'], bool(index))
                else:
                    self.assertNotIn('supplyTarget', row)
                    self.assertEqual(row['checks'], ['blocked'])

    def test_stocked_and_empty_bank_loss(self):
        for rows in self.rows.values():
            losses = [r for r in rows if 'C01' in r['scenarios']]
            self.assertEqual(len(losses), 4)
            self.assertEqual({(r['fixture']['banked'], r['fixture']['skull']) for r in losses},
                             {(True, True), (True, False), (False, True), (False, False)})
            for row in losses:
                data, f = self.adapter.seed_config(row), row['fixture']
                self.assertEqual(bool(data['bank']), f['banked'])
                self.assertEqual(f['deaths'], 2 if f['banked'] and f['skull'] else 1)
                self.assertEqual(self.g.pack(data), {1275: 1, 379: 8})
                game = SimpleNamespace(case=row, account='sp000000001', directory=PROJECT)
                command, env = self.g.engine_probe(game, ['bun', 'src/app.ts'], {'LOGIN_SERVER': 'false'})
                self.assertEqual(command, ['bun', '--preload', PROJECT / 'gloves-engine.ts', 'src/app.ts'])
                self.assertEqual(env['COMBAT_AUDIT_MESSAGES'], '1')
                self.assertEqual(env['HEROES_DEATH_COUNT'], str(f['deaths']))

    def example(self, pair=False, *, delayed=False):
        g = self.g
        case = next(r for r in self.rows[manifest.COHORTS[int(pair)]] if r['id'] == 'clean')
        cfg = self.adapter.seed_config(case)
        x, z, _ = case['fixture']['start']
        journal = {k: 'complete' for k in ['7345', '7367', '7368', '7383']}
        journal['7363'] = 'in-progress'
        initial = dict(inGame=True, tick=1, player=dict(worldX=x, worldZ=z, level=0, hp=70,
                       maxHp=70, lifeId=3, isDead=False), questJournal=journal, questPoints=55,
                       inventory=cfg['inventory'], equipment=[], modalInterface=-1, dialog=dict(isOpen=False),
                       prayers=dict(prayerPoints=99, prayerLevel=99), skills=[dict(name='Mining', level=50)])
        live = deepcopy(initial)
        live['player'].update(worldX=2837, worldZ=3518)
        live['inventory'].append(dict(id=1580, count=1))
        live['tick'] = 260
        live['prayers']['prayerPoints'] = 82

        def frame(t, pos):
            return dict(tick=t, player=dict(x=pos[0], z=pos[1], plane=0, hp=70), questPoints=55,
                        journal=[['7363', 'in-progress']], inventory=deepcopy((live if t >= 145 else initial)['inventory']),
                        equipment=[], dialog=False, modal=-1)

        events = []
        def add(name, t=None, pos=g.lair.CAVERN, **fields):
            if t is not None:
                fields.update(tick=t, lifeId=3, state=frame(t, pos))
            events.append(dict(name=name, kind='check', **fields))

        def packet(name, t, pos, parameters, **fields):
            events.append(dict(name=name, kind='action', outcome='dispatched', before=frame(t, pos),
                               parameters=parameters, **fields))

        def ladder(step, t, returning):
            stand = g.lair.stand(step)
            packet('interactLoc', t, stand, dict(x=step['x'], z=step['z'], locId=step['id'], optionIndex=1))
            add('heroes-ice-lair-ladder', t, stand, success=True, ladder=step, returning=returning,
                stand=dict(x=stand[0], z=stand[1]), optionIndex=1)
            add('heroes-ice-lair-landing', t+3, g.lair.landing(step), ladder=step, returning=returning)

        read = dict(component=7363, status='in-progress', outcome='complete')
        add('heroes-preflight-result', 2, step='resume', questPoints=55, journal='in-progress')
        add('quest-journal-read', **read)
        add('heroes-accepted', 4, journal='in-progress')
        add('heroes-ice-lair-protection', protect=True, protected=True, prayer=99)
        if pair:
            for i, step in enumerate(g.lair.OUT):
                ladder(step, 10+8*i, False)
        stock = dict(pickaxe=1265, meals=8, prayer=97, protected=True)
        add('heroes-ice-lair-ready', 55, next='ice-gloves', mining=50, freeSlots=17, **stock)
        packet('interactNpc', 56, g.lair.CAVERN, dict(npcIndex=91, optionIndex=2), target=dict(id=795))
        add('heroes-ice-queen-attack', 56, index=91, npcId=795, success=True, **stock)
        target = dict(index=91, x=2866, z=9956)
        add('heroes-ice-queen-defeat', 140, npcId=795, **target, level=0, damage=104,
            attackTick=56, killTick=139, evidence='server_credit')
        loot = dict(**target, itemId=1580, before=0, source='queen')
        add('heroes-ice-gloves-drop', 141, **loot)
        packet('pickupItem', 142, g.lair.CAVERN, dict(itemId=1580, x=2866, z=9956))
        if delayed:
            add('heroes-ice-gloves-pickup', 143, after=0, success=False, delayed=False, **loot)
            add('heroes-ice-gloves-pickup', 145, after=1, success=False, delayed=True, **loot)
        else:
            add('heroes-ice-gloves-pickup', 145, after=1, success=True, **loot)
        add('heroes-ice-gloves-received', 145, after=1, **loot)
        for i, step in enumerate(reversed(g.lair.BACK)):
            ladder(step, 150+i*15, True)
        packet('interactLoc', 235, [2840,3517,0], g.MINE.copy())
        add('heroes-rockslide-return', 235, [2840,3517,0], pickaxe=1265, success=True)
        add('heroes-rockslide-west', 244, g.WEST, pickaxe=1265)
        add('heroes-ice-lair-returned', 244, g.WEST, outcome='west')
        add('quest-journal-read', **read)
        add('heroes-ice-gloves-ready', 250, g.WEST, next='entrana', source='queen', itemId=1580,
            count=1, page='I obtained ice gloves from the Ice Queen', position=dict(x=2837,z=3518,level=0), **stock)
        common = dict(attempt=1, stage=1, qp=55, stored=0, worn=0, x=2866, z=9956, level=0)
        native = [dict(event='credit', npcId=795, rival=False, index=91, tick=500, held=0, **common),
                  dict(event='drop', itemId=1580, rival=False, count=1, tick=500, held=0, **common),
                  dict(event='pickup', itemId=1580, before=0, after=1, tick=506, held=1, active=False, **common)]
        return case, initial, live, events, native, 0

    def test_live_solo_and_pair(self):
        for pair in (False, True):
            args = self.example(pair)
            result = self.g.verify(*args)
            verify_outcome(result, args[0])
            route = result['handoffs'][-1]['evidence']['route']
            self.assertEqual([leg['landing'] for leg in route['legs']],
                             [[2860,3519,0], [2858,9917,0], [2828,3510,0], [2825,9907,0], [2849,3513,0]])
            self.assertEqual(route['west'], 244)

    def test_west_return_needs_exactly_one_confirmed_page_after_a_combat_retry(self):
        args = self.example()
        events = args[3]
        returned = self.g.single(events, 'heroes-ice-lair-returned')
        def frame(tick):
            state = deepcopy(returned['state'])
            state['player']['inCombat'] = True
            state['tick'] = tick
            return state
        def click(tick):
            return dict(name='clickComponent', kind='action', outcome='dispatched',
                        parameters=dict(componentId=7363), before=frame(tick))
        reason = 'waitForCondition timed out'
        retry = [click(244),
                 dict(name='state-observation', kind='check', message=reason, outcome='timeout',
                      timeoutMs=7000, before=frame(244), after=frame(248)),
                 dict(name='quest-journal-read', kind='check', component=7363, expectedTitle="^Heroes' Quest$",
                      outcome='failed', after=frame(248)),
                 dict(name='heroes-journal-retry', kind='setback', component=7363, reason=reason,
                      previous=244, shift=0, tick=248, lifeId=3, journal='in-progress', questPoints=55, state=frame(248)),
                 click(248)]
        events[-2:-2] = retry
        verify_outcome(self.g.verify(*args), args[0])
        for fault in ('duplicate', 'no-retry', 'too-early', 'too-late', 'no-success'):
            edited = deepcopy(args)
            rows = edited[3]
            if fault == 'duplicate':
                rows.insert(-1, rows[-2])
            if fault == 'no-retry':
                rows.pop(-4)
            if fault == 'too-early':
                rows[-7]['before'] = frame(243)
                rows[-4]['previous'] = 243
            if fault == 'too-late':
                rows[-3]['before'] = frame(251)
            if fault == 'no-success':
                rows.pop(-2)
            with self.subTest(fault=fault), self.assertRaises(AssertionError):
                self.g.verify(*edited)

    def test_delayed_gain_requires_a_dispatched_pickup(self):
        for pair in (False, True):
            with self.subTest(pair=pair):
                args = self.example(pair, delayed=True)
                result = self.g.verify(*args)
                verify_outcome(result, args[0])
                encounter = result['handoffs'][-1]['evidence']['encounter']
                kill, = encounter['kills']
                self.assertEqual((kill['pickup'], kill['tick'], kill['after']), (142, 145, 1))

                # Preserve the inventory gain and native trace. Only the packet outcome changes.
                self.g.single(args[3], 'pickupItem')['outcome'] = 'failed'
                with self.assertRaisesRegex(AssertionError, 'Missing dispatched pickup'):
                    self.g.verify(*args)

    def test_missing_credit_or_no_effect_cannot_pass(self):
        for change in (
            lambda e, n: n.pop(0),
            lambda e, n: n[0].update(rival=True),
            lambda e, n: n[0].update(stored=1),
            lambda e, n: n[1].update(itemId=1583),
            lambda e, n: n[2].update(attempt=2),
            lambda e, n: n[2].update(active=True),
            lambda e, n: self.g.single(e, 'heroes-ice-queen-attack')['state']['inventory'].append(dict(id=1580)),
            lambda e, n: self.g.single(e, 'heroes-ice-queen-defeat').update(index=99),
            lambda e, n: self.g.single(e, 'heroes-ice-gloves-pickup').update(after=0),
            lambda e, n: self.g.single(e, 'heroes-ice-gloves-received').update(source='queen-again'),
            lambda e, n: self.g.named(e, 'heroes-ice-lair-landing')[2]['state']['player'].update(plane=1),
            lambda e, n: self.g.single(e, 'heroes-ice-gloves-ready').update(page='where I can find an Entrana firebird'),
        ):
            with self.subTest(change=change):
                args = self.example()
                change(args[3], args[4])
                with self.assertRaises(AssertionError):
                    self.g.verify(*args)

    def test_no_substitution_between_rival_and_replacement(self):
        _, _, _, events, native, _ = self.example()
        with self.assertRaises(AssertionError):
            self.g.verify_kills(events, native, 'loss', 3)
        rival = deepcopy(native)
        for row in rival:
            row['tick'] -= 200
            row['held'] = 0
        rival[0]['rival'] = rival[1]['rival'] = True
        rival[2]['event'] = 'rival'
        for row in native:
            row['attempt'] = 2
        proof = self.g.verify_kills(events, rival+native, 'rival', 3)
        self.assertEqual(proof['source'], 'queen')
        with self.assertRaises(AssertionError):
            self.g.verify_kills(events, rival+native, 'loss', 3)
        with self.assertRaises(AssertionError):
            self.g.verify_kills(events, rival+native, None, 3)

    def test_saved_pair_must_be_present_at_west_j1(self):
        case, _, live, *_ = self.example()
        with patch.object(self.g, 'saved_stage', return_value=1) as stage:
            game = SimpleNamespace(directory=PROJECT)
            self.assertEqual(self.g.reload(game, case, live, deepcopy(live))['saved-checkpoint']['gloves'], 1)
            for change in (lambda s: s['inventory'].pop(), lambda s: s['player'].update(worldX=2840),
                           lambda s: s.update(questPoints=56)):
                saved = deepcopy(live)
                change(saved)
                with self.assertRaises(AssertionError):
                    self.g.reload(game, case, live, saved)
            stage.return_value = 2
            with self.assertRaises(AssertionError):
                self.g.reload(game, case, live, deepcopy(live))
