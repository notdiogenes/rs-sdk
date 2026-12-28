"""Check the frozen Blue 2 actor and independently recount a published confirmation."""
from argparse import ArgumentParser
from hashlib import sha256
import gzip
from itertools import product
import json
from pathlib import Path

MODEL_SHA = '0ce6513845bf933f97200881061053eb290164c9a49181d471ec85abae636715'
# Hash the complete kit, policy and detached network in that order.
FROZEN = {
    'escape/1': {
        'blue': 'b241c2901228ebe24cbbca5c2fc6a4c819bfdc309307568c8bfd88a991d79025',
        'frontier': '2399dbd92092ab62cc1bebe43e2a1bc339b64489e4f6dc0c8366f7e01aa3f4d2'},
    'escape/30': {
        'blue': '15bfc304d158ecd60370b4c7f2065e235a20ce0d5464f313db19896fa69bcb06',
        'frontier': '86c558cb8a29a467bd50a22e2c3b2cfcc4e75a9ee34daa51071d4be59d0c3fbe'},
    'deathmatch/1': {
        'blue': '16286cc564980f3ad9b3a1fd484193c67bf5640c65c5d3d20f65d878d6ff2838',
        'frontier': 'a6ee28537aa91f47764fbed19bfc96ed38ac0ac212d9d19474cb976cfdba095c'},
    'deathmatch/30': {
        'blue': 'bbea2deefaa48e73e84c22a68637e86e82159c2320210dfc3b8cb5612438a290',
        'frontier': 'bbea2deefaa48e73e84c22a68637e86e82159c2320210dfc3b8cb5612438a290'},
}
PLAYERS = ('blue', 'frontier')
HISTORY = ('feint', 'field', 'tri', 'mixed', 'bis')
DEPTH_N = 64


def check(condition, message):
    if not condition:
        raise ValueError(message)


def fingerprint(kit, plan):
    body = dict(plan)
    net = body.pop('network')
    data = json.dumps([kit, body, net], sort_keys=True, separators=(',', ':'))
    return sha256(data.encode()).hexdigest()


def freeze():
    import arena
    import blue

    check(sha256(blue.checkpoint(2).read_bytes()).hexdigest() == MODEL_SHA, 'Blue 2 file changed')
    for ctx, expected in FROZEN.items():
        deep, dm = ctx.endswith('/30'), ctx.startswith('deathmatch/')
        kits, actor = arena.fleet_match('frontier', 50, deep, dm)
        base = arena.round_policy(actor['policy'], dm)
        kit, plan = blue.policy(deep, dm)
        check(kit == dict(kits[1], deep=deep, deathmatch=dm), f'Kit changed in {ctx}')
        check(dict(plan, tickRows=base['tickRows']) == base, f'Unexpected policy change in {ctx}')
        check(fingerprint(kit, base) == expected['frontier'], f'Frontier changed in {ctx}')
        check(fingerprint(kit, plan) == expected['blue'], f'Blue changed in {ctx}')
        name = 'frontier' if dm and deep else 'sustain'
        check(blue.selection(2, deep, dm) == name, f'Choice changed in {ctx}')


def recount(rows, published):
    wins = losses = mutual = exits = separation = ticks = dealt = taken = poison = incoming = 0
    for row in rows:
        own, other = row['dead']
        wins += other and not own
        losses += own and not other
        mutual += own and other
        exits += row['result'] == 'exit'
        separation += row['result'] == 'draw'
        ticks += row['ticks']
        dealt += row['direct'][0]
        taken += row['direct'][1]
        poison += row['poison'][0]
        incoming += row['poison'][1]
    n = len(rows)
    survived = n - losses - mutual
    seconds = ticks * .4
    computed = dict(starts=n, wins=wins, losses=losses, draws=mutual+exits+separation, mutual=mutual,
                    exits=exits, separation=separation, ticks=ticks, dealt=dealt, taken=taken,
                    poisonDealt=poison, poisonTaken=incoming, winPct=100*wins/n, survivalPct=100*survived/n,
                    utility50=(wins + .8*survived)/n, dps=dealt/seconds, incomingDps=taken/seconds,
                    withPoison=(dealt+poison)/seconds)
    for field, value in computed.items():
        check(abs(published[field]-value) <= 0.00000051, f'Mismatch for {field} in {n} starts')
    return computed


def verify_difference(a, b, weights, published):
    """Recreate the paired resampling directly from seat outcomes and damage."""
    import numpy as np

    def rates(rows, reverse=False):
        own, foe = (1, 0) if reverse else (0, 1)
        values = [[not r['dead'][own] and r['dead'][foe], not r['dead'][own], r['ticks'],
                   r['direct'][own], r['direct'][foe], r['poison'][own]] for r in rows]
        grouped = np.asarray(values).reshape(2*DEPTH_N, -1, 6).sum(axis=1)
        wins, alive, ticks, dealt, taken, poison = (weights @ grouped).T
        seconds = ticks * .4
        return dict(winPct=100*wins/len(rows), survivalPct=100*alive/len(rows),
                    utility50=(wins+.8*alive)/len(rows), dps=dealt/seconds,
                    incomingDps=taken/seconds, withPoison=(dealt+poison)/seconds)

    first, second = rates(a), rates(b) if b is not None else rates(a, reverse=True)
    for field in first:
        delta = first[field] - second[field]
        target = published[field]
        check(abs(delta[0] - target['delta']) <= 0.00000051, f'Difference for {field}')
        limits = np.percentile(delta[1:], [2.5, 97.5])
        check(max(abs(limits - target['interval95'])) <= 0.00000051, f'Interval for {field}')


def audit(raw, report):
    import numpy as np

    check(sha256(raw).hexdigest() == report['rawSha256'], 'Published raw digest mismatch')
    check(report['policySha256'] == FROZEN, 'Unexpected actor in published results')
    check(report['safety'] == 50 and report['seedsPerDepthAndMode'] == DEPTH_N, 'Unexpected design')
    first = report['firstSeed']
    check(report['stage'] == 'confirmation' and report['lastSeed'] == first+4*DEPTH_N-1, 'Wrong holdout')
    check(sha256(str(first).encode()).hexdigest() == report['firstSeedSha256'] ==
          'c4696e9a1cccf07ab6017a84f2a3b4026842005d67d96b7bcdc87aa47af6495c', 'Seed commitment mismatch')
    pairs = (*product(PLAYERS, HISTORY), PLAYERS)
    keys = set(product(range(first, first+4*DEPTH_N), pairs, (0, 1)))
    check(report['starts'] == len(keys), 'Wrong start count')
    records = {}
    for line in raw.splitlines():
        row = json.loads(line)
        k = row['seed'], (row['candidate'], row['rival']), row['side']
        check(k in keys, f'Unexpected or duplicate start {k}')
        keys.remove(k)
        records[k] = row
        cell = (k[0]-first) // DEPTH_N
        check(type(row['ticks']) is int and row['ticks'] > 0, f'Bad duration {k}')
        check(len(row['dead']) == 2 and all(type(d) is bool for d in row['dead']), f'Bad deaths {k}')
        check(row['result'] in ('ko', 'draw', 'exit') and (row['result'] == 'ko') == any(row['dead'])
              and (cell < 2 or any(row['dead'])) and (row['result'] != 'draw' or cell == 1), f'Bad outcome {k}')
        for metric in ('direct', 'poison'):
            check(len(row[metric]) == 2 and all(type(x) is int and x >= 0 for x in row[metric]), f'Bad damage {k}')
    check(not keys, f'Missing {len(keys)} starts')

    # The second deathmatch depth is a negative control. With identical actors the
    # paired history rows must match, and the direct duel must reverse by seat.
    for seed in range(first+3*DEPTH_N, first+4*DEPTH_N):
        for rival, side in product(HISTORY, (0, 1)):
            a, b = [records[seed, (actor, rival), side] for actor in PLAYERS]
            check(all(a[k] == b[k] for k in ('dead', 'result', 'ticks', 'direct', 'poison')),
                  f'Identical actor discrepancy at {seed} vs {rival}, seat {side}')
        a, b = [records[seed, PLAYERS, side] for side in (0, 1)]
        check(all(a[k] == b[k][::-1] for k in ('dead', 'direct', 'poison')) and
              a['ticks'] == b['ticks'] and a['result'] == b['result'], f'Mirror mismatch at {seed}')

    rng = np.random.default_rng(235)
    for index, mode in enumerate(('escape', 'deathmatch')):
        # Row zero keeps the observed sample. The following 5,000 rows sample
        # seeds within depths and keep every rival and seat for that seed.
        draws = [rng.multinomial(DEPTH_N, [1/DEPTH_N]*DEPTH_N, 5000) for _ in range(2)]
        weights = np.vstack([np.ones(2*DEPTH_N, dtype=int), np.hstack(draws)])
        panel = {}
        start = first + index*2*DEPTH_N
        seeds = range(start, start+2*DEPTH_N)
        for candidate, rivals, published in (
            ('blue', HISTORY, report[mode]['panel']['blue']),
            ('frontier', HISTORY, report[mode]['panel']['frontier']),
            ('blue', ('frontier',), report[mode]['direct']['blue-frontier']),
        ):
            entries = [records[s, (candidate, r), side] for s, r, side in product(seeds, rivals, (0, 1))]
            recount(entries, published)
            midpoint = len(entries)//2
            recount(entries[:midpoint], published['shallow'])
            recount(entries[midpoint:], published['deep'])
            if rivals == HISTORY:
                panel[candidate] = entries
                for name in rivals:
                    recount([r for r in entries if r['rival'] == name], published['against'][name])
            else:
                verify_difference(entries, None, weights, published['difference'])
        verify_difference(panel['blue'], panel['frontier'], weights, report[mode]['differences']['blue-frontier'])
    return len(records)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, nargs='?', help='Published confirmation JSONL and results directory')
    directory = parser.parse_args().directory
    freeze()
    print('Verified the original Blue 2 checkpoint and all eight frozen actor fingerprints.')
    if directory is not None:
        summary = json.loads((directory/'confirmation-results.json').read_text())
        raw = directory/'confirmation.jsonl'
        data = raw.read_bytes() if raw.exists() else gzip.decompress((directory/'league/confirmation.jsonl.gz').read_bytes())
        n = audit(data, summary)
        print(f'Verified {n} starts, both seats, 640 identical policy pairs and 64 mirror duels.')
