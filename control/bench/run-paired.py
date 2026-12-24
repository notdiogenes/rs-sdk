#!/usr/bin/env python3
"""Run one local fleet at a time, alternating A/B order at each size."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import signal
import subprocess
import time

parser = argparse.ArgumentParser(description=__doc__)
for name in ('before', 'after', 'output'):
    parser.add_argument(name, type=Path)
opts = parser.parse_args()
out = opts.output.resolve()
out.mkdir(exist_ok=True, parents=True)
roots = {'before': opts.before.resolve(), 'after': opts.after.resolve()}
native = Path('server/lite-rust/target/release/lite-client-rust')
common = ['control/bench/active-fleet.ts', 'control/bench/active-fleet-worker.ts',
          'control/bench/route-server.ts', 'sdk/pathfinding-transport.ts', 'sdk/navgrid/planner-client.ts']
for path in common:
    if (roots['before']/path).read_bytes() != (roots['after']/path).read_bytes():
        raise SystemExit('Harness mismatch in ' + path)


def fingerprint(root):
    def sha(path):
        return hashlib.sha256((root/path).read_bytes()).hexdigest()
    changes = subprocess.check_output(['git', 'diff', '--binary', 'HEAD'], cwd=root)
    return dict(commit=subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip(),
                trackedPatch=hashlib.sha256(changes).hexdigest(), binary=sha(native),
                harness={f: sha(f) for f in common}, selector=sha('control/tasks/closest-npc.ts'))


def record(**event):
    event['time'] = time.time()
    with (out/'events.jsonl').open('a') as log:
        print(json.dumps(event), file=log)
    print(json.dumps(event), flush=True)


def invoke(name, root, size, workload, revision):
    directory = out/name
    directory.mkdir()
    samples = directory/'samples.jsonl'
    env = {**os.environ, 'RS_LITE_RUST_BIN': str(root/native), 'RS_FLEET_SHARED_TASKS': str(int(revision == 'after')),
           'RS_BENCH_FLEET_GATEWAY': '1', 'RS_BENCH_REQUIRE_PATCH': '1', 'RS_BENCH_PATHFINDER': '1',
           'RS_BENCH_TICKRATE': '400', 'RS_BENCH_SECONDS': '1800', 'RS_BENCH_WARMUP_SECONDS': '60',
           'RS_BENCH_SIZE': str(size), 'RS_BENCH_WORKLOAD': workload, 'RS_BENCH_SAMPLES': str(samples)}
    record(run=name, stage='launch')
    log = directory/'run.log'
    with log.open('wb') as output:
        proc = subprocess.Popen(['bun', '--no-env-file', 'control/bench/active-fleet.ts'], cwd=root,
                                stdout=output, stderr=subprocess.STDOUT, env=env, start_new_session=True)
        try:
            code = proc.wait(timeout=2400)
        finally:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                time.sleep(2)
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.wait()
    if code:
        raise RuntimeError(f'{name} exited {code}')
    summaries = [json.loads(line) for line in log.read_text().splitlines() if line.startswith('{"startedAt"')]
    if len(summaries) != 1:
        raise RuntimeError(f'{name} missing result')
    summary = summaries[0]
    rows = [json.loads(line) for line in samples.read_text().splitlines()]
    if not (summary['requestedSeconds'] == 1800 and summary['warmupSeconds'] == 60 and
            1800000 <= sum(r['elapsedMs'] for r in rows) < 1805000 and
            len(rows) == summary['sampleCount'] and summary['maxSampleGapMs'] <= 5000 and
            summary['workload'] == workload and summary['size'] == len(summary['results']) == size and
            summary['shared'] == (revision == 'after') and summary['sharedPathfinder'] and
            all(len(row['ticks']) == size for row in rows) and
            all(sum(s['kind'] == kind for s in summary['streams']) == size for kind in ('client', 'task')) and
            all(s['patches'] > 0 and s['resyncs'] == 0 for s in summary['streams'])):
        raise RuntimeError(f'{name} invalid measurement')
    (directory/'result.json').write_text(json.dumps(summary, indent=2) + '\n')
    stats = summary['resources']['total']
    record(run=name, stage='complete', seconds=summary['durationMs']/1000, samples=len(rows),
           cpu=stats['cpu']['timeWeightedMean'], rss=stats['rssMiB']['mean'],
           attempts=sum(a['attempts'] for a in summary['results']))


manifest = {key: fingerprint(root) for key, root in roots.items()}
identity = out/'identity.json'
if identity.exists() and json.loads(identity.read_text()) != manifest:
    raise SystemExit('Code changed. Select a fresh results directory.')
identity.write_text(json.dumps(manifest, indent=2) + '\n')
failed = []
for i, size in enumerate((9, 25, 50, 100)):
    for j, workload in enumerate(('ardougne', 'mixed')):
        order = ('before', 'after') if (i+j) % 2 == 0 else ('after', 'before')
        for revision in order:
            name = f'{workload}-{size:03}-{revision}'
            directory = out/name
            if (directory/'result.json').exists():
                continue
            if directory.exists():
                directory.rename(out/f'{name}-partial-{time.time_ns()}')
            try:
                invoke(name, roots[revision], size, workload, revision)
            except Exception as error:
                record(run=name, stage='failed', error=str(error))
                failed.append(name)
            time.sleep(3)
record(stage='finished', failed=failed)
raise SystemExit(bool(failed))
