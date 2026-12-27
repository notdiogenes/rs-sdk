"""Compare BIS safety 50 against frozen RL opponents, including mirror matches."""
import argparse
import json
from pathlib import Path

from arena_model import selections
from guard import incumbent, summary
from league import SETS, counts, schedule, scores, shared
from learn import load, simulate
from mobile import baseline

SEEDS = range(1100001, 1100129)


def panel():
    old, new = incumbent()['bis'], selections()['bis']
    rivals = {f'former-{s}': entry['policy'] for s, entry in old.items()}
    # Both versions share the safety-100 policy. Only count it once.
    rivals.update({f'promoted-{s}': new[s]['policy'] for s in (0, 50)})
    plans = dict(incumbent=old['50']['policy'], script=baseline(50), challenger=new[50]['policy'])
    return plans, rivals


def exits_against_guard(root, matches):
    exits = dict(opponent=0, challenger=0, both=0, knockout=0)
    for m, row in zip(matches, load(root, matches, mobile=True)):
        if m['candidate'] != 'challenger' or m['rival'] != 'former-100':
            continue
        if row['outcome'] == 'ko':
            exits['knockout'] += 1
            continue
        crossed = [record['events'][-1][2] < 3520 for record in row['records']]
        who = 'both' if all(crossed) else 'challenger' if crossed[m['side']] else 'opponent'
        exits[who] += 1
    return exits


def evaluate(root, jobs):
    plans, rivals = panel()
    candidates = {g: plans if g == 'bis' else {} for g in SETS}
    matches = list(schedule(SEEDS, candidates, shared(rivals), False))
    simulate(root, matches, jobs)
    data = scores(root, matches)
    result = summary(data, ['bis'], SEEDS, rivals)
    result['opponents'] = {
        rival: {plan: counts({k: v for k, v in bucket.items() if k[1] == rival})
                for plan, bucket in data['bis'].items()} for rival in rivals}
    result['challenger_vs_100'] = exits_against_guard(root, matches)
    (root/'arena-league.json').write_text(json.dumps(result, indent=2)+'\n')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=3)
    args = parser.parse_args()
    print(evaluate(args.out.resolve(), args.jobs))
