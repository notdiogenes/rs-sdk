"""Replay field tactics on two Lite clients and compare every frame."""
import argparse
from pathlib import Path

from arena import fleet_match, round_policy
from arena_model import verify


def probe(name, seed, s, deep, dm, drill=None, self_play=False):
    gear, bot = fleet_match('field', s, deep, dm)
    gear = [dict(k, deep=deep, deathmatch=dm) for k in gear]
    rival = fleet_match('field' if self_play else 'tri', 0, deep, dm)[1]['policy']
    if drill:
        bot['policy']['field'] = drill
    bot['policy'] = round_policy(bot['policy'], dm)
    return name, seed, [0, s], gear, round_policy(rival, dm), bot


CASES = [
    probe('cover', 74101006, 50, True, True, 'hug'),
    probe('under', 75100003, 100, False, True, self_play=True),
    probe('south', 74101000, 100, True, False),
    probe('kite', 74101001, 0, False, False),
]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--case', choices=[p[0] for p in CASES])
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(exist_ok=True)
    for case in CASES:
        if not args.case or args.case == case[0]:
            verify(root, case)
