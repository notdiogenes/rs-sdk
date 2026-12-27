"""Evaluate frozen safety-100 fighters against deliberately stronger gear."""
import argparse
import json
from pathlib import Path

from guard import GROUPS, summary, test_panel
from league import POOL, schedule, scores, shared
from learn import simulate
from loadouts import BIS

MISMATCH = range(950001, 950033)


def matches(model):
    plans = test_panel(model)
    plans['bis'] = {}
    for match in schedule(MISMATCH, plans, shared(POOL), False):
        match['gear'][1-match['side']] = BIS
        yield match


def evaluate(root, model, jobs):
    rows = list(matches(model))
    simulate(root, rows, jobs)
    data = scores(root, rows)
    result = {g: summary(data, [g], MISMATCH, POOL) for g in GROUPS}
    (root/'mismatch-report.json').write_text(json.dumps(result, indent=2)+'\n')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--model', type=Path, default=Path(__file__).with_name('guard-model.json'))
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=4)
    args = parser.parse_args()
    print(evaluate(args.out.resolve(), json.loads(args.model.read_text()), args.jobs))
