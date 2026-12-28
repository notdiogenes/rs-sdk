"""Replay the frozen cover alternatives behind the winning whole-fight offense."""
import argparse
from collections import Counter
from pathlib import Path

from confirm_escape import paired
from style_report import totals
from matched_report import groups, rate, read_group
from style_rl import (CANDIDATES, PANEL, STAGES, check_prefix, choice, collect,
                      decision, load, matches, save)


def study(root, jobs, *, replay=True):
    selected = load(root/'style-selection.json')['selected']
    model = load(root/'style-model.json')
    if choice(model, selected) != load(root/'style-champion.json'):
        raise ValueError('Champion drift')
    others = tuple(a for a in CANDIDATES if a != selected)
    first, count = STAGES['test']
    ms = list(matches('test'))
    if replay:
        base = groups(root, 'test')
        ids = []
        for i, m in enumerate(ms):
            r = read_group(base, PANEL, i, m)['latest']
            if decision(r, m['side']):
                ids.append(i)
        collect(root, 'ablate', ms, ids, others, jobs, model)
        collect(root, 'steady', ms, range(len(ms)), ('pressure:whip',), jobs)
    base, variants = groups(root, 'test'), groups(root, 'ablate')
    steady = groups(root, 'steady')
    scores = {a: Counter() for a in (*CANDIDATES, 'previous', 'steady')}
    records = []
    cases = 0
    for i, m in enumerate(ms):
        rows = read_group(base, PANEL, i, m)
        ref, s = rows['latest'], m['side']
        d = decision(ref, s)
        options = {selected: ref}
        if d:
            cases += 1
            options.update(read_group(variants, others, i, m))
            for r in options.values():
                check_prefix(ref, r, s, d)
                k = decision(r, s)
                if not k or any(d[v] != k[v] for v in ('features', 'tick', 'hp', 'lead')):
                    raise ValueError('Cover assumption failed')
        options['previous'] = rows['previous']
        options['steady'] = read_group(steady, ('pressure:whip',), i, m)['pressure:whip']
        for a in scores:
            c = totals(m, options.get(a, ref))
            scores[a].update(c)
            records.append(dict(arm=a, seed=m['seed'], side=s, counts=c))
    if next(base, None) or next(variants, None) or next(steady, None):
        raise ValueError('Extra ablation rows')
    pairs = [(selected, a) for a in others]+[('attack', 'previous'), ('attack', 'steady'), ('baitOpen', 'bait')]
    return dict(scores=scores, selected=selected, choices=cases, firstSeed=first, seeds=count,
                extraRounds=cases*len(others)+len(ms), utility={a: rate(scores[a]) for a in scores},
                paired=paired(records, policies=tuple(scores), pairs=list(dict.fromkeys(pairs)),
                              first=first, count=count, include_utility=True))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    parser.add_argument('--report-only', action='store_true')
    args = parser.parse_args()
    root = args.root.resolve()
    result = study(root, args.jobs, replay=not args.report_only)
    save(root/'style-ablation.json', result)
    print(result['utility'])
