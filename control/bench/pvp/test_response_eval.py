"""Seat projection, unique starts and paired scoring of the response holdouts."""
from copy import deepcopy
import json
import unittest
from unittest.mock import patch

import blue
import red_open
import response_eval as evaluation


def fixture(deep, dm):
    group = {name: blue.release(name, deep, dm) for name in ('frontier', *evaluation.GROUPS)}
    if not dm:
        group['blue'] = blue.policy(deep, dm)
        group['expanded'] = red_open.policy(deep, dm)
    group['response'] = group['frontier'] if dm else group['blue']
    # The network alone distinguishes this exploratory test policy.
    group['exploratory'] = deepcopy(group['response'])
    group['exploratory'][1]['network']['example'] = True
    return group


class ResponseEvalTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with patch.object(evaluation, 'actors', fixture):
            cls.frozen = evaluation.schedule(101, 501)
        cls.games, _, cls.sources, cls.hashes = cls.frozen
        cls.rows = [dict(seed=g['seed'], candidate=g['candidate'], rival=g['rival'], side=g['side'],
                         dead=[False, True], result='ko', direct=[10, 2], poison=[1, 0], ticks=10)
                    for g in cls.games]

    def test_unique_physical_games(self):
        self.assertEqual(len(self.sources), 6400)
        # 640 history duplicates and 64 direct mirrors in deathmatch, 512 Blue 2 repeats.
        self.assertEqual(len(self.games), 6400-640-64-512)
        for ctx, digests in self.hashes.items():
            self.assertNotEqual(digests['exploratory'], digests['response'])
            baseline = 'frontier' if ctx.startswith('deathmatch') else 'blue'
            self.assertEqual(digests['response'], digests[baseline])
        for target, src in self.sources.items():
            self.assertEqual(src[0], target[0])
            self.assertEqual(self.sources[src], src)
        self.assertEqual(self.sources[501, 'blue', 'expanded', 1], (501, 'response', 'expanded', 1))
        self.assertEqual(self.sources[165, 'response', 'frontier', 1], (165, 'response', 'frontier', 0))
        self.assertEqual(self.sources[101, 'response', 'frontier', 1], (101, 'response', 'frontier', 1))

    def test_mirror_reverses_perspective(self):
        restored = evaluation.restore(self.rows, self.games, self.sources)
        mirror = restored[165, 'response', 'frontier', 1]
        self.assertEqual(mirror['dead'], [True, False])
        self.assertEqual(mirror['direct'], [2, 10])
        self.assertEqual(mirror['poison'], [0, 1])
        self.assertEqual(restored[501, 'blue', 'expanded', 1]['dead'], [False, True])

    def test_report_with_reuse(self):
        raw = '\n'.join(map(json.dumps, self.rows)).encode()
        result = evaluation.build(raw, 101, 501, self.frozen)
        self.assertEqual(result['reused'], 1216)
        self.assertEqual(result['deathmatch']['shallow']['usage']['reused'], 352)
        self.assertEqual(result['redOpen']['deep']['usage']['reused'], 256)
        mirror = result['deathmatch']['direct']['response-frontier']
        self.assertEqual((mirror['wins'], mirror['losses']), (64, 64))
        self.assertEqual(mirror['difference']['utility50']['interval95'], [0, 0])
        self.assertEqual(result['escape']['panel']['response']['starts'], 640)
        self.assertEqual(result['redOpen']['panel']['blue']['starts'], 512)
        for depth in ('shallow', 'deep'):
            self.assertEqual(result['redOpen'][depth]['differences']['response-blue']['winPct']['delta'], 0)

    def test_rejects_wrong_seeds_and_corrupt_runs(self):
        with self.assertRaises(ValueError):
            evaluation.verify_seeds(101, 501)
        for rows in (self.rows[:-1], self.rows+[self.rows[0]],
                     [dict(self.rows[0], result='exit'), *self.rows[1:]]):
            with self.assertRaises(ValueError):
                evaluation.restore(rows, self.games, self.sources)
