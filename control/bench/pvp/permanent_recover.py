"""Recover intermediate safety-50 generations by replaying original training only."""
import argparse
import json
from pathlib import Path
from random import Random

import league
import mobile
import tri_rl
import tribrid


def saved(name):
    return json.loads((Path(tri_rl.__file__).parent / (name+'.json')).read_text())


def save(root, family, policies):
    (root / (family+'.json')).write_text(json.dumps(policies, indent=2)+'\n')


def q_models(root, jobs):
    path = root/'q'
    path.mkdir()
    stages = tri_rl.train(path, jobs)
    selected = saved('tri-rl-model')['50']['policy']['network']
    if dict(stages[-1][50], anticipate=json.loads((path/'anticipate.json').read_text())) != selected:
        raise ValueError('Q replay does not match the release')
    save(root, 'q', [stage[50] for stage in stages])


def tri_models(root, jobs):
    # Same two updates as tribrid.train. Keep the pre-selection leaders.
    rng = Random(235)
    state = tribrid.initial()
    stages = []
    for gen in range(2):
        rivals = {**{'melee'+s: a for s, a in tribrid.MELEE.items()},
                  **{'self'+str(s): a for s, a in state.items()}}
        choices = {s: list(tribrid.options(s, state[s], rng)) for s in mobile.SAFETY}
        first = 261000 + gen*1000
        scores = tribrid.measure(root, jobs, list(tribrid.schedule(choices, rivals, range(first, first+24))))
        for s, actors in choices.items():
            rewards = [round(sum(mobile.utility(x, s) for x in scores[s, i]), 3) for i in range(len(actors))]
            state[s] = actors[rewards.index(max(rewards))]
        stages.append(state[50])
    save(root, 'tri', stages)


def melee_models(root, jobs):
    first = mobile.generation(root/'mobile1', mobile.TRAIN, mobile.RIVALS, jobs)
    second = mobile.generation(root/'mobile2', mobile.SELF, first, jobs)
    if first['50'] != saved('mobile-model')['50']['policy']:
        raise ValueError('Mobile replay does not match the release')
    save(root, 'mobile', [first['50'], second['50']])
    first = league.train(root/'league1', league.explore(root/'league1', league.TRAIN, league.shared(league.POOL), jobs))
    second = league.train(root/'league2', league.explore(root/'league2', league.SELF, first, jobs))
    if any(first[k]['50'] != saved('league-model')[k]['50']['policy'] for k in first):
        raise ValueError('Loadout replay does not match the release')
    save(root, 'league', [{k: stage[k]['50'] for k in first} for stage in (first, second)])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('family', choices=['q', 'tri', 'melee'])
    parser.add_argument('--jobs', type=int, default=8)
    args = parser.parse_args()
    args.root.mkdir(parents=True, exist_ok=True)
    {'q': q_models, 'tri': tri_models, 'melee': melee_models}[args.family](args.root.resolve(), args.jobs)
