"""Offline negative and positive examples for J1. Never start world processes or issue game receipts."""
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
    import feather_cases as cases
    import heroes_feather as bench
    import test_heroes_entrana as ferry_examples
finally:
    sys.path.pop(0)

BIRD, RETURN, INWARD, OUTWARD = cases.COHORTS


class FeatherTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        suite = json.loads((PROJECT/'suite.json').read_text())
        cls.rows = {key:{r['id']:r for r in plan(suite, key, 193)} for key in cases.COHORTS}

    def example(self, key=BIRD, name='clean'):
        case = self.rows[key][name]
        cfg = bench.seed(case)
        origin = case['fixture']['start']
        journal = dict(kind='check', name='quest-journal-read', component=7363, status='in-progress', outcome='complete')
        if key == INWARD:
            example = ferry_examples.EntranaTests()
            example.rows = {name:cases.entrana_case(case)}
            _, initial, live, events, _, _, _ = example.example(name)
            pos = cases.SHORE
        else:
            pos = origin
            quests = {k:'complete' for k in ('7345','7367','7368','7383')}
            quests['7363'] = 'in-progress'
            initial = dict(inGame=True, tick=1, player=dict(worldX=pos[0], worldZ=pos[1], level=pos[2], hp=70,
                           maxHp=70, lifeId=3, isDead=False), questJournal=quests, questPoints=55,
                           inventory=cfg['inventory'], equipment=cfg['equipment'], modalInterface=-1,
                           dialog=dict(isOpen=False), prayers=dict(prayerPoints=99, prayerLevel=99),
                           skills=[dict(name='Mining',level=50)])
            live = deepcopy(initial)
            events = [dict(kind='check',name='heroes-preflight-result',tick=2,step='resume',questPoints=55,
                           journal='in-progress'), journal.copy(),
                      dict(kind='milestone',name='heroes-accepted',tick=4,journal='in-progress',lifeId=3)]
        native = []
        if case['outcome'] == 'block':
            events.append(dict(kind='failure',name='heroes-exit',message=case['reason']))
            return case, initial, live, events, native, [], 1

        def snapshot(t):
            return dict(tick=t, player=dict(x=pos[0], z=pos[1], plane=pos[2], hp=70), questPoints=55,
                        journal=[['7363','in-progress']], inventory=deepcopy(live['inventory']),
                        equipment=deepcopy(live['equipment']), modal=-1, dialog=False)

        def event(label, t, **data):
            events.append(dict(name='heroes-'+label, tick=t, state=snapshot(t), lifeId=3, kind='check', **data))

        def packet(label, t, parameters, **data):
            events.append(dict(name=label, before=snapshot(t), kind='action', outcome='dispatched',
                               parameters=parameters, **data))

        def bird(label, t, **data):
            event('fire-'+label, t, gloves=1580, freeSlots=28-len(live['inventory']), **data)

        def crossing(label, t, **data):
            event('sarim-'+label, t, itemId=1583, count=1, questPoints=55, source=source,
                  position=dict(zip(('x','z','level'), pos)), **data)

        if 'fire-feather' in case['steps']:
            bird('feather', 400)
            pos = cases.BIRD
            for i, effect in enumerate(('pickup','expired','pickup') if name == 'i1583-replace-feather' else ('pickup',)):
                t = 420 + 100*i
                actor = dict(index=15, x=2847, z=3386)
                loot = dict(**actor, itemId=1583, source='replace-feather' if i else 'fire-bird', before=0)
                packet('interactNpc', t, dict(npcIndex=15, optionIndex=2), target=dict(id=139))
                bird('bird-attack', t, **actor, npcId=139, success=True, optionIndex=2)
                bird('bird-defeat', t+5, **actor, npcId=139, damage=6, level=0,
                     evidence='server_credit', attackTick=t, killTick=t+4)
                bird('feather-drop', t+6, **loot)
                common = dict(attempt=i+1, stage=1, qp=55, stored=0, worn=1, x=2847, z=3386, level=0)
                native.extend([dict(event='credit', tick=t+500, npcId=139, index=15, held=0, **common),
                               dict(event='drop', tick=t+500, itemId=1583, count=1, held=0, **common)])
                if effect == 'expired':
                    native.append(dict(event='expired', tick=t+580, itemId=1583, active=False, held=0, **common))
                    bird('feather-missing', t+85, **loot)
                    continue
                packet('pickupItem', t+6, dict(itemId=1583, x=2847, z=3386))
                native.append(dict(event='pickup', tick=t+504, itemId=1583, before=0, after=1,
                                   held=1, active=False, **common))
                live['inventory'].append(dict(id=1583, count=1))
                bird('feather-pickup', t+9, **loot, after=1, success=True)
                bird('feather-received', t+9, **loot, after=1)
                if name == 'i1583-replace-feather' and i == 0:
                    live['inventory'].pop()
                    bird('feather-lost', t+12, source='replace-feather', before=1, after=0, itemId=1583)
            events.append(journal.copy())
            bird('feather-ready', t+15, source=loot['source'], next='sarim-return', itemId=1583, count=1,
                 position=dict(zip(('x','z','level'), pos)), page=bench.POSSESSION)
        if 'sarim-return' in case['steps']:
            source = 'mainland' if pos == cases.PORT else 'aboard' if pos == cases.DECK else 'entrana'
            crossing('return', 660)
            if source == 'entrana':
                pos = cases.SHORE
                packet('talkToNpc', 700, dict(npcIndex=42), target=dict(id=658))
                crossing('monk', 700, id=658, index=42, command='talkToNpc', optionIndex=1, success=True)
                packet('clickDialogOption', 705, dict(optionIndex=1), option="Yes, I'm ready to go.")
            if source != 'mainland':
                pos = cases.DECK
                crossing('boarded', 723)
                packet('interactLoc', 725, bench.PLANK.copy())
                crossing('plank', 725, x=3048, z=3232, id=2413, optionIndex=1, command='interactLoc', success=True)
            pos = cases.PORT
            events.append(journal.copy())
            crossing('ready', 740, next='eel-kit', journal='in-progress', objectives=bench.POSSESSION)
        live['player'].update(worldX=pos[0], worldZ=pos[1], level=pos[2])
        live['tick'] = 750
        return case, initial, live, events, native, [], 0

    def test_native_glove_credit_is_required_only_when_replacing_from_empty_stock(self):
        for key, name, queen in ((INWARD,'clean',False), (RETURN,'return-death-partial-bank',False),
                                  (OUTWARD,'bird-death-partial-empty',True)):
            with self.subTest(key=key):
                game = object.__new__(bench.FeatherGame)
                game.case = self.rows[key][name]
                game.account, game.directory = 'sp000000001', PROJECT
                with patch.object(bench.HeroesGame, '_spawn') as spawn:
                    game._spawn(['bun', 'src/app.ts'], PROJECT, {}, 'engine.log')
                    command, _, env, _ = spawn.call_args.args
                self.assertEqual(command[1:3], ['--preload', PROJECT/'feather-engine.ts'])
                self.assertEqual(PROJECT/'gloves-engine.ts' in command, queen)
                self.assertEqual(env['HEROES_FEATHER_ACTOR'], game.account)
                self.assertEqual(env['HEROES_FEATHER_STOP'], game.case['steps'][-1])
                self.assertEqual(env['COMBAT_AUDIT_MESSAGES'], '1')

    def test_handoffs_in_both_pairs_and_standalone_controls(self):
        for key in cases.COHORTS:
            with self.subTest(key=key):
                args = self.example(key)
                result = bench.verify(*args)
                verify_outcome(result, args[0])
                self.assertEqual([r['step'] for r in result['handoffs']], key.split('--'))

    def test_interruption_cannot_hide_the_controller_error(self):
        events = [dict(name='heroes-exit',message='Journey did not complete')]
        with self.assertRaisesRegex(AssertionError, 'Journey did not complete'):
            bench.verify(self.rows[RETURN]['clean'], {}, {}, events, [], [], 1)

    def test_no_reboarding_and_unusable_starts(self):
        for key, name in ((RETURN,'return-deck'), (RETURN,'return-shore'), (RETURN,'return-inbound-deck'),
                          (RETURN,'i1583-held'), (BIRD,'bird-no-gloves'), (BIRD,'bird-protected')):
            with self.subTest(name=name):
                args = self.example(key, name)
                result = bench.verify(*args)
                verify_outcome(result, args[0])
                if name in ('return-deck','return-shore'):
                    crossing = result['checks']['handoff-1']
                    self.assertNotIn('monk', crossing)
                    self.assertEqual('plank' in crossing, name == 'return-deck')

    def test_first_replacement_must_expire_before_the_next_pickup(self):
        _, _, _, events, native, _, _ = self.example(BIRD, 'i1583-replace-feather')
        result = bench.bird_proof(events, native, 'replace-feather', 3)
        self.assertEqual(len(result['kills']), 3)
        self.assertLess(result['kills'][0]['lost'], result['kills'][1]['missing'])
        self.assertLess(result['kills'][1]['missing'], result['kills'][2]['gained'])
        native[5]['event'] = 'pickup'
        with self.assertRaises(AssertionError):
            bench.bird_proof(events, native, 'replace-feather', 3)

    def test_uncredited_wrong_item_and_gloveless_pickup_are_rejected(self):
        for change in (
            lambda e,n: n[0].update(npcId=795), lambda e,n: n[1].update(attempt=2),
            lambda e,n: n[2].update(worn=0), lambda e,n: n[2].update(active=True),
            lambda e,n: bench.single(e,'heroes-fire-feather-pickup')['state'].update(equipment=[]),
            lambda e,n: bench.single(e,'pickupItem')['parameters'].update(itemId=1580),
            lambda e,n: bench.single(e,'heroes-fire-feather-ready').update(page='I need a feather'),
            lambda e,n: bench.single(e,'heroes-sarim-monk').update(id=657),
            lambda e,n: bench.single(e,'heroes-sarim-boarded')['state']['player'].update(plane=0),
            lambda e,n: bench.single(e,'interactLoc')['parameters'].update(locId=2415),
            lambda e,n: bench.single(e,'heroes-sarim-ready')['state']['inventory'].pop(),
        ):
            with self.subTest(change=change):
                args = self.example(OUTWARD)
                change(args[3], args[4])
                with self.assertRaises(AssertionError):
                    bench.verify(*args)

    def test_held_restart_keeps_original_credit_and_cannot_pick_twice(self):
        _, _, _, events, trace, _, _ = self.example()
        gain = bench.single(events, 'heroes-fire-feather-received')
        cut = events.index(gain)+1
        first = bench.single(events, 'heroes-accepted')
        second = dict(first, tick=gain['tick']+1)
        events[cut:cut] = [second, dict(gain, name='heroes-fire-feather', tick=second['tick']+1)]
        bench.single(events, 'heroes-fire-feather-ready')['source'] = 'held'
        proof, = bench.bird_history(events, trace, 'bird-restart', [first,second], 1)
        self.assertEqual(proof['kills'][0]['gained'], gain['tick'])
        self.assertEqual(proof['source'], 'held')
        events.insert(cut+2, deepcopy(gain))
        with self.assertRaises(AssertionError):
            bench.bird_history(events, trace, 'bird-restart', [first,second], 1)

    def test_deck_restart_separates_first_boarding_and_resumed_plank(self):
        events = self.example(RETURN)[3]
        segment = events[events.index(bench.single(events,'heroes-sarim-return')):]
        end = segment.index(bench.single(segment,'heroes-sarim-boarded'))+1
        first = bench.return_proof(segment[:end], 3, restarted=True)
        self.assertIn('monk', first)
        self.assertNotIn('plank', first)
        resumed = self.example(RETURN, 'return-deck')[3]
        second = bench.return_proof(resumed, 3)
        self.assertNotIn('monk', second)
        self.assertEqual(second['landing'], cases.PORT)
        resumed.insert(1, deepcopy(bench.single(events, 'talkToNpc')))
        with self.assertRaises(AssertionError):
            bench.return_proof(resumed, 3)

    def test_mainland_bank_recovery_needs_a_real_feather_withdrawal(self):
        _, _, _, events, _, _, _ = self.example(RETURN)
        frame = deepcopy(bench.single(events, 'heroes-sarim-return')['state'])
        empty = deepcopy(frame)
        empty['inventory'] = [i for i in empty['inventory'] if i['id'] != 1583]
        proof = [
            dict(name='heroes-ice-kit', state=empty, lifeId=3),
            dict(name='heroes-ice-bank', tick=665, requested=1583, stock=[dict(id=1583, count=1)]),
            dict(name='bankWithdraw',kind='action',outcome='dispatched',before=dict(tick=666),
                 parameters=dict(slot=0,amount=1)),
            dict(name='heroes-ice-kit-ready', source='bank', next='eel-kit', itemId=1583, lifeId=3,
                 tick=670, state=dict(frame,tick=670)),
        ]
        self.assertEqual(bench.bank_recovery(proof, 3)['after'], 1)
        proof[1]['stock'][0]['id'] = 1580
        with self.assertRaises(AssertionError):
            bench.bank_recovery(proof, 3)

    def test_saved_journal_inventory_and_landing(self):
        game = SimpleNamespace(directory=PROJECT)
        for key in (BIRD,RETURN):
            case, _, live, *_ = self.example(key)
            with self.subTest(key=key), patch.object(bench, 'saved_stage', return_value=1) as stage:
                self.assertEqual(bench.reload(game, case, live, deepcopy(live))['saved-checkpoint']['feather'], 1)
                for change in (lambda s:s['inventory'].pop(), lambda s:s['player'].update(level=1),
                               lambda s:s.update(questPoints=54)):
                    altered = deepcopy(live)
                    change(altered)
                    with self.assertRaises(AssertionError):
                        bench.reload(game, case, live, altered)
                stage.return_value = 0
                with self.assertRaises(AssertionError):
                    bench.reload(game, case, live, live)
