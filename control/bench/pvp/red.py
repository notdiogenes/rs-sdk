"""Safety-50 Red. Learn a mode-specific attack choice against a frozen Blue."""
import argparse
from collections import Counter
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ARMS = ('frontier', 'feint', 'wave', 'weave', 'darts', 'switch')
MODES = ('escape', 'deathmatch')
START = {1: 93100000, 2: 93110000}
COUNT = 16


def actor(deep, deathmatch, arm):
    from arena import fleet_match, round_policy
    if arm not in ARMS:
        raise ValueError(arm)
    # The hybrid controller requires feint offense. Compare it unchanged
    # with legal offensive variants of the nonhybrid v3 controller.
    group = 'frontier' if arm == 'frontier' else 'feint'
    gear, opponent = fleet_match(group, 50, deep, deathmatch)
    kit = dict(gear[1], deep=deep, deathmatch=deathmatch)
    plan = round_policy(opponent['policy'], deathmatch)
    return kit, plan if arm == 'frontier' else dict(plan, offense=arm)


def checkpoint(version):
    return HERE / ('red-initial.json' if version == 1 else 'red-model.json')


def load_actor(deep, deathmatch, version):
    saved = json.loads(checkpoint(version).read_text())
    if saved['version'] != version or saved['safety'] != 50:
        raise ValueError('Red checkpoint mismatch')
    return actor(deep, deathmatch, saved['choices'][MODES[int(deathmatch)]])


def initial(deep, deathmatch):
    return load_actor(deep, deathmatch, 1)


def policy(deep, deathmatch):
    return load_actor(deep, deathmatch, 2)


def schedule(version, opponent):
    games, networks = [], {}
    for m in range(len(MODES)):
        for deep in (False, True):
            dm = bool(m)
            other_kit, other = opponent(deep, dm)
            other = dict(other)
            ctx = 2*m + int(deep)
            rival = f'blue{version}-{ctx}'
            networks[rival] = other.pop('network')
            own = f'red-{ctx}'
            for arm in ARMS:
                kit, plan = actor(deep, dm, arm)
                network = plan.pop('network')
                if networks.setdefault(own, network) != network:
                    raise ValueError('Red arms must share a network')
                for i in range(COUNT):
                    seed = START[version] + ctx*COUNT + i
                    for side in (0, 1):
                        order = slice(None, None, 1 - 2*side)
                        games.append(dict(seed=seed, safety=50, side=side, candidate=arm, rival=rival,
                                          agents=[own, rival][order], gear=[kit, other_kit][order],
                                          mobile=[plan, other][order]))
    return games, networks


def fit(version, rows):
    # One-step Monte Carlo control. Matched starts give each attack the same
    # number of trials. A surviving fighter wins only if its opponent died.
    scores = {mode: {a: Counter() for a in ARMS} for mode in MODES}
    expected = {(START[version] + i, side, arm) for i in range(4*COUNT)
                for side in (0, 1) for arm in ARMS}
    for row in rows:
        arm, seed = row['candidate'], row['seed']
        key = (seed, row['side'], arm)
        if key not in expected:
            raise ValueError('Unexpected or duplicate training start')
        expected.remove(key)
        ctx = (seed - START[version]) // COUNT
        if row['rival'] != f'blue{version}-{ctx}':
            raise ValueError('Training rival mismatch')
        own, rival = row['dead']
        dealt, received = row['direct']
        scores[MODES[ctx//2]][arm].update(starts=1, wins=int(not own and rival),
                                        survived=int(not own), dealt=dealt, received=received)
    if expected:
        raise ValueError('Missing training starts')

    def rank(stats):
        return (5*stats['wins'] + 4*stats['survived'], stats['dealt'] - stats['received'])

    choices = {mode: max(ARMS, key=lambda arm: rank(table[arm])) for mode, table in scores.items()}
    return dict(version=version, safety=50, firstSeed=START[version], seedsPerCell=COUNT,
                opponent=f'blue{version}', choices=choices, scores=scores)


def train(root, version, jobs):
    import blue
    from field_rl import episodes
    from hybrid import record
    games, networks = schedule(version, blue.initial if version == 1 else blue.policy)
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = root / f'red-{version}.jsonl'
    with path.open('x') as out:
        for game, row in episodes(root, games, jobs, size=len(games), networks=networks):
            out.write(json.dumps(record(game, row), separators=(',', ':')) + '\n')
    with path.open() as results:
        model = fit(version, map(json.loads, results))
    checkpoint(version).write_text(json.dumps(model, indent=2) + '\n')
    print(model['choices'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('version', type=int, choices=(1, 2))
    parser.add_argument('--jobs', type=int, default=4, choices=range(1, 9))
    args = parser.parse_args()
    train(args.out.resolve(), args.version, args.jobs)
