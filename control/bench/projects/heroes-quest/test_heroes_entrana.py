"""Offline proof checks only. No controller run, saved account or receipt is created."""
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
    from main import verify_outcome
    from suite import plan
    import entrana_cases as cases
    import heroes_entrana as bench
    import test_ice_gloves as queen_examples
finally:
    sys.path.pop(0)


class EntranaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.rows = {r['id']: r for r in plan(suite, 'entrana', 193)}
        cls.pair = {r['id']: r for r in plan(suite, 'ice-gloves--entrana', 193)}
        cls.kit = {r['id']: r for r in plan(suite, 'ice-kit--entrana', 193)}

    def test_failed_voyage_reports_exit_before_reading_an_incomplete_snapshot(self):
        events = [dict(kind='failure', name='heroes-exit', message='Failed while sailing')]
        with self.assertRaisesRegex(AssertionError, 'Failed while sailing'):
            bench.verify(self.rows['clean'], {}, {}, events, [], [], 1)

    def test_death_after_queen_observes_both_engine_traces(self):
        game = object.__new__(bench.EntranaGame)
        game.case = self.pair['entrana-death-partial-empty']
        game.account, game.directory = 'sp000000001', PROJECT
        with patch.object(bench.HeroesGame, '_spawn') as spawn:
            game._spawn(['bun', 'src/app.ts'], PROJECT, {}, 'engine.log')
            command, _, env, _ = spawn.call_args.args
        self.assertEqual(command, ['bun', '--preload', PROJECT / 'gloves-engine.ts',
                                   '--preload', PROJECT / 'entrana-engine.ts', 'src/app.ts'])
        self.assertEqual(env['HEROES_ENTRANA_ACTOR'], env['HEROES_GLOVE_ACTOR'])
        self.assertEqual(env['HEROES_ENTRANA_FAULT'], 'death')
        self.assertEqual(env['HEROES_GLOVE_FAULT'], '')
        self.assertEqual(env['HEROES_DEATH_COUNT'], '1')

    def example(self, name='clean', pair=False, kit_pair=False):
        case = (self.kit if kit_pair else self.pair if pair else self.rows)[name]
        cfg = bench.seed(case)
        start = case['fixture']['start']
        source = 'aboard' if start == bench.DECK else 'ashore' if start == bench.SHORE else 'mainland'
        read = dict(name='quest-journal-read', component=7363, status='in-progress', outcome='complete', kind='check')
        if pair:
            # Use the existing five-ladder, credited Queen example through its actual west arrival.
            example = queen_examples.GloveTests()
            example.adapter = SimpleNamespace(seed_config=bench.gloves.seed)
            example.g = bench.gloves
            example.rows = {'ice-gloves': [dict(cases.glove_case(case), id='clean')]}
            _, initial, live, events, native, _ = example.example()
        else:
            journal = {k:'complete' for k in ['7345','7367','7368','7383']}
            journal['7363'] = 'in-progress'
            initial = dict(inGame=True, tick=1, player=dict(worldX=start[0], worldZ=start[1], level=start[2],
                           hp=70, maxHp=70, lifeId=3, isDead=False), questJournal=journal, questPoints=55,
                           inventory=cfg['inventory'], equipment=cfg['equipment'], modalInterface=-1,
                           dialog=dict(isOpen=False), prayers=dict(prayerPoints=99, prayerLevel=99),
                           skills=[dict(name='Mining', level=50)])
            live, native = deepcopy(initial), []
            events = [dict(kind='check', name='heroes-preflight-result', tick=2, step='resume',
                           questPoints=55, journal='in-progress'), read,
                      dict(kind='milestone', name='heroes-accepted', tick=4, journal='in-progress', lifeId=3)]
        pos = bench.gloves.WEST if pair else start
        inventory, equipment = live['inventory'], live['equipment']

        def state(t):
            return dict(tick=t, player=dict(x=pos[0], z=pos[1], plane=pos[2], hp=70), questPoints=55,
                        journal=[['7363','in-progress']], inventory=deepcopy(inventory), equipment=deepcopy(equipment),
                        modal=-1, dialog=False)

        def event(label, t, **data):
            events.append(dict(name='heroes-entrana'+label, tick=t, state=state(t), lifeId=3, kind='check', **data))

        def packet(label, t, parameters, **data):
            events.append(dict(name=label, before=state(t), kind='action', outcome='dispatched',
                               parameters=parameters, **data))

        def crossing(label, t, **data):
            event(label, t, source=source, gloves=1580, restricted=[], questPoints=55, freeSlots=28-len(inventory),
                  position=dict(zip(('x','z','level'), pos)), **data)

        origin = 'worn' if equipment else 'pack' if bench.items(inventory)[1580] else 'bank'
        if kit_pair:
            events.append(dict(name='heroes-ice-kit', kind='phase', lifeId=3, state=state(5)))
            if origin == 'bank':
                pos = [2946,3368,0]
                events.append(dict(name='heroes-ice-bank', kind='check', tick=200, requested=1580,
                                   stock=[dict(id=1580, count=1)]))
                packet('bankWithdraw', 201, dict(slot=0, amount=1))
                inventory.append(dict(id=1580, count=1))
            handoff = dict(tick=205, itemId=1580, lifeId=3, source=origin, next='entrana',
                           position=dict(zip(('x','z','level'),pos)), freeSlots=28-len(inventory))
            events.append(dict(name='heroes-ice-kit-route', kind='decision', **handoff))
            events.append(dict(name='heroes-ice-kit-ready', kind='milestone', state=state(205), **handoff))
            if origin == 'bank':
                origin = 'pack'
        event('', 270, source=source)
        event('-kit', 271, source=origin)
        if case['outcome'] == 'block':
            if case['fixture'].get('protected'):
                event('-banking', 272)
                live['player'].update(worldX=2946, worldZ=3368)
            events.append(dict(name='heroes-exit', message=case['reason'], kind='failure'))
            return case, initial, live, events, [], native, 1
        deposits = []
        if bench.items(inventory)[1265]:
            packet('bankDeposit', 280, dict(slot=0, amount=-1), item=dict(id=1265))
            inventory.remove(next(i for i in inventory if i['id']==1265))
            event('-bank', 282, id=1265, direction='deposit', count=1, bankBefore=0, bankAfter=1, packBefore=1, packAfter=0)
            deposits.append(dict(id=1265, count=1))
        if origin == 'bank':
            packet('bankWithdraw', 286, dict(slot=0, amount=1))
            inventory.append(dict(id=1580, count=1))
            event('-bank', 288, id=1580, direction='withdraw', count=1, bankBefore=1, bankAfter=0, packBefore=0, packAfter=1)
        if origin != 'worn':
            packet('useInventoryItem', 290, dict(slot=0, optionIndex=2), item=dict(id=1580))
            inventory.remove(next(i for i in inventory if i['id']==1580))
            equipment.append(dict(id=1580, count=1, slot=9))
            event('-gear', 292, action='equip', id=1580, slot=9, packBefore=1, packAfter=0)
        event('-kit-ready', 293, source=origin, withdrawn=int(origin=='bank'), deposited=deposits, itemId=1580,
              wornSlot=9, freeSlots=28-len(inventory))
        crossing('-prepared', 294)
        if source == 'mainland':
            pos = [3047,3235,0]
            packet('talkToNpc', 350, dict(npcIndex=44), target=dict(id=657))
            crossing('-monk', 350, id=657, index=44, command='talkToNpc', optionIndex=1, success=True)
            packet('clickDialogOption', 354, dict(optionIndex=1), option=bench.YES)
        if source != 'ashore':
            pos = bench.DECK
            crossing('-boarded', 375)
            packet('interactLoc', 378, bench.PLANK.copy())
            crossing('-plank', 378, x=2834, z=3333, id=2415, optionIndex=1, command='interactLoc', success=True)
        pos = bench.SHORE
        events.append(read.copy())
        crossing('-ready', 389, next='fire-feather', journal='in-progress',
                 objectives='An Entranan firebird feather. I obtained ice gloves from the Ice Queen.')
        live['tick'] = 390
        live['player'].update(worldX=pos[0], worldZ=pos[1], level=0)
        return case, initial, live, events, [], native, 0

    def test_sources_resumption_and_blocks(self):
        for name in ('clean', 'i1580-pack', 'i1580-worn', 'i1580-bank', 'entrana-deck', 'entrana-shore',
                     'entrana-protected', 'entrana-deck-restricted', 'entrana-shore-full'):
            with self.subTest(name=name):
                args = self.example(name)
                result = bench.verify(*args)
                verify_outcome(result, args[0])
                if result['outcome'] == 'pass':
                    route, = result['checks']['handoff-1']['crossings']
                    self.assertEqual('monk' in route, args[0]['fixture']['start'] == bench.gloves.WEST)
                    self.assertEqual('plank' in route, name != 'entrana-shore')

    def test_ice_kit_pair_binds_each_source_to_its_first_handoff(self):
        cases_by_source = {r['supplyTarget']['source']:r['id'] for r in self.kit.values() if 'supplyTarget' in r}
        self.assertEqual(set(cases_by_source), {'worn', 'pack', 'bank'})
        for source, name in cases_by_source.items():
            with self.subTest(source=source):
                args = self.example(name, kit_pair=True)
                result = bench.verify(*args)
                verify_outcome(result, args[0])
                first, second = result['handoffs']
                self.assertEqual((first['step'], second['step']), ('ice-kit', 'entrana'))
                self.assertEqual(first['evidence']['source'], source)
                self.assertEqual(result['checks']['source-'+source], first['evidence'])
                self.assertEqual(second['evidence']['kits'][0]['source'], 'worn' if source == 'worn' else 'pack')
                self.assertEqual(len(bench.named(args[3], 'bankWithdraw')), int(source == 'bank'))
                self.assertFalse(args[5])
        for name, change in (
            ('heroes-ice-kit-ready', lambda e: e.update(next='rockslide')),
            ('heroes-ice-kit-route', lambda e: e.update(source='worn')),
            ('heroes-ice-bank', lambda e: e.update(stock=[])),
            ('bankWithdraw', lambda e: e['parameters'].update(amount=2)),
            ('heroes-entrana', lambda e: e['state']['inventory'].pop()),
        ):
            with self.subTest(event=name):
                args = self.example(cases_by_source['bank'], kit_pair=True)
                change(bench.single(args[3], name))
                with self.assertRaises(AssertionError):
                    bench.verify(*args)

    def test_pair_requires_its_own_queen_and_west_handoff(self):
        args = self.example('i1580-queen', pair=True)
        result = bench.verify(*args)
        verify_outcome(result, args[0])
        self.assertEqual([h['step'] for h in result['handoffs']], ['ice-gloves', 'entrana'])
        self.assertEqual(result['checks']['handoff-1']['encounter']['engine'], args[5])
        args[5][1]['attempt'] = 2
        with self.assertRaises(AssertionError):
            bench.verify(*args)

    def test_reject_false_transfer_wrong_plane_refusal_and_missing_effect(self):
        for name, change in [
            ('heroes-entrana-bank', lambda e: e.update(bankAfter=0)),
            ('heroes-entrana-gear', lambda e: e.update(slot=3)),
            ('heroes-entrana-prepared', lambda e: e['state']['inventory'].append(dict(id=1165, count=1))),
            ('heroes-entrana-monk', lambda e: e.update(id=658)),
            ('clickDialogOption', lambda e: e.update(option='No, not right now.')),
            ('heroes-entrana-boarded', lambda e: e['state']['player'].update(plane=0)),
            ('interactLoc', lambda e: e['parameters'].update(locId=2416)),
            ('heroes-entrana-ready', lambda e: e.update(objectives='An Entranan firebird feather.')),
            ('heroes-entrana-ready', lambda e: e['state'].update(questPoints=54)),
        ]:
            with self.subTest(name=name):
                args = self.example()
                change(bench.single(args[3], name))
                with self.assertRaises(AssertionError):
                    bench.verify(*args)

    def test_frozen_entry_and_plank_need_two_fresh_frames(self):
        args = self.example('crossing-stale')
        events = args[3]
        events.insert(0, dict(name='heroes-stale-probe', kind='setback', tick=1, ageMs=3000))
        action = bench.single(events, 'interactLoc')
        deck = bench.single(events, 'heroes-entrana-boarded')['state']
        frozen = dict(name='heroes-entrana-fault', fault='stale', kind='setback', dispatched=False,
                      ageMs=3000, lifeId=3, tick=376, state=dict(deck, tick=376), x=2834, z=3333, id=2415, option=1)
        fresh = dict(name='heroes-entrana-fresh', kind='check', lifeId=3, tick=377, state=dict(deck, tick=377))
        i = events.index(action)
        events[i:i] = [frozen, fresh]
        result = bench.verify(*args)
        verify_outcome(result, args[0])
        self.assertEqual(result['faults']['R02']['entry']['tick'], 1)
        self.assertEqual(result['faults']['R02']['fresh'], 377)
        events.insert(events.index(fresh), dict(action, name='walkTo', before=frozen['state']))
        with self.assertRaises(AssertionError):
            bench.verify(*args)

    def test_restart_reconciles_the_deck_before_crossing(self):
        args = self.example('entrana-restart')
        events = args[3]
        deck = bench.single(events, 'heroes-entrana-boarded')
        i = events.index(deck)+1
        def on_deck(label, t, **fields):
            return dict(name=label, lifeId=3, tick=t, kind='check', state=dict(deck['state'], tick=t), **fields)
        packet = bench.single(events, 'interactLoc')
        packet['before']['tick'] = 385
        plank = bench.single(events, 'heroes-entrana-plank')
        plank.update(source='aboard', tick=385)
        plank['state']['tick'] = 385
        bench.single(events, 'heroes-entrana-ready')['source'] = 'aboard'
        kit = dict(bench.single(events, 'heroes-entrana-kit-ready'), source='worn', deposited=[], tick=382,
                   state=dict(deck['state'], tick=382))
        events[i:i] = [
            on_deck('heroes-entrana-fault', 376, fault='restart', dispatched=False, signal='SIGTERM',
                    id=2415, option=1, x=2834, z=3333),
            on_deck('heroes-preflight-result', 377, step='resume', questPoints=55, journal='in-progress'),
            dict(name='quest-journal-read', kind='check', component=7363, status='in-progress', outcome='complete'),
            on_deck('heroes-accepted', 379, journal='in-progress'),
            on_deck('heroes-entrana', 380, source='aboard'),
            on_deck('heroes-entrana-kit', 381, source='worn'), kit,
            dict(deck, name='heroes-entrana-prepared', tick=383, source='aboard', state=dict(deck['state'], tick=383)),
            dict(deck, tick=384, source='aboard', state=dict(deck['state'], tick=384)),
        ]
        result = bench.verify(*args)
        verify_outcome(result, args[0])
        routes = result['checks']['handoff-1']['crossings']
        self.assertEqual([r['source'] for r in routes], ['mainland', 'aboard'])
        self.assertNotIn('plank', routes[0])
        self.assertNotIn('monk', routes[1])
        events.insert(events.index(packet), deepcopy(bench.single(events, 'talkToNpc')))
        with self.assertRaises(AssertionError):
            bench.verify(*args)

    def test_reload_requires_j1_shore_and_equipped_gloves(self):
        case, _, live, *_ = self.example()
        game = SimpleNamespace(directory=PROJECT)
        with patch.object(bench, 'saved_stage', return_value=1) as stage:
            result = bench.reload(game, case, live, deepcopy(live))
            self.assertEqual(result['saved-checkpoint']['tile'], bench.SHORE)
            for change in (lambda s: s['equipment'][0].update(slot=3), lambda s: s['player'].update(level=1),
                           lambda s: s['inventory'].append(dict(id=1265,count=1)), lambda s: s.update(questPoints=56)):
                altered = deepcopy(live)
                change(altered)
                with self.assertRaises(AssertionError):
                    bench.reload(game, case, live, altered)
            stage.return_value = 0
            with self.assertRaises(AssertionError):
                bench.reload(game, case, live, live)
