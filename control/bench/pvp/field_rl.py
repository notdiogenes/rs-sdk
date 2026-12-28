"""Local contextual bandit over movement options, above the frozen tribrid Q policy."""
import argparse
from collections import Counter, defaultdict
from itertools import product
import json
from pathlib import Path

from arena import round_policy
from loadouts import TRIBRID
from mobile import SAFETY, outcome, utility
from run import HERE
from tri_rl import BASE, batch, panel

NETS = {s: model['policy']['network'] for s, model in json.loads((HERE/'tri-rl-model.json').read_text()).items()}
LIVE = json.loads((HERE/'tri-model.json').read_text())['champions']
CONTEXTS = list(product(SAFETY, [False, True], [False, True]))


def key(s, deep, dm):
    return f'{s}/{int(deep)}/{int(dm)}'


def schedule(start, count, learned=None, test=False):
    rivals = panel(test)
    for s, deep, dm in CONTEXTS:
        ctx = key(s, deep, dm)
        kit = dict(TRIBRID, deep=deep, deathmatch=dm, field=True)
        arms = ['under', 'kite', 'catch'] + (['hug'] if deep else [])
        for n in range(count):
            peer = [0, 50, 100][(n//2 + n//6) % 3]
            name = (['live', 'self', 'rush', 'self', 'robes', 'darts'] if test else
                    ['live', 'self', 'darts', 'self', 'rush', 'robes'])[n % 6]
            agent = None
            if name == 'self':
                agent = str(peer)
                arm = learned[key(peer, deep, dm)] if learned else arms[n//2 % len(arms)]
                rival = dict(BASE[peer], field=arm)
            else:
                rival = LIVE[str(peer)] if name == 'live' else rivals[name]
            actors = ({'field': dict(BASE[s], field=learned[ctx]), 'base': BASE[s], 'live': LIVE[str(s)]}
                      if test else {a: dict(BASE[s], field=a) for a in arms})
            for candidate, plan in actors.items():
                for side in (0, 1):
                    order = slice(None, None, 1-2*side)
                    yield dict(seed=start+n, safety=s, side=side, candidate=candidate, rival=name, context=ctx,
                               agents=[str(s) if candidate != 'live' else None, agent][order],
                               gear=[kit, kit], mobile=[round_policy(p, dm) for p in (plan, rival)][order])


def episodes(root, matches, jobs, size=480, networks=None):
    if networks is None:
        networks = NETS
    for chunk in range(0, len(matches), size):
        group = matches[chunk:chunk+size]
        # Concurrent Bun startup can race recovery of the engine's shared WAL.
        # Retry the same seeds once, only for this startup error.
        before = set(root.glob('failed-*'))
        try:
            rows = batch(root, group, networks, jobs)
        except RuntimeError:
            logs = [f for folder in set(root.glob('failed-*')) - before for f in folder.glob('*/engine.log')]
            if not any('SQLITE_BUSY_RECOVERY' in f.read_text() for f in logs):
                raise
            rows = batch(root, group, networks, 1)
        yield from zip(group, rows, strict=True)


def collect(root, matches, jobs):
    scores = defaultdict(lambda: defaultdict(Counter))
    stats = defaultdict(Counter)
    for m, r in episodes(root, matches, jobs):
        i = m['side']
        win, alive, _ = outcome(r, i)
        name = m['candidate']
        scores[m['context']][name].update(fights=1, wins=win, survived=alive, draws=int(r['outcome']=='draw'))
        stats[name].update(r['stats'][i])
    return scores, stats


def train(root, jobs, count):
    chosen = None
    history = []
    for generation in range(2):
        start = 75100000 + generation * 10000
        matches = list(schedule(start, count, chosen))
        scores, stats = collect(root, matches, jobs)
        chosen = {}
        for s, deep, dm in CONTEXTS:
            ctx = key(s, deep, dm)
            def value(arm):
                r = scores[ctx][arm]
                return utility((r['wins'], r['survived'], 0), s)/r['fights']
            chosen[ctx] = max(scores[ctx], key=value)
        history.append(dict(start=start, scores=scores, stats=stats, choices=chosen))
        print('Generation', generation + 1, chosen, flush=True)
        (root/'training.json').write_text(json.dumps(history, indent=2)+'\n')
    return chosen


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=1)
    parser.add_argument('--count', type=int, default=12)
    parser.add_argument('--evaluate', action='store_true')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(exist_ok=True)
    if not 1 <= args.jobs <= 4 or not 6 <= args.count <= 600 or args.count % 6:
        parser.error('Use 1–4 jobs and a multiple of six seeds from 6 to 600')
    if not args.evaluate:
        choices = train(root, args.jobs, args.count)
        (root/'field-model.json').write_text(json.dumps(dict(generation=2, choices=choices), indent=2)+'\n')
    else:
        choices = json.loads((root/'field-model.json').read_text())['choices']
        scores, stats = collect(root, list(schedule(75200000, args.count, choices, True)), args.jobs)
        (root/'evaluation.json').write_text(json.dumps(dict(start=75200000, scores=scores, stats=stats), indent=2)+'\n')
