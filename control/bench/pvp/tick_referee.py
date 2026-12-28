"""Independent paired tests of the frozen tick policy, including reactive Red attacks."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

import blue
from hybrid import GROUPS
from hybrid_report import totals
from referee import describe, paired
import tick_reply as train
import short_reply as short
import pivot
import rush_gate as gate

# These attacks and the reactive endings are absent from both searches.
RESERVED = ('7/counter/12/weapon', '8/flames/9/prayer', '6/wave/14/cast')
HISTORY = pivot.HISTORY
TEST = ('reserved', 'known', 'ordinary', *HISTORY)
PLAYERS = ('frontier', 'rush', 'darts', 'dynamic')
RESULTS = Path(__file__).with_name('tick-reply-results.json')


def fixtures(stage, model):
    deep, dm = not stage.endswith('1'), stage.startswith('deathmatch')
    frontier = blue.release('frontier', deep, dm)
    actors = {'frontier': frontier}
    if deep and not dm:
        actors.update(rush=short.fighter(short.BASE), darts=short.fighter('darts/normal'),
                      dynamic=train.policy(model['blue']['weights']))
    else:
        # All three escape specialists use the same fallback in these cells.
        actors['dynamic'] = frontier
    if stage in HISTORY:
        rivals = {name: blue.release(name, deep, dm) for name in GROUPS}
        direct = [(name, 'frontier') for name in actors if name != 'frontier']
        return pivot.schedule(994100000+32*HISTORY.index(stage), 32, actors, rivals, deep, dm, direct)
    first, rivals = {
        'reserved': (991100000, RESERVED),
        'known': (992100000, (train.BASE, train.WEAVE, model['red']['selected'])),
        'ordinary': (993100000, (pivot.OPEN,))
    }[stage]
    return train.schedule(first, 64, actors, rivals)


def play(root, jobs, model):
    for stage in TEST:
        pivot.collect(root, stage, fixtures(stage, model), jobs, size=1600)


def diagnostic(stage, model, distinct):
    if stage == 'distinct_test':
        actors = dict(frontier=blue.release('frontier', True, False), rush=short.fighter(short.BASE),
                      darts=short.fighter('darts/normal'), dynamic=train.policy(model['blue']['weights']))
        return train.schedule(996100000, 64, actors, [distinct['selected']])
    if stage != 'isolate':
        raise ValueError(stage)
    learned = model['blue']['weights']
    actors = dict(rush=short.fighter(short.BASE), dynamic=train.policy(learned))
    for name, disabled in [('attackOnly', 'protect'), ('prayerOnly', 'attack')]:
        masked = dict(learned)
        masked[disabled] = [[0]*len(row) for row in learned[disabled]]
        actors[name] = train.policy(masked)
    return train.schedule(995100000, 32, actors, [train.BASE, train.WEAVE])


DIAGNOSTICS = ('isolate', 'distinct_test')


def archive(stage):
    return gzip.decompress((train.HERE/'league'/f'tick-reply-{stage}.jsonl.gz').read_bytes())


def score(stage, model, distinct, raw):
    batch = diagnostic(stage, model, distinct) if stage in DIAGNOSTICS else fixtures(stage, model)
    rows = train.checked(raw, batch)
    seeds = sorted({k[0] for k in rows})
    players = list(dict.fromkeys(k[1] for k in rows))
    opponents = list(dict.fromkeys(k[2] for k in rows if k[2] != 'frontier'))
    n = len(seeds)
    weights = np.random.default_rng(235).multinomial(n, np.full(n, 1/n), 5000)

    def group(names, rivals, intervals=True):
        values, stats = {}, {}
        for a in names:
            fights = [[rows[s, a, b, i] for b in rivals for i in (0, 1)] for s in seeds]
            all_rows = [r for pair in fights for r in pair]
            tensor = values[a] = np.stack([totals(pair) for pair in fights])
            result = stats[a] = describe(tensor.sum(axis=0))
            result['activations'] = sum('reply' in r for r in all_rows)
            result['endSecond'] = dict(sorted(Counter(str(r['endSecond']) for r in all_rows if 'endSecond' in r).items()))
            decisions = [r['tickStats'] for r in all_rows if 'tickStats' in r]
            if decisions:
                result['recommendations'] = {k: np.sum([v[k] for v in decisions], axis=0).tolist()
                                             for k in decisions[0]}
            if 'frontier' in names:
                result['changedFromFrontier'] = sum(
                    not gate.same(r, rows[r['seed'], 'frontier', r['rival'], r['side']]) for r in all_rows)
                if stage in HISTORY and stage != 'escape30' and result['changedFromFrontier']:
                    raise ValueError('Frontier replay changed')
        differences = {b: paired(values['dynamic'], values[b], weights)
                       for b in names if b != 'dynamic' and intervals}
        return dict(fighters=stats, dynamicMinus=differences)

    result = dict(starts=len(rows), first=seeds[0], last=seeds[-1], opponents=opponents,
                  panel=group(players, opponents))
    if len(opponents) > 1:
        result['against'] = {b: group(players, [b], stage not in HISTORY) for b in opponents}
    if stage in HISTORY:
        result['direct'] = group(players[1:], ['frontier'], False)
    if stage == 'known':
        # Count actual outcome differences before treating a new label as a distinct test.
        result['redDifferences'] = {a: sum(not gate.same(rows[s, a, train.BASE, i], rows[s, a, opponents[-1], i])
                                            for s in seeds for i in (0, 1)) for a in players}
    return result


def report(model, distinct, raw):
    stages = (*TEST, *DIAGNOSTICS)
    data = {s: score(s, model, distinct, raw(s)) for s in stages}
    combined = {}
    for mode in ('escape', 'deathmatch'):
        logs = {s: list(map(json.loads, raw(s).splitlines())) for s in HISTORY if s.startswith(mode)}
        groups = combined[mode] = dict(panel={}, direct={})
        for actor in PLAYERS:
            fights = []
            for s, logs_s in logs.items():
                name = 'dynamic' if s != 'escape30' and actor in ('rush', 'darts') else actor
                fights.extend(r for r in logs_s if r['candidate'] == name)
            for kind in groups:
                part = [r for r in fights if (r['rival'] == 'frontier') == (kind == 'direct')]
                if part:
                    groups[kind][actor] = describe(totals(part))
    hashes = {s: hashlib.sha256(raw(s)).hexdigest() for s in (*train.TRAIN, 'distinct', *stages)}
    return dict(safety=50, simulated=sum(b['starts'] for b in data.values()), combined=combined,
                rawSha256=hashes, **data)


DISTINCT = train.HERE/'tick-red-distinct.json'


def rebuild(raw):
    def run(stage, batch):
        return train.checked(raw(stage), batch)
    model = train.fit_red(train.fit_blue(run), run)
    distinct = train.distinct_search(model, raw('screen'), run)
    return model, distinct


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'evaluate', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    if args.action == 'verify':
        model, distinct = rebuild(archive)
        if model != json.loads(train.MODEL.read_text()) or distinct != json.loads(DISTINCT.read_text()):
            raise ValueError('Changed training choices')
        results = report(model, distinct, archive)
        if results != json.loads(RESULTS.read_text()):
            raise ValueError('Changed evaluation')
        print('Reproduced the policies and', results['simulated'], 'evaluation starts')
        return
    if not args.root:
        parser.error('Use a fresh output directory')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if args.action == 'train':
        run = train.runner(root, args.jobs)
        model = train.fit_red(train.fit_blue(run), run)
        gate.save(root/train.MODEL.name, model)
        gate.save(root/DISTINCT.name, train.distinct_search(model, raw('screen'), run))
        return
    model = json.loads((root/train.MODEL.name).read_text())
    distinct = json.loads((root/DISTINCT.name).read_text())
    if model != json.loads(train.MODEL.read_text()) or distinct != json.loads(DISTINCT.read_text()):
        raise ValueError('Expected the frozen policies')
    play(root, args.jobs, model)
    for stage in DIAGNOSTICS:
        pivot.collect(root, stage, diagnostic(stage, model, distinct), args.jobs)
    gate.save(root/RESULTS.name, report(model, distinct, raw))


if __name__ == '__main__':
    main()
