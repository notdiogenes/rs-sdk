"""Safety-50 queue study. Only the candidate's Entangle scheduling changes."""
import argparse
import gzip
import json
from pathlib import Path

from matched import COUNT, MODELS, NETWORKS, SIGNAL, check_action, decision, episodes, starts, trial
from matched_report import same_fight

FIRST = 86500000
STRATEGIES = ('latest', 'retry', 'delay')
PANEL = (*MODELS, 'retry', 'delay')
BATCH = 1152


def schedule(m, arm, forced=False):
    if arm not in STRATEGIES:
        if forced or arm not in MODELS:
            raise ValueError(arm)
        return trial(m, arm)
    match = trial(m, 'bind' if forced else 'latest')
    i = m['side']
    actor = match['mobile'][i]
    timing = 'current' if arm == 'latest' else arm
    match['mobile'][i] = dict(actor, freeze=dict(actor['freeze'], queue=timing))
    return match


def smoke(root):
    # Previously evaluated seeds only. Verify that scheduling diagnostics
    # leave the unmodified controller's complete trajectory unchanged.
    from matched import FIRST as old
    ms = list(starts(old, 384))[:32]
    trials = [v for m in ms for v in (trial(m, 'latest'), *(schedule(m, a) for a in STRATEGIES))]
    stream = episodes(root, trials, 1, size=len(trials), networks=NETWORKS)
    retries = delays = 0
    for m in ms:
        plain, current, retry, delay = [next(stream)[1] for _ in range(4)]
        if not same_fight(plain, current):
            raise ValueError('Changed baseline')
        retries += 'retry' in retry['freezeLog'].get('queue', {})
        delays += not same_fight(current, delay)
    print('Verified', len(ms), 'original paths,', retries, 'retries and', delays, 'changed delayed paths')


def collect(root, jobs):
    matches = list(starts(FIRST, COUNT))
    offered = []
    for stage, arms, indices in [('panel', PANEL, range(len(matches))), ('forced', STRATEGIES, offered)]:
        work = [(i, a) for i in indices for a in arms]
        print(stage, len(work), 'rounds', flush=True)
        for start in range(0, len(work), BATCH):
            block = work[start:start+BATCH]
            trials = [schedule(matches[i], a, stage == 'forced') for i, a in block]
            stream = episodes(root, trials, min(len(block), jobs), size=BATCH, networks=NETWORKS)
            with gzip.open(root/f'{stage}-{start:05}.jsonl.gz', 'xt', compresslevel=1) as f:
                for (i, arm), (m, row) in zip(block, stream, strict=True):
                    d = decision(row, m['side'])
                    if stage == 'forced':
                        if not d or d['choice'] != 'bind' or d['tick'] != row['freezeLog'].get('tick'):
                            raise ValueError('Forced Entangle lost its decision')
                    elif arm == 'latest' and d:
                        check_action(SIGNAL, d)
                        offered.append(i)
                    f.write(json.dumps([i, arm, row], separators=(',', ':'))+'\n')
            print(stage, start+len(block), 'complete,', len(offered), 'first signals', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=4, choices=range(1, 9))
    parser.add_argument('--smoke', action='store_true')
    args = parser.parse_args()
    out = args.root.resolve()
    out.mkdir(mode=0o700)
    if args.smoke:
        smoke(out)
    else:
        collect(out, args.jobs)
