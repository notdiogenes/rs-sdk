"""Learn Entangle's terminal advantage over uninterrupted tribrid pressure."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from random import Random

import numpy as np

from arena import round_policy
from field_rl import BASE, CONTEXTS, LIVE, episodes, key, panel
from loadouts import TRIBRID
from mobile import SAFETY, outcome, utility
from run import HERE

FIELD = json.loads((HERE/'field-model.json').read_text())['choices']
TRAIN = (76110000, 76120000)
VALID, TEST = 76210000, 76310000
SELECT, FINAL = 76410000, 76510000
RIVALS = ('release', 'self', 'darts', 'robes', 'rush', 'self', 'exit', 'tactical')


def selective(plan, s, label):
    return dict(plan, ceiling=55 if label == 'staff' else int(label),
                staff=label == 'staff', margin=.05 * (1 + 1.5*int(s)/100))


def schedule(start, count, models=None, phase='train'):
    rng = Random(start)
    scripted = panel(phase in ('test', 'final'))
    for s, deep, dm in CONTEXTS:
        kit = dict(TRIBRID, deep=deep, deathmatch=dm, field=True)
        for n in range(count):
            name = RIVALS[n % len(RIVALS)]
            peer = SAFETY[(n//len(RIVALS) + n % len(RIVALS)) % 3]
            opponent = None
            if name in ('tactical', 'self'):
                opponent = str(peer)
                rival = BASE[peer]
                if name == 'tactical':
                    rival = dict(rival, field=FIELD[key(peer, deep, dm)])
                elif models:
                    rival = dict(rival, freeze=dict(models[str(peer)], deathmatch=dm))
            else:
                rival = LIVE[str(peer)] if name == 'release' else scripted[name]
            actors = {'pressure': BASE[s]}
            if phase == 'train':
                probe = dict(hp=rng.choice([99, 85, 70, 55, 45, 40, 35, 30]), skip=rng.randrange(5))
                actors['probe'] = dict(BASE[s], freeze=dict(deathmatch=dm, probe=probe))
            else:
                learned = dict(models[str(s)], deathmatch=dm)
                if phase == 'select':
                    # Limit repeated opportunities to act on noisy positive estimates.
                    for label in ('45', '30', 'staff'):
                        actors[label] = dict(BASE[s], freeze=selective(learned, s, label))
                elif phase == 'validation':
                    for margin in (0., .05, .12, .20):
                        actors[str(margin)] = dict(BASE[s], freeze=dict(learned, margin=margin))
                else:
                    actors.update(adaptive=dict(BASE[s], freeze=learned),
                                  tactical=dict(BASE[s], field=FIELD[key(s, deep, dm)]), release=LIVE[str(s)])
            for side in (0, 1):
                order = slice(None, None, 1-2*side)
                for label, plan in actors.items():
                    yield dict(seed=start+n, safety=s, context=key(s, deep, dm), side=side,
                               candidate=label, rival=name, gear=[kit, kit],
                               agents=[None if label == 'release' else str(s), opponent][order],
                               mobile=[round_policy(p, dm) for p in (plan, rival)][order])


def paired(root, games, jobs):
    control = None
    for m, row in episodes(root, list(games), jobs, size=1152):
        side = m['side']
        result = outcome(row, side)[:2]
        pair = m['context'], m['seed'], side, m['rival']
        if m['candidate'] == 'pressure':
            control = pair, result, row['records']
        if control is None or pair != control[0]:
            raise ValueError('Unpaired pressure control')
        if 'freezeLog' in row and 'tick' not in row['freezeLog'] and row['records'] != control[2]:
            raise ValueError(f'Pressure trace drift at {pair}')
        yield m, row, result, np.subtract(result, control[1])



def fit(samples):
    # Two regularized regressions predict changes in wins and survival. Combine
    # with the same safety utility used for tactical selection.
    x, y = map(np.asarray, zip(*samples, strict=True))
    penalty = np.eye(x.shape[1]) * 12
    penalty[0, 0] = 0
    w = np.linalg.solve(x.T @ x + penalty, x.T @ y)
    return {str(s): dict(weights=[utility((float(a), float(b), 0), s) for a, b in w], margin=.05)
            for s in SAFETY}


def train(root, count, jobs):
    samples, history, model = [], [], None
    for start in TRAIN:
        stats = Counter()
        for m, r, result, delta in paired(root, schedule(start, count, model), jobs):
            if m['candidate'] == 'pressure':
                continue
            log = r['freezeLog']
            counts = r['stats'][m['side']]
            stats.update(pairs=1, casts=counts['casts'], impacts=counts['impacts'])
            if 'features' in log:
                samples.append((log['features'], delta))
                stats.update(requests=1, wins=int(delta[0]), survival=int(delta[1]))
            elif delta.any():
                raise ValueError('Matched trajectories diverged without an intervention')
        model = fit(samples)
        history.append(dict(start=start, **stats))
        print('Training', history[-1], flush=True)
        save(root/'training.json', history)
        save(root/'provisional.json', model)
    return model


def save(path, obj):
    path.write_text(json.dumps(obj, indent=2, allow_nan=False)+'\n')


def evaluate(root, count, jobs, model, phase):
    start = dict(test=TEST, validation=VALID, select=SELECT, final=FINAL)[phase]
    scores = defaultdict(lambda: defaultdict(Counter))
    by_context = defaultdict(lambda: defaultdict(Counter))
    by_seed = defaultdict(lambda: defaultdict(Counter))
    examples = {}
    for m, row, (win, alive), delta in paired(root, schedule(start, count, model, phase), jobs):
        s, name, side = str(m['safety']), m['candidate'], m['side']
        stats = row['stats'][side]
        log = row.get('freezeLog', {})
        result = dict(fights=1, wins=win, survived=alive, draws=int(row['outcome']=='draw'),
                      casts=stats['casts'], impacts=stats['impacts'])
        if log:
            result.update(offered=log['offered'], requests=int('tick' in log))
            if 'tick' not in log and delta.any():
                raise ValueError('Outcome drift while maintaining pressure')
        scores[s][name].update(result)
        by_context[m['context']][name].update(result)
        if name == 'adaptive':
            by_seed[s][m['seed']].update(wins=int(delta[0]), survival=int(delta[1]))
            if side == 1 and log['offered']:
                case = 'hit' if stats['impacts'] else 'cast' if stats['casts'] else 'pass' if 'tick' not in log else 'queued'
                if m['rival'] == 'self':
                    case = 'self-' + case
                examples.setdefault(case, dict(context=m['context'], seed=m['seed'], rival=m['rival'],
                                               tick=log.get('tick'), outcome=row['outcome']))
    report = dict(start=start, count=count, scores=scores)
    if phase in ('test', 'final'):
        report.update(byContext=by_context, pairedDeltas=by_seed, examples=examples)
    save(root/(phase+'.json'), report)
    print(phase, json.dumps(scores), flush=True)
    return scores


def validate(root, count, jobs, model):
    scores = evaluate(root, count, jobs, model, 'validation')
    for s, choices in scores.items():
        # Choose only among adaptive rules. The pressure-only control remains
        # an independent alternative for promotion. Prefer fewer casts on ties.
        def score(item):
            margin, r = item
            return utility((r['wins'], r['survived'], 0), int(s)), -r['requests'], float(margin)
        best = max(((k, r) for k, r in choices.items() if k != 'pressure'), key=score)
        model[s]['margin'] = float(best[0])
    save(root/'freeze-model.json', model)
    return model


def select(root, scores, model):
    # Keep the best freeze-capable option as a separate challenger even when
    # the validation winner for a given safety is unconditional pressure.
    choices, challengers = {}, {}
    for s, results in scores.items():
        def rank(label):
            r = results[label]
            return utility((r['wins'], r['survived'], 0), int(s)), -r.get('requests', 0)
        best = max((k for k in results if k != 'pressure'), key=rank)
        challengers[s] = selective(model[s], s, best)
        choices[s] = dict(challenger=best, winner=best if rank(best) > rank('pressure') else 'pressure')
    save(root/'choices.json', choices)
    save(root/'selective-model.json', challengers)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 5), default=1)
    parser.add_argument('--stage', choices=['all', 'train', 'validation', 'test', 'select', 'final'], default='all')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(exist_ok=True)
    if args.stage in ('all', 'train'):
        train(root, 24, args.jobs)
    if args.stage in ('all', 'validation'):
        validate(root, 16, args.jobs, json.loads((root/'provisional.json').read_text()))
    if args.stage in ('all', 'test'):
        evaluate(root, 24, args.jobs, json.loads((root/'freeze-model.json').read_text()), 'test')
    if args.stage in ('all', 'select'):
        model = json.loads((root/'freeze-model.json').read_text())
        select(root, evaluate(root, 24, args.jobs, model, 'select'), model)
    if args.stage in ('all', 'final'):
        evaluate(root, 24, args.jobs, json.loads((root/'selective-model.json').read_text()), 'final')
