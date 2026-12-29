"""Prospective trigger selection and Arena qualification against released v9."""
import argparse
import gzip
import json
from itertools import combinations
from pathlib import Path

import interception as ix
from interception import common, standard, go

BASE = ix.BASE.parent / 'interceptor-v10'
RELEASE = BASE.parent / 'interceptor-model.json'
PARENT = ix.policies()
ARMS = ('adaptive', 'pressure', 'combined', 'interceptor')
OPTIONS = {'confirm': (3, 4, 2), 'four': (4, 3, 2), 'six': (6, 4, 2), 'sustain': (6, 6, 4)}


def candidate(key):
    t, w, r = OPTIONS[key]
    return ix.model(**PARENT['combined']['pressure'], retreat=dict(tiles=t, window=w, reverse=r))


def options():
    return dict(combined=PARENT['combined'], **{k: candidate(k) for k in OPTIONS})


def development():
    for j, p in enumerate(('field', 'south', 'native')):
        for k, cell in enumerate(go.CELLS[::2]):
            for block in (0, 1):
                yield p, cell, block, 1870000000 + j*10000 + k*1000 + block*100, 3


def cases():
    for j, panel in enumerate(('field', 'direct', 'south', 'native', 'plate')):
        for k, cell in enumerate(go.CELLS):
            if panel == 'south' and cell.startswith('deathmatch'):
                continue
            count = dict(field=16, direct=64, south=8, native=5, plate=5)[panel]
            for block in (0, 1):
                yield panel, cell, block, 1871000000 + j*10000 + k*1000 + block*100, count


def initial():
    # First rule rejected on matched gear. Retain every completed block.
    yield from (r for r in cases() if r[0] in ('field', 'direct'))


def audit():
    extra = [(s,n) for f in (development, cases, confirmation) for _,_,_,s,n in f()]
    ix.audit(extra+[(1872000000,6)])


def train(raw, jobs=6):
    audit()
    ix.run(raw, development, options(), jobs)


def metrics(rows):
    result = ix.metrics(rows)
    onset = [r['onset'] for r in rows if r['onset'] >= 0]
    result.update(triggered=len(onset), meanOnset=common.rate(sum(onset), len(onset)),
                  **{k: sum(r[k] for r in rows) for k in ('commits', 'returns', 'chaseTicks')})
    return result


def starts(raw, out, scenarios, models, name):
    path = out / name
    if raw:
        data = []
        for p, c, b, s, _ in scenarios():
            data.extend(standard.reduce_block(raw/f'{s}.gz', p, c, b, models, triggers=True))
    else:
        data = common.read(out, name)
    ix.verify_schedule(data, scenarios, models)
    for row in data:
        if row['commits'] - row['returns'] not in (0, 1) or (row['onset'] >= 0) != bool(row['commits']):
            raise ValueError('Inconsistent retreat history')
        if row['cell'].startswith('deathmatch') and row['commits']:
            raise ValueError('Retreat in Deathmatch')
    if raw:
        path.write_bytes(gzip.compress(common.csv_bytes(data), mtime=0))
    return data


def select(scores):
    # Weight each panel and depth equally. Penalize the worst gap below
    # the observer target on matched equipment. Prefer fewer exits on ties.
    def value(name):
        rows = [r for r in scores if r['arm']==name]
        if len(rows)!=6:
            raise ValueError('Missing development scores')
        floor = min(r['dps'] for r in rows if r['panel']=='field')
        return (sum(r['score'] for r in rows)/6 - max(0, go.TARGET-floor),
                -sum(r['rivalExits'] for r in rows))
    return max(OPTIONS, key=value)


def freeze(raw=None, out=BASE):
    out.mkdir(exist_ok=True, parents=True)
    data = starts(raw, out, development, options(), 'development.csv.gz')
    scores = list(common.group_rows(data, metrics=metrics))
    winner = select(scores)
    models = {k:PARENT[k] for k in ARMS[:-1]}
    models['interceptor'] = candidate(winner)
    ix.write_or_check(out/'training.csv', common.csv_bytes(scores), raw is not None)
    ix.write_or_check(out/'policies.json', (json.dumps(models, indent=2)+'\n').encode(), raw is not None)
    print('Selected', winner, 'on', len(data), 'development starts', flush=True)
    return models


def benchmark(raw, out=BASE, jobs=6):
    audit()
    models = freeze(None, out)
    file = raw/'interceptor-v10.json'
    raw.mkdir(parents=True, exist_ok=True)
    if file.exists() and json.loads(file.read_text())!=models:
        raise ValueError('Use an empty scratch folder for new models')
    file.write_text(json.dumps(models,indent=2)+'\n')
    ix.run(raw, initial, models, jobs)


def validate_dm(rows):
    # Chasing is Escape-only. Exact, per-start equality including side and rival.
    previous = {}
    for row in rows:
        if row['cell'].startswith('deathmatch'):
            key = (row['seed'], row['side'], row['rival'])
            if row['arm']=='pressure':
                previous[key] = row
            if row['arm'] in ('combined', 'interceptor') and dict(row,arm='pressure') != previous[key]:
                raise ValueError(f'Deathmatch changed at {key}')


def qualify(scores):
    table = {(r['panel'],r['cell'],r['arm']):r for r in scores}
    decision = {}
    for c in go.CELLS:
        ref = table['field',c,'adaptive']
        r = table['field',c,'interceptor']
        direct = table['direct',c,'interceptor']
        decision[c] = dict(target=r['dps']>go.TARGET, score=r['score']>=ref['score']-.02,
                           majority=direct['wins']*2>direct['starts'])
        if c.startswith('escape') and ('south',c,'interceptor') in table:
            decision[c]['runners'] = table['south',c,'interceptor']['rivalExits'] < table['south',c,'adaptive']['rivalExits']
        decision[c]['noTimeout'] = all(not v['timeout'] for (p,cell,arm),v in table.items()
                                       if cell==c and arm=='interceptor')
    return decision


def exit_breakdown(rows):
    # The historical rivalExits field includes boundary crossings during a KO.
    groups = {}
    for row in rows:
        key = row['panel'], row['cell'], row['arm']
        groups.setdefault(key, []).append(row)
    for (panel, cell, arm), group in groups.items():
        if cell.startswith('deathmatch'):
            continue
        cross = [r for r in group if r['enemyExit']]
        escaped = sum(r['result']=='exit' for r in cross)
        yield dict(panel=panel, cell=cell, arm=arm, starts=len(group),
                   crossings=len(cross), exitOutcomes=escaped,
                   exitPct=common.rate(escaped,len(group),100),
                   crossingKOs=sum(r['result']=='ko' for r in cross),
                   draws=sum(r['result']=='draw' for r in group))


def scorecards(rows, scenarios=cases):
    scores = list(common.group_rows(rows, metrics=metrics))
    yield 'scores', scores
    yield 'exits', list(exit_breakdown(rows))
    yield 'differences', list(ix.differences(scores))
    yield 'blocks', list(common.group_rows(rows, True, metrics))
    groups = {}
    for r in rows:
        groups.setdefault((r['panel'], r['cell'], r['arm'], r['rival']), []).append(r)
    yield 'rivals', [dict(panel=p,cell=c,arm=a,rival=k,**metrics(group))
                     for (p,c,a,k),group in groups.items()]
    yield 'paired', list(common.effects(rows, scenarios, lambda p,c:list(combinations(ARMS,2)),
                                        lambda p,c: ARMS, extra=True))


def report(raw=None, out=BASE, *, final=False):
    audit()
    models = freeze(None, out)
    scenarios, filename = initial, 'interceptor-v10.json'
    if final:
        models = revision(models)
        scenarios, filename = confirmation, 'confirmation.json'
        out = out/'final'
        out.mkdir(exist_ok=True)
        ix.write_or_check(out/'policies.json', (json.dumps(models,indent=2)+'\n').encode(), raw is not None)
    if raw and json.loads((raw/filename).read_text())!=models:
        raise ValueError('Model changed after development')
    rows = starts(raw, out, scenarios, models, 'starts.csv.gz')
    validate_dm(rows)
    for name, data in scorecards(rows, scenarios):
        ix.write_or_check(out/(name+'.csv'), common.csv_bytes(data), raw is not None)
        if name=='scores':
            decision = qualify(data)
    ix.write_or_check(out/'qualification.json', (json.dumps(decision,indent=2)+'\n').encode(), raw is not None)
    print(len(rows), 'held-out starts,', len({r['seed'] for r in rows}), 'seeds,',
          sum(r['ticks'] for r in rows), 'ticks', decision, flush=True)
    return all(all(criteria.values()) for criteria in decision.values())


FINAL = BASE / 'final'


def confirmation():
    for p, c, b, s, n in cases():
        yield p, c, b, s + 2000000, n


def revision(models):
    previous = models['interceptor']['pressure']
    rule = dict(previous['retreat'], returnMargin=1)
    return dict(models, interceptor=ix.model(**dict(previous, retreat=rule)))


def confirm(raw, out=BASE, jobs=6):
    audit()
    models = revision(freeze(None, out))
    raw.mkdir(parents=True, exist_ok=True)
    path = raw/'confirmation.json'
    if path.exists() and json.loads(path.read_text()) != models:
        raise ValueError('Revised model mismatch')
    path.write_text(json.dumps(models, indent=2)+'\n')
    ix.run(raw, confirmation, models, jobs)


def failure_cases():
    yield from (row for row in cases() if row[:2]==('field','escape30'))


def diagnose(raw=None, out=BASE, jobs=3):
    # Reproduce the failure with only the cancellation rule changed.
    # These same-seed replays never enter the revised qualification.
    models = freeze(None, out)
    compare = dict(first=models['interceptor'], revised=revision(models)['interceptor'])
    if raw:
        raw = raw/'diagnostic'
        ix.run(raw, failure_cases, compare, jobs)
    data = starts(raw, out, failure_cases, compare, 'diagnostic.csv.gz')
    scores = list(common.group_rows(data, metrics=metrics))
    ix.write_or_check(out/'diagnostic.csv', common.csv_bytes(scores), raw is not None)
    print([(r['arm'],r['wins'],r['lost'],r['returns'],r['score']) for r in scores], flush=True)
    return scores


def replay(root, out=BASE):
    from sara_replay import suite
    audit()
    suite(root, candidate=revision(freeze(None,out))['interceptor'], first=1872000000)


def verify_replay(path):
    results = json.loads(path.read_text())
    expected = [(level, mode, None) for level in (30,22) for mode in ('escape','deathmatch')]
    expected.extend([(30,'escape','immediate'), (22,'escape','short')])
    for index, (r, case) in enumerate(zip(results, expected, strict=True)):
        if ((r['level'],r['mode'],r['runner'])!=case or r['seed']!=1872000000+index
                or r['frames']<=0 or r['auxiliary']<=0):
            raise ValueError('Unexpected Lite comparison')
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', nargs='?', default='verify',
                        choices=('train','first','confirm','diagnose','replay','rebuild','verify'))
    parser.add_argument('--raw', type=Path, help='Scratch folder for local server traces')
    parser.add_argument('--output', type=Path, default=BASE)
    parser.add_argument('--jobs', type=int, choices=range(1,9), default=6)
    args = parser.parse_args()
    if args.stage != 'verify' and not args.raw:
        parser.error('--raw is required for simulating and rebuilding')
    raw = args.raw.resolve() if args.raw else None
    out = args.output
    if args.stage=='train':
        train(raw, args.jobs)
        freeze(raw, out)
    elif args.stage=='first':
        benchmark(raw, out, args.jobs)
        report(raw, out)
    elif args.stage=='confirm':
        confirm(raw, out, args.jobs)
        report(raw, out, final=True)
    elif args.stage=='diagnose':
        diagnose(raw, out, args.jobs)
    elif args.stage=='replay':
        root = raw/'replay'
        replay(root, out)
        verify_replay(root/'replay.json')
        (out/'final').mkdir(exist_ok=True)
        (out/'final'/'replay.json').write_bytes((root/'replay.json').read_bytes())
    else:
        source = raw if args.stage=='rebuild' else None
        freeze(source, out)
        report(source, out)
        diagnose(source, out)
        passed = report(source, out, final=True)
        replay_path = out/'final'/'replay.json'
        if source:
            replay_path.write_bytes((source/'replay'/'replay.json').read_bytes())
        verify_replay(replay_path)
        if not passed:
            raise SystemExit('Did not qualify')
        print('Qualified')
