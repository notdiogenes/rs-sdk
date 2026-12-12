"""Stage identities for finished campaigns. Full input locks still protect an active run."""
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys

from suite import GATE, ROOT, cohort_layout, load, plan, require, validate_spec

TOOLS = Path(__file__).resolve().parent
RUNNER = ('main.py', 'suite.py', 'local_game.py', 'seed.ts', 'logout.ts')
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


def fragments(spec, key):
    """Separate fixture definitions to explain which source, fault or transition changed."""
    cohort = spec['cohorts'][key]
    result = {'plan/' + key: fingerprint({k: v for k, v in cohort.items() if k != 'cases'})}
    result['order/' + key] = fingerprint([case['id'] for case in cohort['cases']])
    for case in cohort['cases']:
        result['case/' + key + '/' + case['id']] = fingerprint(case)
    for item in spec.get('itemFallbacks', []):
        if item['cohort'] == key:
            result[f"fallback/{key}/{item['itemId']}"] = fingerprint(item)
    return result


class Scopes:
    def __init__(self, suite, candidate, runtime=None, keys=None, *, spec=None):
        self.suite = suite.resolve()
        self.spec = spec if spec is not None else load(suite)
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
        self.runners = checked_paths(TOOLS, (*RUNNER, *ANALYZER))
        self.adapters = checked_paths(self.suite.parent, ['adapter.py', *spec.get('adapterFiles', [])])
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

    def observation(self, key, case, calls):
        unknown = sorted(set(calls) - self.inputs[key].keys())
        require(calls and not unknown, f"Missing or unpredicted SDK trace for {key}/{case['id']}: {unknown}")
        return sorted(set(calls))

    def require_pass(self, key, summary, env):
        require(summary.get('cohort') == key and summary.get('gate') == 'pass'
                and summary.get('unchanged') is True and summary.get('interrupted') is False
                and summary.get('failures') == summary.get('incomplete') == 0
                and summary.get('freshGatePasses') == summary.get('verified')
                and summary.get('verified', 0) >= GATE and summary.get('tickMs') == 400
                and summary.get('liteBackend') == 'bun', f'Missing complete fresh {key} pass')
        rows = plan(self.spec, key, summary['campaignSeed'])
        require(summary['verified'] == sum(c['outcome'] == 'pass' for c in rows)
                and summary.get('expectedBlocks') == sum(c['outcome'] == 'block' for c in rows),
                f'Incomplete coverage for {key}')
        require(summary.get('scope') == self.identity(key, env), f'{key} needs requalification')


def evidence(path):
    return load(path / 'summary.json' if path.is_dir() else path)

