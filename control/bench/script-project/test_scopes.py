"""Dependency and evidence regressions. Compiler tests run after the root Bun install."""
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import unittest

from scopes import Scopes, changes, fingerprint, graph
from suite import ROOT, load, plan, validate_spec

HEROES = ROOT / 'control/bench/projects/heroes-quest/suite.json'
TYPESCRIPT = (ROOT / 'node_modules/typescript').exists() and (shutil.which('bun') or shutil.which('node'))


class PolicyTest(unittest.TestCase):
    def test_unknown_stages_and_files_are_rejected(self):
        for stage, filename in [('unknown', 'stale.ts'), ('accept', 'untested.ts')]:
            spec = load(HEROES)
            spec['dependencyScopes']['stages'][stage] = [filename]
            with self.assertRaises(ValueError):
                validate_spec(spec)


@unittest.skipUnless(TYPESCRIPT and HEROES.exists(), 'requires root TypeScript installation and Heroes suite')
class HeroesScopesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scope = Scopes(HEROES, ROOT)
        cls.proofs = cls.scope.inputs

    def test_actual_sdk_methods_and_recovery_paths(self):
        self.assertEqual(len(self.proofs), 11)
        for key, inputs in self.proofs.items():
            with self.subTest(cohort=key):
                self.assertIn('sdk/index.ts#BotSDK.waitForStateUpdate', inputs)
                self.assertEqual('sdk/index.ts#BotSDK.sendTalkToNpc' in inputs, key != 'preflight')
                needs_kit = key not in ('preflight', 'accept', 'preflight--accept')
                self.assertEqual('sdk/index.ts#BotSDK.sendTogglePrayer' in inputs, needs_kit)
                self.assertEqual('control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit' in inputs,
                                 needs_kit)
        self.assertNotIn('bench/rockslide.py', self.proofs['ice-kit'])
        self.assertIn('bench/rockslide.py', self.proofs['rockslide'])
        self.assertNotIn('bench/rockslide-faults.ts', self.proofs['ice-lair'])
        self.assertIn('bench/rockslide-faults.ts', self.proofs['rockslide--ice-lair'])
        self.assertIn('bench/meal_direct.py', self.proofs['ice-kit--rockslide'])
        self.assertNotIn('control/tasks/quests/heroes-quest/ice-lair.ts#walkLair', self.proofs['rockslide'])

    def test_missing_unpredicted_and_repeat_calls(self):
        case = {'id': 'clean'}
        for calls in ([], ['sdk/index.ts#BotSDK.sendTogglePrayer']):
            with self.assertRaises(ValueError):
                self.scope.observation('preflight', case, calls)
        method = 'sdk/index.ts#BotSDK.waitForStateUpdate'
        self.assertEqual(self.scope.observation('preflight', case, [method, method]), [method])

    def test_pairs_bind_both_individuals_and_transition(self):
        pair = 'preflight--accept'
        for step in pair.split('--'):
            self.assertEqual(self.proofs[pair]['parent/' + step], fingerprint(self.proofs[step]))
        self.assertIn('plan/' + pair, self.proofs[pair])
        self.assertNotIn('plan/' + pair, self.proofs['accept'])

    def test_replay_failure_or_mismatched_inputs_never_qualify(self):
        key, env = 'preflight', {'serverTree': 'one'}
        ok = dict(cohort=key, gate='pass', campaignSeed=193, verified=10, freshGatePasses=10,
                  failures=0, incomplete=0, unchanged=True, interrupted=False, tickMs=400,
                  expectedBlocks=5, liteBackend='bun', scope=self.scope.identity(key, env))
        self.scope.require_pass(key, ok, env)
        for change in [dict(gate='replay'), dict(failures=1), dict(incomplete=1), dict(expectedBlocks=4),
                       dict(unchanged=False), dict(interrupted=True), dict(freshGatePasses=9),
                       dict(scope=self.scope.identity('accept', env)), dict(scope=None)]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.scope.require_pass(key, {**ok, **change}, env)
        with self.assertRaises(ValueError):
            self.scope.require_pass(key, ok, {'serverTree': 'two'})

    def test_targeted_replay_ignores_an_unrelated_supply_fixture_only(self):
        case = next(row for row in plan(self.scope.spec, 'ice-kit', 193) if row['fixture']['group'] == 'meal')
        data = self.proofs['ice-kit']
        before = self.scope.case_digest('ice-kit', case)
        for name, retain in [('bench/pickaxe-stock.ts', True), ('bench/meal_direct.py', False),
                             ('runner/logout.ts', False), ('sdk/index.ts#BotSDK.sendTogglePrayer', False)]:
            original = data[name]
            try:
                data[name] = 'changed'
                self.assertEqual(before == self.scope.case_digest('ice-kit', case), retain)
            finally:
                data[name] = original
        self.assertNotEqual(before, self.scope.case_digest('ice-kit', dict(case, seed=99)))


@unittest.skipUnless(TYPESCRIPT, 'requires root TypeScript installation')
class CompilerTest(unittest.TestCase):
    def test_same_file_change_transitive_callback_and_recovery(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'task.ts').write_text("""
                import { SDK as Client } from './methods';
                const client = new Client();
                function recover() { client.prayer(); }
                function task() {
                    client.state();
                    if (process.env.STOP === 'preflight') return;
                    try { client.apply(); } catch { recover(); }
                }
                task();
            """)
            source = """export class SDK {
                state() { return 1; }
                prayer() { return 2; }
                apply() { return this.state(); }
                unused() { return 4; }
            }"""
            entries = [dict(id=step, script='task.ts', env='STOP', stop=step) for step in ('preflight', 'accept')]

            def analyze(text):
                (root / 'methods.ts').write_text(text)
                return graph(root, entries)['slices']

            before = analyze(source)
            after = analyze(source.replace('return 2;', 'return 22;').replace('return 4;', 'return 44;'))
            self.assertEqual(before['preflight'], after['preflight'])
            self.assertEqual(changes(before['accept'], after['accept']), ['methods.ts#SDK.prayer'])
            shared = analyze('// comment\n' + source.replace('return 1;', 'return 11;'))
            for step in before:
                self.assertEqual(changes(before[step], shared[step]), ['methods.ts#SDK.state'])
