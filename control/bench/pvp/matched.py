"""Held-out interception replays. Raw traces stay in a private run directory."""
import argparse
import gzip
import json
from pathlib import Path

from intercept import (COUNT, HERE, NETWORKS, RETEST_CONTROLS, check_action, episodes,
                       load, setup, starts, with_policy)

FIRST = 86400000
MODELS = (*RETEST_CONTROLS, 'latest')
PROBES = ('base', 'bind', 'chase', 'pure', 'wait1', 'wait2')
EARLY = load(HERE/'intercept-model.json')
SIGNAL = load(HERE/'intercept-signal-model.json')


def trial(m, arm):
    if arm in ('adaptive', 'full', 'neither'):
        match = setup(m, arm)
    else:
        plans = dict(early=EARLY, latest=SIGNAL,
                     pure=dict(signal=True, probe='chase', pure=True),
                     wait1=dict(SIGNAL, reconsider=1), wait2=dict(SIGNAL, reconsider=2))
        if arm in ('base', 'bind', 'chase'):
            plans[arm] = dict(signal=True, probe=arm)
        match = with_policy(m, plans[arm])
    return dict(match, measureCombat=True)


def decision(row, side):
    return row['step'][side].get('intercept')


def collect(root, jobs):
    root.mkdir(mode=0o700)
    matches = list(starts(FIRST, COUNT))
    offered = []
    for stage, arms, indices in [('models', MODELS, range(len(matches))), ('probes', PROBES, offered)]:
        work = [(i, arm) for i in indices for arm in arms]
        print(stage, len(work), 'fights', flush=True)
        for start in range(0, len(work), 768):
            block = work[start:start+768]
            trials = [trial(matches[i], arm) for i, arm in block]
            stream = episodes(root, trials, min(jobs, len(block)), size=768, networks=NETWORKS)
            path = root/f'{stage}-{start:05}.jsonl.gz'
            with gzip.open(path, 'xt', compresslevel=1) as f:
                for (i, arm), (m, row) in zip(block, stream, strict=True):
                    d = decision(row, m['side'])
                    if arm == 'latest' and d:
                        check_action(SIGNAL, d)
                        offered.append(i)
                    if arm == 'early' and d:
                        check_action(EARLY, d)
                    if arm in PROBES and not d:
                        raise ValueError('Missing matched decision')
                    f.write(json.dumps([i, arm, row], separators=(',', ':'))+'\n')
            print(stage, start+len(block), 'complete,', len(offered), 'offers', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=4, choices=range(1, 9))
    args = parser.parse_args()
    collect(args.root.resolve(), args.jobs)
