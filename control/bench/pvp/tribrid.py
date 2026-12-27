"""Local population search over tribrid options, with paired seat swaps."""
import argparse
import json
from collections import defaultdict
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from learn import simulate, load
from loadouts import CONTENDERS, TRIBRID
from mobile import outcome, check_row, utility, SAFETY
from run import HERE

MELEE = json.loads((HERE/'tick-model.json').read_text())['champions']['mixed']


def actor(s, order, dwell, robes, finish, chase):
    return dict(MELEE[str(s)], tri=dict(order=order, dwell=dwell, robes=robes,
                                       finish=finish, chase=chase))


def initial():
    return {s: actor(s, [2, 1, 0], 10, 1, 30, 1) for s in SAFETY}


def options(s, current, rng):
    yield current
    for order in ([2, 0, 1], [1, 0, 2], [0, 2, 1], [1, 2, 0], [2, 1, 0]):
        yield actor(s, order, rng.choice([5, 9, 15, 25]), rng.choice([1, 2]),
                    rng.choice([20, 30, 40, 55]), rng.choice([0, 1]))


def schedule(choices, rivals, seeds, test=False):
    for n, seed in enumerate(seeds):
        for safety, actors in choices.items():
            for k, (name, foe) in enumerate(rivals.items()):
                if not test and k != n % len(rivals):
                    continue
                for i, policy in enumerate(actors):
                    pair = [TRIBRID if 'tri' in a else CONTENDERS['mixed'] for a in (policy, foe)]
                    for side in (0, 1):
                        yield dict(seed=seed, safety=safety, side=side, candidate=i, rival=name,
                                   gear=pair[::1-2*side], mobile=[policy, foe][::1-2*side])


def measure(root, jobs, matches):
    scores = defaultdict(list)
    with TemporaryDirectory(dir=root) as temp:
        path = Path(temp)/'matches'
        try:
            simulate(path, matches, jobs)
            for m, row in zip(matches, load(path, matches, mobile=True), strict=True):
                check_row(row)
                if row['gear'] != m['gear']:
                    raise ValueError('Gear mismatch')
                scores[m['safety'], m['candidate']].append((*outcome(row, m['side'])[:2], m['rival']))
        except Exception:
            path.rename(root/('failed-' + Path(temp).name))
            raise
    return scores


def train(root, jobs):
    rng = Random(235)
    state = initial()
    for gen in range(2):
        rivals = {**{'melee'+s: a for s, a in MELEE.items()},
                  **{'self'+str(s): a for s, a in state.items()}}
        choices = {s: list(options(s, state[s], rng)) for s in SAFETY}
        base = 261000 + gen*1000
        scores = measure(root, jobs, list(schedule(choices, rivals, range(base, base+24))))
        for s, actors in choices.items():
            rewards = [round(sum(utility(x, s) for x in scores[s, i]), 3) for i in range(len(actors))]
            state[s] = actors[rewards.index(max(rewards))]
            print(gen, s, rewards, state[s]['tri'], flush=True)
        (root/'tri-model.json').write_text(json.dumps(dict(generation=gen+1, champions=state), indent=2)+'\n')
    return state


def evaluate(root, jobs, state, stage='validation'):
    rivals = {'melee50': MELEE['50'], 'melee100': MELEE['100'],
              'magic': actor(50, [2, 0, 1], 14, 2, 25, 0),
              'darts': actor(0, [1, 2, 0], 8, 1, 40, 1)}
    choices = {s: [MELEE[str(s)], initial()[s], state[s]] for s in SAFETY}
    seeds = {'validation': range(291000, 291032), 'gate': range(391000, 391064),
             'report': range(491000, 491064)}[stage]
    labels = ('melee', 'initial', 'candidate')
    if stage == 'report':
        choices = {s: [MELEE[str(s)], state[s]] for s in SAFETY}
        labels = ('melee', 'released')
    scores = measure(root, jobs, list(schedule(choices, rivals, seeds, True)))

    def summary(rows):
        return dict(fights=len(rows), wins=sum(x[0] for x in rows), survived=sum(x[1] for x in rows))

    report = {}
    for s in SAFETY:
        report[s] = {}
        for i, name in enumerate(labels):
            rows = scores[s, i]
            report[s][name] = dict(**summary(rows), opponents={
                r: summary([x for x in rows if x[2] == r]) for r in rivals})
            print(s, name, summary(rows))
    filename = f'tri-{stage}.json'
    (root/filename).write_text(json.dumps(report, indent=2)+'\n')
    return report


def select(root, jobs, state):
    report = evaluate(root, jobs, state)
    source = {}
    for s in SAFETY:
        a, b = report[s]['initial'], report[s]['candidate']
        if utility((a['wins'], a['survived'], None), s) > utility((b['wins'], b['survived'], None), s):
            state[s] = initial()[s]
            source[s] = 'initial'
        else:
            source[s] = 'trained'
    gate = evaluate(root, jobs, state, stage='gate')
    for s in SAFETY:
        a, b = gate[s]['initial'], gate[s]['candidate']
        if utility((a['wins'], a['survived'], None), s) >= utility((b['wins'], b['survived'], None), s):
            state[s] = initial()[s]
            source[s] = 'initial'
    model = dict(generation=2, source=source, champions=state)
    (root/'tri-model.json').write_text(json.dumps(model, indent=2)+'\n')
    evaluate(root, jobs, state, stage='report')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=4)
    args = parser.parse_args()
    folder = args.root.resolve()
    folder.mkdir(mode=0o700)
    select(folder, args.jobs, train(folder, args.jobs))
