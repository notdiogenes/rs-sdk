"""Stage identities for finished campaigns. Full input locks still protect an active run."""
import ast
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys

from suite import cohort_layout, load, load_suite, plan, require, validate_spec

TOOLS = Path(__file__).resolve().parent
RUNNER = ('main.py', 'suite.py', 'local_game.py', 'seed.ts', 'logout.ts', 'bench_resources.py')
ANALYZER = ('scopes.py', 'dependency-graph.mjs', 'observe-sdk.mjs')
VERSION = 1


def fingerprint(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def hashes(paths):
    return {name: sha256(path.read_bytes()).hexdigest() for name, path in paths.items()}


def checked_paths(root, names):
    paths = {}
    for name in names:
        path = (root / name).resolve()
        require(path.is_relative_to(root) and path.is_file(), f"Missing file {name} in {root}")
        paths[name] = path
    return paths


def graph(root, entries, extra=(), runtime=None):
    """Use the installed, lockfile-pinned TypeScript compiler. No code from the target is executed."""
    runtime = runtime or shutil.which('bun') or shutil.which('node')
    require(runtime, 'Install Bun and run bun install --frozen-lockfile at repository root')
    request = dict(root=str(root), entries=entries, extra=list(extra))
    result = subprocess.run([runtime, TOOLS / 'dependency-graph.mjs'], input=json.dumps(request),
                            text=True, stdout=subprocess.PIPE, check=True)
    return json.loads(result.stdout)


def engine_id(engine):
    # A new script commit can share identical engine, content, gateway and client trees.
    def git(*args):
        return subprocess.check_output(['git', '-C', engine, *args], text=True).strip()
    require(not git('status', '--porcelain', '--untracked-files=no', '--', 'server'),
            'Commit engine modifications or select a clean pinned engine')
    return git('rev-parse', 'HEAD:server')


def environment(bun, engine):
    return dict(serverTree=engine_id(engine), bun=subprocess.check_output([bun, '--version'], text=True).strip(),
                python=sys.version.split()[0])


def stages(spec):
    return spec.get('dependencyScopes', {}).get('stages', {})


def active(spec, key):
    return key != 'end-to-end' and all(s in stages(spec) for s in key.split('--'))


def changes(before, after):
    return sorted(k for k in before.keys() | after.keys() if before.get(k) != after.get(k))


def python_init(path):
    """Keep module effects, dispatch constants and decorated functions shared across imports."""
    module = ast.parse(path.read_text())
    for node in module.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and not node.decorator_list:
            node.body = []
    return fingerprint(ast.dump(module))


def qualification_inputs(item):
    if item.get("sourceCoverage") != "behavior":
        return item
    sources = [{k: v for k, v in source.items() if k != "pickupEvidence"}
               for source in item["sources"] if "case" in source]
    return dict(item, sources=sources)


def fragments(spec, key):
    """Separate fixture definitions to explain which source, fault or transition changed."""
    cohort = spec['cohorts'][key]
    result = {'plan/' + key: fingerprint({k: v for k, v in cohort.items() if k != 'cases'})}
    result['order/' + key] = fingerprint([case['id'] for case in cohort['cases']])
    for case in cohort['cases']:
        result['case/' + key + '/' + case['id']] = fingerprint(case)
    for item in spec.get('itemFallbacks', []):
        if item['cohort'] == key:
            item = qualification_inputs(item)
            if item["sources"]:
                result[f"fallback/{key}/{item['itemId']}"] = fingerprint(item)
    return result


class Scopes:
    def __init__(self, suite, candidate, runtime=None, keys=None, *, spec=None, tools=TOOLS):
        self.suite = suite.resolve()
        self.spec = spec if spec is not None else load_suite(suite)
        spec = self.spec
        validate_spec(spec)
        self.policy = spec['dependencyScopes']
        self.candidate = candidate.resolve()
        self.keys = list(keys or (k for k in cohort_layout(spec) if active(spec, k)))
        require(self.keys and all(active(spec, k) for k in self.keys), 'Undeclared stage scope')
        needed = sorted({step for key in self.keys for step in key.split('--')})
        self.env = self.policy['stopEnv']
        entries = [dict(id=step, script=spec['script'], env=self.env, stop=step,
                        always=self.policy.get('always', [])) for step in needed]
        declared = spec.get('checksumFiles', [])
        self.graph = graph(self.candidate, entries, [n for n in declared if n.endswith('.ts')], runtime)
        # The full graph guards source edits within a run, even for unlisted transitive modules.
        self.sources = checked_paths(self.candidate, self.graph['sources'])
        require(hashes(self.sources) == self.graph['sources'], 'Inputs changed during dependency analysis')
        # Impact analysis can read historical checkouts from before resource sampling.
        self.runners = checked_paths(tools, [name for name in RUNNER if name != 'bench_resources.py'
                                             or tools == TOOLS or (tools / name).is_file()])
        if (tools / 'scopes.py').exists():
            self.runners.update(checked_paths(tools, ANALYZER))
        self.adapters = checked_paths(self.suite.parent, ['adapter.py', *spec.get('adapterFiles', [])])
        # New local Python imports cannot silently escape the project manifest.
        for name, path in self.adapters.items():
            if path.suffix != '.py':
                continue
            for node in ast.walk(ast.parse(path.read_text())):
                modules = ([item.name for item in node.names] if isinstance(node, ast.Import) else
                           [node.module] if isinstance(node, ast.ImportFrom) and node.module else [])
                for module in modules:
                    filename = module.replace('.', '/') + '.py'
                    require(not (self.suite.parent / filename).is_file() or filename in self.adapters,
                            f'Undeclared project dependency {filename} in {name}')
        self.adapter_hashes = hashes(self.adapters)
        self.common = {'compiler': self.graph['version'], 'schema': VERSION, 'stopEnv': self.env,
                       'script': spec['script'], 'manifestVersion': spec['version']}
        self.common.update({'runner/' + k: v for k, v in hashes(self.runners).items()})
        # Non-code data and explicitly listed helpers outside the static graph remain shared.
        self.data = checked_paths(self.candidate, [n for n in declared if n not in self.sources] +
                                  [n for n in ('tsconfig.json', 'bun.lock', 'package.json')
                                   if (self.candidate / n).is_file()])
        self.common.update(hashes(self.data))
        assigned = list(stages(spec).values()) + list(self.policy.get('groups', {}).values())
        self.shared = self.adapters.keys() - set().union(*assigned)
        for name, path in self.adapters.items():
            if path.suffix == '.py' and name not in self.shared:
                self.common['init/' + name] = python_init(path)
        self.layout = cohort_layout(spec)
        self.inputs = {key: self._inputs(key) for key in needed}
        for key in self.keys:
            if key not in self.inputs:
                self.inputs[key] = self._inputs(key)

    def _inputs(self, key):
        spec, policy = self.spec, self.policy
        dependencies = self.common.copy()
        steps = self.layout[key][0]
        require(steps == key.split('--'), 'Invalid scope layout')
        if len(steps) == 2:
            for step in steps:
                dependencies.update(self.inputs[step])
                dependencies['parent/' + step] = fingerprint(self.inputs[step])
        else:
            dependencies.update(self.graph['slices'][key])
            checkpoint = next(c for c in spec['checkpoints'] if c['id'] == key)
            dependencies['stage/' + key] = fingerprint({k: v for k, v in checkpoint.items() if k != 'next'})
        files = self.shared.union(*(stages(spec)[step] for step in steps))
        for case in spec['cohorts'][key]['cases']:
            group = (case.get('fixture') or {}).get('group')
            files.update(policy.get('groups', {}).get(group, []))
        dependencies.update({'bench/' + name: self.adapter_hashes[name] for name in files})
        dependencies.update(fragments(spec, key))
        return dependencies

    def identity(self, key, env):
        inputs = self.inputs[key]
        return dict(version=VERSION, cohort=key, environment=env, digest=fingerprint(inputs),
                    parents={step: inputs['parent/' + step] for step in key.split('--') if step != key})

    def case_digest(self, key, case):
        """Targeted replays bind one exact fixture. A fresh gate still binds the entire plan."""
        if '--' in key:
            return fingerprint([self.inputs[key], case])
        groups = self.policy.get('groups', {})
        selected = set(groups.get(case['fixture'].get('group'), []))
        other = set().union(*groups.values()) - selected - set(stages(self.spec)[key])
        excluded = {'bench/' + f for f in other}
        relevant = {k: v for k, v in self.inputs[key].items()
                    if not k.startswith(('order/', 'case/', 'fallback/'))
                    and k not in excluded}
        sources = [qualification_inputs(item) for item in self.spec.get('itemFallbacks', [])
                   if item['cohort'] == key and any(src.get('case') == case['id'] for src in item['sources'])]
        return fingerprint([relevant, case, sources])

    def observation(self, key, case, calls):
        unknown = sorted(set(calls) - self.inputs[key].keys())
        require(calls and not unknown, f"Missing or unpredicted SDK trace for {key}/{case['id']}: {unknown}")
        return sorted(set(calls))

    def require_pass(self, key, summary, env):
        live = (summary.get('mode', 'realtime') == 'realtime' and summary.get('gate') == 'pass'
                and summary.get('tickMs') == 400)
        lockstep = (self.spec['kind'] == 'quest' and summary.get('mode') == 'lockstep'
                    and summary.get('gate') == 'lockstep-pass'
                    and summary.get('qualificationPolicy') == 'quest-lockstep-v1'
                    and summary.get('simulationTickMs') == 400 and summary.get('tickMs') is None
                    and summary.get('onlyCase') is None)
        require((live or lockstep) and not summary.get('faults') and not summary.get('coverageGaps')
                and summary.get('cohort') == key
                and summary.get('unchanged') is True and summary.get('interrupted') is False
                and summary.get('failures') == summary.get('incomplete') == 0
                and summary.get('freshGatePasses') == summary.get('verified')
                and summary.get('liteBackend') == 'bun', f'Missing complete fresh {key} pass')
        rows = plan(self.spec, key, summary['campaignSeed'])
        require(summary['verified'] == sum(c['outcome'] == 'pass' for c in rows)
                and summary.get('expectedBlocks') == sum(c['outcome'] == 'block' for c in rows),
                f'Incomplete coverage for {key}')
        require(summary.get('scope') == self.identity(key, env), f'{key} needs requalification')


def evidence(path):
    return load(path / 'summary.json' if path.is_dir() else path)
