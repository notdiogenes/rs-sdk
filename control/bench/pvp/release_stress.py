"""Supplementary stress test. Only the food-depleted rival's retreat threshold changes."""
import argparse
from pathlib import Path

from release_rl import collect, load, starts

FIRST, COUNT = 87000000, 768


def matches():
    for m in starts(FIRST, COUNT):
        enemy = 1 - m['side']
        mobile = m['mobile'].copy()
        threshold = (38, 50, 62)[((m['seed']-FIRST)//8) % 3]
        rows = [[burst, eat, threshold, strength]
                for burst, eat, _, strength in mobile[enemy]['tickRows']]
        mobile[enemy] = dict(mobile[enemy], tickRows=rows)
        yield dict(m, mobile=mobile)


def stress(root, jobs):
    model = load(root/'release-model.json')
    ms = list(matches())
    ids = collect(root, 'stress', ms, range(len(ms)), ('previous',), jobs)
    collect(root, 'stressfork', ms, ids, ('latest', 'press'), jobs, model)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    args = parser.parse_args()
    stress(args.root.resolve(), args.jobs)
