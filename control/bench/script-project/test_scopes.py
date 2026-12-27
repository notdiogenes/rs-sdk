"""Scope regressions for generated script projects. Compiler tests need the root Bun install."""
from copy import deepcopy
from functools import partial
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from impact import profile
from scopes import Scopes, active, changes, fingerprint, graph
from suite import ROOT, bootstrap, issue_body, load, plan, validate_spec, write
from test_suite import specification

TYPESCRIPT = (ROOT / 'node_modules/typescript').exists() and (shutil.which('bun') or shutil.which('node'))


def example(kind):
    spec = specification(kind)
    spec['adapterFiles'] = ['prepare.ts', 'work.py', 'shop.ts', 'stall.ts']
    spec['dependencyScopes'] = {
        'stopEnv': 'RS_BENCH_STOP',
        'stages': {'prepare': ['prepare.ts'], 'work': ['work.py'], 'finish': []},
        'groups': {'shop': ['shop.ts'], 'stall': ['stall.ts']},
    }
    return spec


class PolicyTest(unittest.TestCase):
    def test_project_missing_on_base_has_no_qualified_rows(self):
        with TemporaryDirectory() as folder:
            self.assertIsNone(profile(Path(folder), Path('new/suite.json'), {}, ['prepare']))

    def test_manual_and_generated_issues_cover_both_project_kinds(self):
        manual = (ROOT / '.github/ISSUE_TEMPLATE/script-project.md').read_text()
        for kind in ('quest', 'activity'):
            draft = issue_body(example(kind))
            for phrase in ("Seed a standalone stage", "**Required checks**", "## Stage and pair status"):
                line = next(row for row in manual.splitlines() if row.startswith(phrase))
                self.assertIn(line, draft)
            self.assertEqual(draft.count("## Stage and pair status"), 1)


    def test_unknown_stages_and_files_are_rejected(self):
        for stage, filename in [('unknown', 'prepare.ts'), ('work', 'untested.ts')]:
            spec = example('activity')
            spec['dependencyScopes']['stages'][stage] = [filename]
            with self.assertRaises(ValueError):
                validate_spec(spec)

    def test_legacy_undeclared_and_end_to_end_keep_full_validation(self):
        self.assertFalse(active(specification('quest'), 'prepare'))
        spec = example('quest')
        del spec['dependencyScopes']['stages']['finish']
        self.assertTrue(active(spec, 'prepare--work'))
        for key in ('finish', 'work--finish', 'end-to-end'):
            self.assertFalse(active(spec, key))


@unittest.skipUnless(TYPESCRIPT, 'requires root TypeScript installation')
class ProjectScopesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.root = root = Path(directory.name)
        spec = example('quest')
        project = bootstrap(spec, root)
        cls.suite = project / 'suite.json'
        manifest = load(cls.suite)
        for name in manifest['adapterFiles']:
            (project / name).write_text('')
        for cohort in manifest['cohorts'].values():
            for name, value in cohort['coverage'].items():
                if value is None:
                    cohort['coverage'][name] = {'inapplicable': 'Scope fixture'}
            for case in cohort['cases']:
                case['fixture'] = {'group': case['id'].split('-')[-1]}
        write(cls.suite, manifest)
        script = root / spec['script']
        script.parent.mkdir(parents=True)
        script.write_text("""
            import { BotSDK } from '../../sdk/index';
            const client = new BotSDK();
            function task() {
                client.read();
                if (process.env.RS_BENCH_STOP === 'prepare') return;
                try { client.work(); } catch { client.recover(); }
                if (process.env.RS_BENCH_STOP === 'work') return;
                client.finish();
            }
            task();
        """)
        (root / 'sdk').mkdir()
        (root / 'sdk/index.ts').write_text("""
            export class BotSDK {
                read() { return 1; }
                work() { return this.read(); }
                recover() { return 3; }
                finish() { return 4; }
            }
        """)
        cls.scope = Scopes(cls.suite, root)
        cls.proofs = cls.scope.inputs

    def test_stage_and_recovery_edges(self):
        for key, inputs in self.proofs.items():
            with self.subTest(cohort=key):
                self.assertIn('sdk/index.ts#BotSDK.read', inputs)
                self.assertEqual('sdk/index.ts#BotSDK.recover' in inputs, key != 'prepare')
                self.assertEqual('sdk/index.ts#BotSDK.finish' in inputs, 'finish' in key)
                self.assertEqual('bench/work.py' in inputs, 'work' in key)
                self.assertEqual('bench/prepare.ts' in inputs, 'prepare' in key)

    def test_transition_change_only_requalifies_that_pair(self):
        spec = deepcopy(self.scope.spec)
        pair = 'prepare--work'
        spec['cohorts'][pair]['cases'][0]['fixture']['new'] = True
        revised = Scopes(self.suite, self.root, spec=spec)
        self.assertEqual(changes(self.proofs, revised.inputs), [pair])
        self.assertEqual(changes(self.proofs[pair], revised.inputs[pair]), ['case/' + pair + '/clean'])

    def test_missing_unpredicted_and_repeat_calls(self):
        case = {'id': 'clean'}
        for calls in ([], ['sdk/index.ts#BotSDK.finish']):
            with self.assertRaises(ValueError):
                self.scope.observation('prepare', case, calls)
        method = 'sdk/index.ts#BotSDK.read'
        self.assertEqual(self.scope.observation('prepare', case, [method, method]), [method])

    def test_pairs_bind_both_individuals_and_transition(self):
        pair = 'prepare--work'
        for step in pair.split('--'):
            self.assertEqual(self.proofs[pair]['parent/' + step], fingerprint(self.proofs[step]))
        self.assertIn('plan/' + pair, self.proofs[pair])
        self.assertNotIn('plan/' + pair, self.proofs['work'])

    def test_replay_failure_or_mismatched_inputs_never_qualify(self):
        key, env = 'prepare', {'serverTree': 'one'}
        ok = dict(cohort=key, gate='pass', campaignSeed=123, verified=3, freshGatePasses=3,
                  failures=0, incomplete=0, unchanged=True, interrupted=False, tickMs=400,
                  expectedBlocks=0, liteBackend='bun', scope=self.scope.identity(key, env))
        self.scope.require_pass(key, ok, env)
        deterministic = dict(ok, tickMs=None, mode='lockstep', gate='lockstep-pass',
                             simulationTickMs=400, qualificationPolicy='quest-lockstep-v1', onlyCase=None)
        self.scope.require_pass(key, deterministic, env)
        for change in [dict(qualificationPolicy=None), dict(gate='simulation'), dict(onlyCase='clean'),
                       dict(simulationTickMs=200), dict(faults=['drop']), dict(freshGatePasses=0),
                       dict(coverageGaps=['compete']), dict(failures=1)]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.scope.require_pass(key, {**deterministic, **change}, env)
        # Clock policy stays native-only for repeatable activity scopes.
        with patch.dict(self.scope.spec, {'kind': 'activity'}), self.assertRaises(ValueError):
            self.scope.require_pass(key, deterministic, env)
        for change in [dict(mode="lockstep"), dict(faults=["drop"]), dict(gate="simulation"),
                       dict(gate='replay'), dict(failures=1), dict(incomplete=1), dict(expectedBlocks=4),
                       dict(unchanged=False), dict(interrupted=True), dict(freshGatePasses=2),
                       dict(verified=2, freshGatePasses=2),
                       dict(scope=self.scope.identity('work', env)), dict(scope=None)]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.scope.require_pass(key, {**ok, **change}, env)
        with self.assertRaises(ValueError):
            self.scope.require_pass(key, ok, {'serverTree': 'two'})

    def test_candidate_sources_do_not_change_a_representative_case_digest(self):
        spec = deepcopy(self.scope.spec)
        item = spec['itemFallbacks'][0]
        item['sourceCoverage'] = 'behavior'
        first, second = item['sources']
        first['behavior'] = 'shop-purchase'
        del second['case']
        second['candidateReason'] = 'Outside the supported route'
        spec['cohorts']['prepare']['cases'].pop()
        before = Scopes(self.suite, self.root, spec=deepcopy(spec))
        case = next(row for row in plan(before.spec, 'prepare', 123) if row['id'] == 'bread-shop')
        second['pickupEvidence'] = 'evidence/pickup.json'
        after = Scopes(self.suite, self.root, spec=spec)
        self.assertEqual(before.case_digest('prepare', case), after.case_digest('prepare', case))

    def test_targeted_replay_ignores_an_unrelated_supply_fixture_only(self):
        case = next(row for row in plan(self.scope.spec, 'prepare', 123) if row['fixture']['group'] == 'shop')
        data = self.proofs['prepare']
        before = self.scope.case_digest('prepare', case)
        for name, retain in [('bench/stall.ts', True), ('bench/shop.ts', False),
                             ('runner/logout.ts', False), ('sdk/index.ts#BotSDK.read', False)]:
            original = data[name]
            try:
                data[name] = 'changed'
                self.assertEqual(before == self.scope.case_digest('prepare', case), retain)
            finally:
                data[name] = original
        self.assertNotEqual(before, self.scope.case_digest('prepare', dict(case, seed=99)))


@unittest.skipUnless(TYPESCRIPT, 'requires root TypeScript installation')
class CompilerTest(unittest.TestCase):
    def test_unknown_import_cannot_be_treated_as_unchanged(self):
        for name, message in [("import './not-here';", 'Unresolved import'),
                              ("import(process.env.ADDON)", 'Dynamic module path')]:
            with self.subTest(name=name), TemporaryDirectory() as folder:
                root = Path(folder)
                (root / 'task.ts').write_text(name)
                capture = partial(subprocess.run, stderr=subprocess.PIPE)
                with patch('scopes.subprocess.run', capture), self.assertRaises(subprocess.CalledProcessError) as err:
                    graph(root, [dict(id='entry', script='task.ts')])
                self.assertIn(message, err.exception.stderr)

    def test_same_file_change_transitive_callback_and_recovery(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'task.ts').write_text("""
                import { SDK as Client } from './methods';
                const client = new Client();
                function recover() { client.prayer(); }
                function task() {
                    client.state();
                    if (process.env.STOP === 'prepare') return;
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
            entries = [dict(id=step, script='task.ts', env='STOP', stop=step) for step in ('prepare', 'work')]

            def analyze(text):
                (root / 'methods.ts').write_text(text)
                return graph(root, entries)['slices']

            before = analyze(source)
            after = analyze(source.replace('return 2;', 'return 22;').replace('return 4;', 'return 44;'))
            self.assertEqual(before['prepare'], after['prepare'])
            self.assertEqual(changes(before['work'], after['work']), ['methods.ts#SDK.prayer'])
            shared = analyze('// comment\n' + source.replace('return 1;', 'return 11;'))
            for step in before:
                self.assertEqual(changes(before[step], shared[step]), ['methods.ts#SDK.state'])
