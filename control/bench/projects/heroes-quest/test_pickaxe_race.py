"""Offline regressions only. Never run a world, publish a receipt or report a fixture pass."""
from copy import deepcopy
import json
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1]/'script-project'))
from suite import ROOT, plan
from world import HeroesGame, LocalGame
from pickaxe_cases import PICKAXE_PRELOAD, pickaxe_cases, pickaxe_world, pickaxe_options, pickaxe_seed
from heroes_seeds import make_seed
from pickaxe_race import verify_engine, verify_spawn, rival_config


class RaceTests(unittest.TestCase):
    def test_configure_engine_before_launch(self):
        suite = json.loads((HERE/'suite.json').read_text())
        game = object.__new__(HeroesGame)
        game.directory, game.account = HERE, 'sp000000000'
        visited = set()
        with patch.object(LocalGame, '_spawn') as spawn:
            for case in plan(suite, 'ice-kit', 17):
                f = case['fixture']
                if f['group'] != 'tool':
                    continue
                game.case = case
                game._spawn(['bun', 'engine'], HERE, {}, 'engine.log')
                command, _, env, _ = spawn.call_args.args
                expected = pickaxe_world(case)
                if not expected:
                    self.assertEqual(command, ['bun', 'engine'])
                    continue
                self.assertEqual(json.loads(env['HEROES_PICKAXE_WORLD']), expected)
                kind = expected['kind']
                visited.add(kind)
                if kind == 'active-match':
                    self.assertEqual(command[2], HERE / 'castle-watch.ts')
                    self.assertNotIn('HEROES_PICKAXE_DIR', env)
                if kind == 'spawn-release' or case['id'] in (
                        'i1267-possessed', 'i1265-rock-crab', 'i1267-rock-crab'):
                    self.assertEqual(env['HEROES_PICKAXE_DIR'], str(HERE / 'rival'))
        self.assertTrue({'active-match','possessed','spawn-release','trail-award'} <= visited)

    def test_all_map_sources(self):
        suite = json.loads((HERE/'suite.json').read_text())
        generated = {c['id']: c for c in pickaxe_cases(suite)}
        self.assertEqual(PICKAXE_PRELOAD, (HERE/'pickaxe-probe.ts').read_text())
        pairs = {480:1265,482:1267,484:1269,486:1273,488:1271,490:1275}
        remaining = set(pairs)
        sources = set()
        for case in plan(suite, 'ice-kit', 17):
            if case['id'] not in generated:
                continue
            fixture = case['fixture']
            target = pickaxe_world(case)
            if fixture['source'] == 'castle-wars':
                self.assertEqual(case['id'], 'i1265-castle-wars')
                self.assertEqual(target, dict(kind='active-match', table=4464))
                self.assertEqual(target, pickaxe_world(generated[case['id']]))
                for gang in ('phoenix', 'black-arm'):
                    seed = pickaxe_seed(dict(case, values={'gang':gang}), make_seed)
                    self.assertEqual(seed['position'], dict(x=2438,z=3096,level=0))
                    self.assertFalse(seed['bank'])
                    self.assertNotIn(1265, [item['id'] for item in seed['inventory']])
                self.assertNotIn('watchSpawn', pickaxe_options(case))
                continue
            if fixture['source'] == 'lost-head':
                head = fixture['itemId']
                remaining.remove(head)
                self.assertEqual(target, dict(kind='loose-head',itemId=head,tool=pairs[head]))
                self.assertEqual(target, pickaxe_world(generated[case['id']]))
                seed = pickaxe_seed(case, make_seed)
                self.assertEqual(seed['bank'], [])
                ids = [row['id'] for row in seed['inventory']]
                self.assertEqual(ids.count(pairs[head]), 1)
                self.assertTrue({head,466}.isdisjoint(ids))
                self.assertNotIn('watchSpawn', pickaxe_options(case))
                continue
            if not fixture['source'].startswith('spawn-'):
                self.assertNotIn('watchSpawn', pickaxe_options(case) or {})
                self.assertIn((target or {}).get('kind'), (None, 'restock', 'trail-award', 'dwarf', 'possessed', 'rock-crab'))
                continue
            self.assertFalse(fixture['unproven'])
            self.assertEqual(target, pickaxe_world(generated[case['id']]))
            self.assertEqual(target['kind'], 'spawn-release')
            x,z,lvl,i = [target[k] for k in ('x','z','level','itemId')]
            sources.add((x,z,lvl,i))
            self.assertEqual(case['id'], f'i{i}-spawn-{x}-{z}')
            path = ROOT / f'server/content/maps/m{x//64}_{z//64}.jm2'
            obj = path.read_text().split('==== OBJ ====')[1].splitlines()
            self.assertEqual(obj.count(f'{lvl} {x%64} {z%64}: {i} 1'), 1)
            opts = pickaxe_options(case)
            self.assertEqual(opts['itemId'], i)
            self.assertNotIn(case['id'], opts['unavailable'])
            self.assertTrue(all(f'i{i}-{s}' in opts['unavailable'] for s in fixture['earlier']
                                if s not in ('pack','worn')))
            for save in (pickaxe_seed(case, make_seed), rival_config(target)):
                self.assertTrue(all(a['id'] != i for k in ('inventory','equipment','bank') for a in save[k]))
        self.assertFalse(remaining)
        self.assertEqual(len(sources), 20)

    def setUp(self):
        # Pure verifier input, deliberately independent of the integration runner.
        self.target = dict(x=3229, z=3215, level=2, itemId=1265)
        self.trace = []
        for n, (event, active, left, life) in enumerate([
                ('public', True,-1,-1), ('rival-ready',True,-1,-1), ('contested',False,99,3),
                ('absent',False,89,3), ('respawned',True,-1,102), ('acquired',False,99,104)]):
            self.trace.append(dict(name='heroes-pickaxe-respawn', **self.target, event=event,
                tick=[1,2,3,13,102,104][n], lifecycleTick=life, stage=1, left=left, nearby=True,
                active=active, available=active, held=int(n==5), other=int(n==2)))
        action = dict(name='pickupItem', kind='action', outcome='dispatched', parameters=self.target,
                      before=dict(tick=103, player={'plane':2}), after={'tick':104})
        self.events = self.trace + [
            dict(name='heroes-pickaxe-rival', **self.target, dispatch=deepcopy(action), before=0, after=1),
            dict(name='heroes-pickaxe-scan', **self.target, position=[3229,3215,2], tick=9, lifeId=1, seen=0),
            dict(name='heroes-pickaxe-scan', **self.target, position=[3229,3215,2], tick=102, lifeId=1, seen=1),
            dict(name='requirement-source-outcome', source='spawn-3229-3215', itemId=1265, goal='pickaxe',
                 before=0, after=0, acquired=0, remaining=1, state={'tick':4}, resultState={'tick':10},
                 reason='Error: Missing or unreachable pickaxe spawn', outcome='failed'),
            action, dict(name='pickaxe-pickup', **self.target, received=1)]
        self.receipt = dict(source='spawn-3229-3215', tick=105, carried=1, itemId=1265)

    def test_lifecycle_requires_two_physical_claims(self):
        verify_engine(self.target, self.trace)
        for n, changes in [(0,dict(available=False)), (1,dict(other=1)), (2,dict(other=0)), (3,dict(left=0)),
                           (4,dict(itemId=1267)), (4,dict(level=0)), (4,dict(lifecycleTick=3)), (5,dict(held=0))]:
            bad = deepcopy(self.trace)
            bad[n].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                verify_engine(self.target, bad)
        for n in range(len(self.trace)):
            with self.assertRaises(ValueError):
                verify_engine(self.target, self.trace[:n]+self.trace[n+1:])

    def test_reject_unreachable_stale_and_wrong_item_evidence(self):
        verify_spawn(self.target, self.events, 1, self.receipt, 1)
        for n, changes in [(6,dict(after=0)), (7,dict(seen=1,reachable=False)), (8,dict(level=0)),
                           (8,dict(lifeId=2)), (8,dict(reachable=False)), (9,dict(remaining=0)),
                           (9,dict(reason='failed travel')), (10,dict(outcome='failed')),
                           (11,dict(x=3228)), (11,dict(received=0)), (11,dict(itemId=1267))]:
            bad = deepcopy(self.events)
            bad[n].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                verify_spawn(self.target, bad, 1, self.receipt, 1)
        for changes in (dict(tick=10), dict(source='bank'), dict(carried=0), dict(itemId=1267)):
            with self.assertRaises(ValueError):
                verify_spawn(self.target, self.events, 1, dict(self.receipt,**changes), 1)


if __name__ == '__main__':
    unittest.main()
