"""Train and test per-tick opponent forecasts from a single player's visible history."""
import argparse
import json
from pathlib import Path

import numpy as np

from adaptive import PEER, option
from field_rl import episodes
from walk_rl import HERE, load, save, schedule, variant, score

PANELS = dict(train=(83100000, 240), test=(83200000, 192))
TARGETS = dict(retreat=6, meal=4, prayer=2, hit=1, special=4)
SNAPSHOT = 10
ADAPTIVE = option(load(HERE/'adaptive-model.json'))


def games(stage):
    start, count = PANELS[stage]
    for m in schedule('test', PEER):
        n = m['seed'] - 81300000
        if n >= count:
            break
        delay = (n//8 + n%8) % 4
        yield dict(variant(m, delay, ADAPTIVE), seed=start+n, recordOpponent=True)


def collect(root, stage, jobs):
    features, labels, summary = [], [], []
    ms = list(games(stage))
    for m, row in episodes(root, ms, jobs, size=720):
        x = np.asarray(row['observations'], dtype=np.int16)
        y = np.asarray(row['referee'], dtype=np.int16)
        assert x.shape == (row['ticks']+1, 33) and y.shape == (len(x), 4)
        incoming = {tick for tick, _ in row['landed'][1-m['side']]}
        if any(not y[tick, 2] for tick in incoming) or y[0, 2]:
            raise ValueError('Hitmark labels are misaligned')
        features.append(x)
        labels.append(y)
        summary.append(dict(seed=m['seed'], side=m['side'], context=m['context'], rival=m['rival'],
                            ticks=row['ticks'], outcome=score(m, row)))
    save(root/f'{stage}.json', summary)
    np.savez_compressed(root/f'{stage}.npz', x=np.vstack(features), referee=np.vstack(labels))
    print(stage, len(ms), 'matches', sum(len(x)-1 for x in features), 'ticks', flush=True)


def future(events, horizon):
    """At t count events strictly after t, never across a round boundary."""
    result = np.zeros(len(events), dtype=bool)
    for lag in range(1, horizon+1):
        result[:-lag] |= events[lag:]
    return result


def targets(x, referee):
    food, energy, hits, escape = referee.T
    n = len(food)
    assert np.all(energy >= 0) and escape.sum() <= 1
    # Retreat is an order at a tick. The other event labels describe effects
    # visible to the referee after a cycle. Exclude right-censored windows.
    events = dict(retreat=escape.astype(bool), meal=np.diff(food, prepend=food[0]) < 0,
                  hit=hits.astype(bool), special=np.diff(energy, prepend=energy[0]) <= -20)
    labels = np.full((n, len(TARGETS)), -1, dtype=np.int16)
    for col, (name, h) in enumerate(TARGETS.items()):
        if name == 'prayer':
            labels[:-h, col] = x[h:, 5]
        else:
            labels[:-h, col] = future(events[name], h)[:-h]
            if name == 'retreat':
                labels[(x[:, 8] == 0) | (escape.cumsum() > 0), col] = -1
    return labels


def dataset(root, stage):
    traces = np.load(root/f'{stage}.npz')
    x, ref = traces['x'], traces['referee']
    summary = load(root/f'{stage}.json')
    rows, groups, context, legacy = [], [], [], []
    offset = 0
    for match in summary:
        n = match['ticks']+1
        view = x[offset:offset+n]
        rows.append(targets(view, ref[offset:offset+n]))
        groups.append(np.full(n, match['seed'] - PANELS[stage][0], dtype=np.int16))
        context.append(np.full(n, int(match['context'].split('/')[0]) + 200*int(match['context'][-1])))
        if stage == 'test':
            # Match the existing two-tick overhead lookup in forecast.ts.
            ctx = 9*view[:, 5]+3*view[:, 4]+view[:, 3]
            changes = np.r_[True, np.diff(ctx) != 0]
            age = np.arange(n)-np.maximum.accumulate(np.arange(n)*changes)
            legacy.append(3*ctx+np.minimum(age, 2))
        offset += n
    assert offset == len(x) and len(summary) == PANELS[stage][1]*12
    return x, np.vstack(rows), np.concatenate(groups), np.concatenate(context), np.concatenate(legacy) if legacy else None


def tree(model):
    """Portable integer-feature splits and leaf probabilities for Bun."""
    t = model.tree_
    return [[int(t.feature[i]), int(np.floor(t.threshold[i])), int(left), int(t.children_right[i])]
            if left != -1 else [-1, *(t.value[i, 0]/t.value[i, 0].sum()).round(8).tolist()]
            for i, left in enumerate(t.children_left)]


def infer(nodes, x):
    def visit(indices, i):
        node = nodes[i]
        if node[0] == -1:
            p[indices] = node[1:]
        else:
            low = x[indices, node[0]] <= node[1]
            visit(indices[low], node[2])
            visit(indices[~low], node[3])
    p = np.empty((len(x), len(next(n for n in nodes if n[0] == -1))-1))
    visit(np.arange(len(x)), 0)
    return p


def train(root, human=None):
    from sklearn.tree import DecisionTreeClassifier
    x, y, _, _, _ = dataset(root, 'train')
    if human is not None:
        with np.load(human, allow_pickle=False) as extra:
            hx, hy = extra['x'], extra['y']
            if hx.shape != (len(hy), x.shape[1]) or hy.shape != (len(hx), len(TARGETS)):
                raise ValueError('Invalid human training shapes')
            x, y = np.vstack((x, hx)), np.vstack((y, hy))
    models = {}
    for j, name in enumerate(TARGETS):
        keep = y[:, j] >= 0
        labels = y[keep, j]
        classes = 4 if name == 'prayer' else 2
        assert np.array_equal(np.unique(labels), np.arange(classes)), name
        pair = {}
        for mode, width in [('snapshot', SNAPSHOT), ('history', x.shape[1])]:
            data = x[keep, :width]
            learner = DecisionTreeClassifier(criterion='entropy', random_state=235, min_samples_leaf=128,
                                             max_leaf_nodes=144, max_depth=14).fit(data, labels)
            pair[mode] = tree(learner)
            assert np.allclose(infer(pair[mode], data), learner.predict_proba(data), atol=1e-8)
        models[name] = pair
        print(name, np.bincount(labels).tolist(), flush=True)
    for mode in ('snapshot', 'history'):
        path = root/f'opponent-{mode}.json'
        path.write_text(json.dumps({name: pair[mode] for name, pair in models.items()}, separators=(',', ':'))+'\n')
    return models


def performance(y, p):
    from sklearn.metrics import average_precision_score
    loss = (p[:, 1]-y)**2 if p.shape[1] == 2 else np.square(p - np.eye(4)[y]).sum(axis=1)
    result = dict(brier=float(loss.mean().round(7)))
    if p.shape[1] == 2:
        result['averagePrecision'] = round(float(average_precision_score(y, p[:, 1])), 6)
    else:
        result['accuracy'] = round(float(np.mean(p.argmax(axis=1) == y)), 6)
    return result, loss


def prior_prayer(context, keys):
    from field_rl import NETS
    p = np.empty((len(context), 4))
    for s, network in NETS.items():
        table = np.array([network['forecast'][str(i)][:4] for i in range(108)])
        mask = context % 200 == int(s)
        p[mask] = table[keys[mask]]
    return p


def compare(y, predicted, group, weights):
    stats = dict(frames=len(y), classes=np.bincount(y).tolist())
    losses = {}
    for name, p in predicted.items():
        stats[name], losses[name] = performance(y, p)
    n = weights.shape[1]
    den = weights @ np.bincount(group, minlength=n)
    for name in ['snapshot', 'legacy']:
        if name not in losses:
            continue
        diff = losses[name]-losses['history']
        samples = weights @ np.bincount(group, weights=diff, minlength=n) / den
        stats[name+'MinusHistory95'] = np.quantile(samples, [.025, .975]).round(7).tolist()
    return stats


def results(root, models):
    x, y, group, ctx, keys = dataset(root, 'test')
    n = PANELS['test'][1]
    weights = np.random.default_rng(235).multinomial(n, np.full(n, 1/n), 3000).astype(float)
    data = {}
    for j, (name, horizon) in enumerate(TARGETS.items()):
        keep = y[:, j] >= 0
        target, groups, contexts = y[keep, j], group[keep], ctx[keep]
        scores = {k: infer(tree, x[keep]) for k, tree in models[name].items()}
        if name == 'prayer':
            scores['legacy'] = prior_prayer(contexts, keys[keep])
        pooled = compare(target, scores, groups, weights)
        panels = {}
        for k in np.unique(contexts):
            use = contexts == k
            panels[f'{k%200}/1/{int(k>=200)}'] = compare(
                target[use], {a: p[use] for a, p in scores.items()}, groups[use], weights)
        data[name] = dict(horizon=horizon, pooled=pooled, panels=panels)
    return data


def checkpoints(root):
    models = {}
    for kind in ('snapshot', 'history'):
        for name, tree in load(root/f'opponent-{kind}.json').items():
            models.setdefault(name, {})[kind] = tree
    return models


def challenger(root, jobs, retreat=True):
    from field_rl import NETS
    model = load(root/'opponent-history.json')
    if not retreat:
        model['retreat'] = [[-1, 1., 0.]]
    networks = {**NETS, **{'profile'+s: dict(n, opponent=model) for s, n in NETS.items()}}
    ms = list(games('test'))
    for m in ms:
        agents = m['agents']
        agents[m['side']] = 'profile'+agents[m['side']]
        m['recordOpponent'] = False
    rows = [score(m, row) for m, row in episodes(root, ms, jobs, size=720, networks=networks)]
    save(root/('challenger.json' if retreat else 'no-retreat.json'), rows)
    return rows


def combat(root, arm='challenger'):
    from collections import Counter, defaultdict
    from walk_rl import metrics
    n = PANELS['test'][1]
    weights = np.random.default_rng(235).multinomial(n, np.full(n, 1/n), 3000).astype(float)
    cells = defaultdict(list)
    for m, ref, new in zip(games('test'), load(root/'test.json'), load(root/f'{arm}.json'), strict=True):
        if any(m[k] != ref[k] for k in ('seed', 'side', 'context', 'rival')):
            raise ValueError('Mismatched combat panel')
        pair = m['seed']-PANELS['test'][0], metrics(ref['outcome']), metrics(new)
        cells[m['context']].append(pair)
        cells['pooled'].append(pair)
    results = {}
    for name, pairs in cells.items():
        scores = dict(adaptive=Counter(), forecast=Counter())
        delta = np.zeros((n, 2))
        for idx, a, b in pairs:
            scores['adaptive'].update(a)
            scores['forecast'].update(b)
            delta[idx] += [b[k]-a[k] for k in ('wins', 'survived')]
        intervals = np.quantile(100*weights@delta/len(pairs), [.025,.975], axis=0).round(4)
        results[name] = dict(scores=scores, win95=intervals[:,0].tolist(), survival95=intervals[:,1].tolist())
    return results


def replay(root, cases):
    from field_rl import NETS
    from pursuit_rl import verify_ko
    model = load(HERE/'opponent-history.json')
    ms = list(games('test'))
    for index, ticks in cases:
        m = ms[index]
        i = m['side']
        m['mobile'][i] = dict(m['mobile'][i], network=dict(NETS[m['agents'][i]], opponent=model))
        m['agents'][i] = None
        verify_ko(root, f'profile-{index}', m, ticks)


REPLAYS = [(50, 161), (93, 175), (605, 149)]


def report(root, forecasts):
    challenger_rows = load(root/'challenger.json')
    off = load(root/'no-retreat.json')
    counts = {k: sum((r['walk'] or {}).get(k, 0) for r in challenger_rows)
              for k in ['earlyMeals', 'specialPrayers', 'mealBursts']}
    counts['durationChangedWithRetreat'] = sum(a['ticks'] != b['ticks']
                                              for a, b in zip(challenger_rows, off, strict=True))
    panels = {}
    for k, (seed, n) in PANELS.items():
        matches = load(root/f'{k}.json')
        panels[k] = dict(firstSeed=seed, seeds=n, fights=len(matches), ticks=sum(m['ticks'] for m in matches))
    return dict(panels=panels, forecasts=forecasts, combat=combat(root), actions=counts,
                withoutRetreat=combat(root, 'no-retreat'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=4)
    parser.add_argument('--replay', action='store_true')
    parser.add_argument('--human', type=Path, help='Training-only archive from human_fights.py')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    if args.replay:
        replay(root, REPLAYS)
        return
    collect(root, 'train', args.jobs)
    models = train(root, args.human)
    collect(root, 'test', args.jobs)
    forecasts = results(root, models)
    challenger(root, args.jobs, retreat=False)
    challenger(root, args.jobs)
    save(root/'opponent-results.json', report(root, forecasts))


if __name__ == '__main__':
    main()
