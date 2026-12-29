"""Paired safety-50 comparisons with the released Saradomin Adaptive."""
import argparse
import gzip
from itertools import combinations
import json
from pathlib import Path

import goondelf as go
import adaptive_v9_report as standard
from adaptive_v9_report import common
from loadouts import GOONDELF

BASE = go.BASE.parent / 'interception'
V9 = json.loads((go.BASE.parent / 'adaptive-sara-model.json').read_text())
CELLS = go.CELLS
ARMS = ('adaptive', 'pressure', 'intercept', 'combined')


def model(**changes):
    return dict(V9, pressure=dict(V9['pressure'], **changes))


def schedule(panel, cell, first, count, policies):
    if panel not in ('native', 'field', 'plate', 'direct', 'south') or cell not in CELLS:
        raise ValueError('Unknown comparison')
    dm, level = cell.startswith('deathmatch'), int(cell[-2:])
    if panel == 'south' and dm:
        raise ValueError('Runner tests require Escape')
    kit = dict(GOONDELF, deep=True, deathmatch=dm, studyLevel=level)
    lineup, field, _ = go.v9.prev.v8.fixtures(cell.replace('22', '30'))
    field['pursuit'] = lineup['selective']
    actor = (kit, lineup['selective'][1])
    if panel == 'direct':
        foes = {'released': actor}
    elif panel == 'south':
        foes = {f'{r}/{p}': actor for r, p in go.v9.prev.v8.PROFILES}
    else:
        foes = {}
        for name in go.RIVALS:
            gear, plan = field[name]
            other = kit if panel == 'field' else dict(gear, studyLevel=level)
            if panel == 'plate':
                other = dict(other, worn={**gear['worn'], '4': 3140, '7': 4087})
            foes[name] = (other, plan)
    games, nets = go.v9.pivot.schedule(first, count, dict.fromkeys(policies, actor), foes, True, dm)
    for g in games:
        spec = dict(technique='control', panel='duel', successor=policies[g['candidate']])
        if panel == 'direct':
            spec.update(rivalPolicy=V9)
        if panel == 'south':
            spec.update(panel='south')
            runner, prayer = g['rival'].split('/')
            g['breakaway'] = dict(strategy='frontier', runner=runner, prayer=prayer)
        g.update(encounter=spec, measureCombat=True, recordDamage=True, recordTimeout=True)
    return games, nets


def duel_options():
    return dict(adaptive=V9, close=model(closeGuard=True),
                instant=model(guardTicks=1), steady=model(guardTicks=3),
                both=model(guardTicks=1, closeGuard=True), patient=model(guardTicks=3, closeGuard=True))


def duel_cases():
    for j, panel in enumerate(('native', 'direct', 'field', 'plate')):
        for block in (0, 1):
            yield panel, 'deathmatch30', block, 1860000000 + j*1000 + block*100, 24 if panel=='direct' else 3


def run(folder, cases, policies, jobs=6):
    go.v9.prior.run_blocks(folder, jobs, None, cases, lambda *a: schedule(*a, policies))


def chase_options():
    variants = {
        'rush': (0, 0, 'never', False),
        'lane': (5, 4, 'never', True),
        'weave': (5, 4, 'guard', True),
        'attack': (5, 3, 'guard', False),
        'short': (2, 2, 'guard', True),
        'magic': (5, 4, 'always', True),
    }
    return dict(adaptive=V9, **{
        k: model(intercept=dict(lead=n, prepare=t, strike=s, reserve=r))
        for k, (n, t, s, r) in variants.items()
    })


def chase_cases():
    for j, cell in enumerate(CELLS[::2]):
        for block in (0, 1):
            yield 'south', cell, block, 1860100000 + j*1000 + block*100, 4


def wait_options():
    return dict(adaptive=V9, **{f'wait{t}': model(closeGuard=True, guardTicks=t) for t in (3, 5, 7, 10, 16)})


def wait_cases():
    for j, panel in enumerate(('field', 'native', 'plate', 'direct')):
        for block in (0, 1):
            yield panel, 'escape22', block, 1860200000 + j*1000 + block*100, 24 if panel=='direct' else 3


def cases():
    # 256 starts per arm against Adaptive and 288 per arm per nine-rival panel.
    for j, panel in enumerate(('direct', 'native', 'south', 'plate', 'field')):
        for k, cell in enumerate(CELLS):
            if panel == 'south' and cell.startswith('deathmatch'):
                continue
            for block in (0, 1):
                yield panel, cell, block, 1861000000 + j*10000 + k*1000 + block*100, 64 if panel=='direct' else 8


def audit(extra=()):
    sets = [(s, n) for f in (go.prev.stairs.cases, go.prev.cases, go.train_cases, go.all_cases,
                             duel_cases, chase_cases, wait_cases, cases)
            for _, _, _, s, n in f()]
    go.v9.audit(sets + list(extra) + [(1850000000, 1), (1850000010, 1), (1850001000, 1), (1850001100, 1), (1853000000, 6), (1862000000, 6)])


def policies():
    pressure = wait_options()['wait5']
    intercept = chase_options()['rush']
    combined = model(**dict(pressure['pressure'], intercept=intercept['pressure']['intercept']))
    return dict(adaptive=V9, pressure=pressure, intercept=intercept, combined=combined)


def benchmark(raw, jobs=6):
    audit()
    raw.mkdir(exist_ok=True, parents=True)
    frozen = raw / 'interception.json'
    if frozen.exists() and json.loads(frozen.read_text()) != policies():
        raise ValueError('Choose an empty raw folder for a different policy')
    frozen.write_text(json.dumps(policies(), indent=2)+'\n')
    run(raw, cases, policies(), jobs)


def verify_schedule(rows, scenarios, models):
    standard.validate(rows, models, scenarios, lambda *a: schedule(*a, models))
    # The two pursuit variants must make no difference in KO-only rounds.
    if scenarios is cases:
        prior = {}
        for row in rows:
            if not row['cell'].startswith('deathmatch'):
                continue
            key = row['seed'], row['side'], row['rival']
            original = {'intercept': 'adaptive', 'combined': 'pressure'}.get(row['arm'])
            if original is None:
                prior[key, row['arm']] = row
            elif dict(row, arm=original) != prior[key, original]:
                raise ValueError(f'Interception changed a Deathmatch start {key}')


def reduce(raw, scenarios, models):
    rows = []
    for p, c, block, seed, _ in scenarios():
        file = raw / f'{seed}.gz'
        rows.extend(standard.reduce_block(file, p, c, block, policy_arms=models))
        print('Scored', p, c, block+1, len(rows), flush=True)
    verify_schedule(rows, scenarios, models)
    return rows


def metrics(rows):
    r = standard.metrics(rows)
    r.update(strikeRolls=r['spellRolls']-r['flames']-r['wave']-r['casts'],
             vsTarget=round(r['dps']-go.TARGET, 5))
    return r


def differences(scores):
    base = {(r['panel'], r['cell']): r for r in scores if r['arm']=='adaptive'}
    for row in scores:
        if row['arm'] == 'adaptive':
            continue
        ref = base[row['panel'], row['cell']]
        yield {k: v if k in ('panel', 'cell', 'arm') else
               None if v is None or ref[k] is None else round(v-ref[k], 5)
               for k, v in row.items()}


DEVELOPMENT = ((duel_cases, duel_options), (chase_cases, chase_options), (wait_cases, wait_options))


def development(raw, out=BASE):
    if raw:
        starts = [row for scenarios, options in DEVELOPMENT for row in reduce(raw, scenarios, options())]
        (out/'development.csv.gz').write_bytes(gzip.compress(common.csv_bytes(starts), mtime=0))
    else:
        starts = common.read(out, 'development.csv.gz')
        checked = 0
        for scenarios, options in DEVELOPMENT:
            selected = {(p, c) for p, c, *_ in scenarios()}
            subset = [r for r in starts if (r['panel'], r['cell']) in selected]
            verify_schedule(subset, scenarios, options())
            checked += len(subset)
        if checked != len(starts):
            raise ValueError('Extra development starts')
    return list(common.group_rows(starts, metrics=metrics))


def write_or_check(file, data, write):
    if write:
        file.write_bytes(data)
    elif file.read_bytes() != data:
        raise ValueError('Scorecard mismatch in ' + file.name)


def tables(rows):
    scores = list(common.group_rows(rows, metrics=metrics))
    def pairs(panel, cell):
        return list(combinations(ARMS, 2))
    yield 'scores', scores
    yield 'differences', list(differences(scores))
    yield 'rivals', standard.by_rival(rows)
    yield 'blocks', list(common.group_rows(rows, True, metrics))
    yield 'paired', list(common.effects(rows, cases, pairs, lambda p, c: ARMS, extra=True))


def report(raw=None, out=BASE):
    audit()
    out.mkdir(parents=True, exist_ok=True)
    write = raw is not None
    model = policies()
    if write and json.loads((raw/'interception.json').read_text()) != model:
        raise ValueError('Frozen policy mismatch')
    write_or_check(out/'policies.json', (json.dumps(model, indent=2)+'\n').encode(), write)
    write_or_check(out/'training.csv', common.csv_bytes(development(raw, out)), write)
    if write:
        rows = reduce(raw, cases, model)
        (out/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows), mtime=0))
    else:
        rows = common.read(out)
        verify_schedule(rows, cases, model)
    for name, data in tables(rows):
        write_or_check(out/(name+'.csv'), common.csv_bytes(data), write)
    print(len(rows), 'held-out starts,', len({r['seed'] for r in rows}), 'seeds,',
          sum(r['ticks'] for r in rows), 'ticks', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', nargs='?', choices=('verify', 'train', 'benchmark', 'rebuild', 'replay'), default='verify')
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=6)
    parser.add_argument('--raw', type=Path)
    parser.add_argument('--output', type=Path, default=BASE)
    args = parser.parse_args()
    if args.stage != 'verify' and args.raw is None:
        parser.error('Supply --raw for the local server traces')
    folder = args.raw.resolve() if args.raw else None
    if args.stage == 'replay':
        from sara_replay import suite
        audit()
        suite(folder, candidate=policies()['combined'], first=1862000000)
    elif args.stage == 'train':
        audit()
        for scenarios, options in DEVELOPMENT:
            run(folder, scenarios, options(), args.jobs)
    else:
        if args.stage == 'benchmark':
            benchmark(folder, args.jobs)
        report(None if args.stage=='verify' else folder, args.output)
