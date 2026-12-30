"""Independent paired evaluation of three frozen Project Zero actors against Timed v12.

No training code, model selection or online updates. The Referee sees full outcomes,
while each fighter gets only the usual observations from the lockstep client.
"""

import argparse
import gzip
import hashlib
import json
from itertools import combinations, product
from pathlib import Path

import ice_duel_referee as ice
import timed_close as release
from arena import fleet_match, round_policy
from timed_close import STAFF, bt, common, ix

BASE = Path(__file__).resolve().parent / 'zero'
V12 = release.BASE / 'policies.json'
V12_HASH = 'ffb88d0fc0643638b237134523df7351c60f78a756827e79c527b2552d272eb9'
CHALLENGERS = ('pure', 'imitation', 'evolution')
ARMS = ('mirror', *CHALLENGERS)
BLOCKS = [bt.blocks(2147470000 + 500 * b, 64) for b in range(2)]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def freeze(base):
    data = {arm: (base / f'{arm}.json').read_bytes() for arm in CHALLENGERS}
    hashes = dict(timed=digest(V12.read_bytes()), **{k: digest(v) for k, v in data.items()})
    if hashes['timed'] != V12_HASH:
        raise ValueError('Timed v12 changed')
    return {k: json.loads(v) for k, v in data.items()}, hashes


def check_split(base, models):
    """Independently check the frozen choices and every development game seed."""
    selection = json.loads((base / 'selection.json').read_text())
    bench = json.loads((base / 'throughput.json').read_text())
    train = json.loads(gzip.decompress((base / 'training.json.gz').read_bytes()))
    valid = json.loads(gzip.decompress((base / 'validation.json.gz').read_bytes()))
    holdout = {s for _, _, s, _, _ in fixtures()}
    if any(r['seed'] in holdout for rec in train for r in rec['rows']) or any(
        r['seed'] in holdout for r in valid
    ):
        raise ValueError('Holdout reused in development')
    for pilot in [bench['single'], *bench['parallel']]:
        if holdout.intersection(range(pilot['first'], pilot['first'] + pilot['count'] // 2)):
            raise ValueError('Holdout reused in throughput measurement')
    for arm in CHALLENGERS:
        record = train[selection['winners'][arm]]
        if record['summary']['method'] != arm or record['checkpoint'] != models[arm]:
            raise ValueError('Unexpected finalist for ' + arm)


def schedule(cell, first, count, models):
    """Use the release fixture with the real v12 controller in the opposing seat."""
    dm = cell.startswith('deathmatch')
    mid = cell.endswith('22')
    plan = json.loads(V12.read_text())[cell[:-2]]
    games, nets = bt.games_for(
        cell, first, count, dict.fromkeys(ARMS, plan), {'timed': {'rivalPolicy': plan}}
    )
    gear, bot = fleet_match('timed', 50, True, dm, mid)
    policy = round_policy(bot['policy'], dm)
    if bot['generation'] != 12 or set(models) != set(CHALLENGERS):
        raise ValueError('Wrong roster')
    # team_study.batch adds the cell prefix to each network key, including
    # Project Zero checkpoints. It only prefixes agents[] in the game itself.
    nets.update({'zero-' + k: v for k, v in models.items()})
    for g in games:
        g['gear'] = [dict(k, spare=STAFF) for k in g['gear']]
        if g['candidate'] != 'mirror':
            g['zero'] = {'actor': f'{cell}-zero-{g["candidate"]}'}
        for i, key in [(g['side'], 'successor'), (1 - g['side'], 'rivalPolicy')]:
            kit = dict(gear[i], deep=True, deathmatch=dm, studyLevel=int(cell[-2:]))
            del kit['midReplay']
            actor = dict(g['mobile'][i], network=nets[g['agents'][i]], adaptive=g['encounter'][key])
            if g['safety'] != 50 or g['gear'][i] != kit or actor != policy:
                raise ValueError('Release kit or Timed controller mismatch')
    return games, nets


def verify_actor(sample, actor, ticks):
    if sample.get('zeroActor') != actor or sample.get('zeroSteps', 0) != (ticks if actor else 0):
        raise ValueError('Missing or unexpected policy decisions')


def collect(path, games, block):
    # Reuse the historical Referee's checks of attack rolls, spell costs,
    # freeze timing, damage and supplies for both Ancient fighters.
    rows = ice.measure(path, games)
    with gzip.open(path) as stream:
        for row, raw, game in zip(rows, map(json.loads, stream), games, strict=True):
            sample = raw['sample']
            frames = sample['frames']
            i = raw['side']
            actor = game.get('zero', {}).get('actor')
            verify_actor(sample, actor, raw['ticks'])
            if (
                len(frames) != raw['ticks'] + 1
                or frames[0][16:22] != [99, 2, 99, 2, 70, 70]
                or frames[-1][16:20:2] != raw['hp'][:: 1 - 2 * i]
                or any(
                    frames[h['tick'] + 1][6] != STAFF
                    for h in raw['rolls']
                    if h['side'] == i and h['style'] == 'barrage'
                )
            ):
                raise ValueError(('Incorrect resources or casting staff', row['seed'], i))
            row.update(
                block=block,
                steps=sample.get('zeroSteps', 0),
                mutual=int(all(raw['dead'])),
                endHP=frames[-1][16],
                endPrayer=frames[-1][20],
                rivalHP=frames[-1][18],
                rivalPrayer=frames[-1][21],
                lateDealt=sum(d for tick, d in raw['landed'][i] if tick > 30),
                lateTaken=sum(d for tick, d in raw['landed'][1 - i] if tick > 30),
                ownExit=int(raw['outcome'] == 'exit' and frames[-1][1] < 3520),
                covered=release.trial.coverage(raw),
            )
    return rows


def fixtures():
    for block, design in enumerate(BLOCKS):
        for cell, first, n in design:
            for seed, arm, side in product(range(first, first + n), ARMS, (0, 1)):
                yield block, cell, seed, arm, side


def check(rows):
    for r, key in zip(rows, fixtures(), strict=True):
        _, cell, _, arm, _ = key
        if (
            tuple(r[k] for k in ('block', 'cell', 'seed', 'arm', 'side')) != key
            or r['rival'] != 'timed'
            or not 0 < r['ticks'] <= 3000
            or r['steps'] != (0 if arm == 'mirror' else r['ticks'])
            or r['result'] not in ('ko', 'exit', 'draw', 'timeout')
            or any(r[k] not in (0, 1) for k in ('win', 'dead', 'mutual'))
            or int(r['result'] == 'ko') != r['win'] + r['dead']
            or r['mutual'] > r['dead']
            or r['utility'] != 5 * r['win'] + 4 * int(cell.startswith('escape') and not r['dead'])
            or not 0 <= r['covered'] <= r['ticks']
            or r['taken'] != r['oppDamage']
            or not 0 <= r['lateDealt'] <= r['damage']
            or not 0 <= r['lateTaken'] <= r['taken']
            or not 0 <= r['holds'] <= r['accurate'] <= r['casts']
            or not 0 <= r['oppHolds'] <= r['oppAccurate'] <= r['oppCasts']
            or not 0 <= r['meals'] <= 2
            or not 0 <= r['enemyMeals'] <= 2
            or r['stock'] != r['endHP'] - r['rivalHP'] + 20 * (r['enemyMeals'] - r['meals'])
        ):
            raise ValueError(('Invalid Referee record', key))


def compare(group, baseline):
    # A resampled seed carries both seats and every paired arm. Each
    # block/level contributes equal weight. No pooled Escape/Deathmatch score.
    other = {(r['seed'], r['side']): r for r in baseline}

    def delta(r):
        return (r['utility'] - other[r['seed'], r['side']]['utility']) / 5

    low, high = ice.interval(group, delta)
    return dict(
        **ice.compare(group, baseline),
        scoreChange=round(sum(map(delta, group)) / len(group), 5),
        scoreLow=low,
        scoreHigh=high,
    )


def tables(rows):
    scores, paired = [], []
    for block, cell in product(('both', 0, 1), ('escape', 'deathmatch', *ix.CELLS)):
        subset = [
            dict(r, cell=f'{r["cell"]}-{r["block"]}')
            for r in rows
            if (block == 'both' or r['block'] == block) and r['cell'].startswith(cell)
        ]
        groups = {arm: [r for r in subset if r['arm'] == arm] for arm in ARMS}
        for arm, group in groups.items():
            metrics = ice.score(group)
            for name in ('mutual', 'ownExit', 'damage', 'taken', 'steps'):
                metrics[name] = sum(r[name] for r in group)
            for name in ('endHP', 'endPrayer', 'rivalHP', 'rivalPrayer'):
                metrics[name] = round(sum(r[name] for r in group) / len(group), 4)
            ticks = sum(r['ticks'] for r in group)
            metrics['cooldownPct'] = round(100 * sum(r['covered'] for r in group) / ticks, 4)
            metrics['attackAttempts'] = metrics['magicAttempts'] + metrics['melee']
            metrics['damagePerAttack'] = common.rate(metrics['damage'], metrics['attackAttempts'])
            metrics['attacksPerMinute'] = common.rate(metrics['attackAttempts'], 0.4 * ticks, 60)
            late = sum(max(0, r['ticks'] - 30) for r in group)
            dealt = sum(r['lateDealt'] for r in group)
            metrics['openingDps'] = common.rate(metrics['damage'] - dealt, (ticks - late) * 0.4)
            metrics['lateDps'] = common.rate(dealt, late * 0.4)
            metrics['lateIncomingDps'] = common.rate(sum(r['lateTaken'] for r in group), late * 0.4)
            metrics['losses'] = metrics['deaths'] - metrics['mutual']
            metrics['nonKO'] = sum(r['result'] != 'ko' for r in group)
            scores.append(dict(block=block, cell=cell, arm=arm, rival='timed', **metrics))
        for ref, arm in combinations(ARMS, 2):
            paired.append(
                dict(
                    block=block, cell=cell, candidate=arm, reference=ref, **compare(groups[arm], groups[ref])
                )
            )
    return scores, paired


def report(folder=None, jobs=1, base=BASE):
    dest = base / 'referee'
    models, hashes = freeze(base)
    check_split(base, models)
    release.old.audit([release.FIT, release.VALID, *release.PANELS.values(), *BLOCKS])
    if folder:
        folder.mkdir(parents=True, exist_ok=False)
        (folder / 'frozen.json').write_text(json.dumps(hashes, indent=2) + '\n')
        rows = []
        for b, design in enumerate(BLOCKS):
            inputs = bt.batch(folder / str(b), 'zero', design, lambda *a: schedule(*a, models), jobs)
            rows.extend(collect(*inputs, b))
            print('Checked block', b, len(inputs[1]), 'starts', flush=True)
        if freeze(base)[1] != hashes:
            raise ValueError('Weights changed during evaluation')
    else:
        rows = common.read(dest)
    check(rows)
    scores, paired = tables(rows)
    data = common.csv_bytes(rows)
    summary = {
        'safety': 50,
        'opponent': 'timed',
        'weights': hashes,
        'blocks': BLOCKS,
        'sampling': 'Categorical, separate action RNG common to challengers per seed and seat',
        'intervals': 'Pointwise 95%, 5000 resamples of paired seeds within each block and level',
        'starts': len(rows),
        'seeds': len({r['seed'] for r in rows}),
        'ticks': sum(r['ticks'] for r in rows),
        'timeouts': sum(r['result'] == 'timeout' for r in rows),
        'startsSHA256': digest(data),
    }
    write = bool(folder and not dest.exists())
    if write:
        dest.mkdir()
        (dest / 'starts.csv.gz').write_bytes(gzip.compress(data, mtime=0))
    elif data != gzip.decompress((dest / 'starts.csv.gz').read_bytes()):
        raise ValueError('Replay differs from frozen starts')
    for name, table in [('scores', scores), ('paired', paired)]:
        ix.write_or_check(dest / (name + '.csv'), common.csv_bytes(table), write)
    ix.write_or_check(dest / 'study.json', (json.dumps(summary, indent=2) + '\n').encode(), write)
    print(summary, flush=True)
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        '--run', type=Path, help='Replay on a new local scratch path. Default audits saved results.'
    )
    parser.add_argument(
        '--models', type=Path, default=BASE, help='Frozen zero/ directory from project_zero.py'
    )
    parser.add_argument('--jobs', type=int, default=1, choices=range(1, 9))
    args = parser.parse_args()
    report(args.run.resolve() if args.run else None, args.jobs, args.models.resolve())
