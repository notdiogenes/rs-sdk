"""Regression checks for permanent signed-off historical comparisons."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np

import permanent as bench
from permanent_pool import FIELD
import scorecard as score


class ScoreTests(unittest.TestCase):
    @staticmethod
    def rows():
        return [[bench.FIRST+i, foe, side, 5, 'ko', bool(side), True, 4, 2, 1, 0, 1-side]
                for i in range(bench.COUNT) for foe in FIELD for side in (0, 1)]

    def test_counts(self):
        output = score.metrics(score.tensor(self.rows()).sum(axis=0))
        self.assertEqual(output['winPct'], 50.)
        self.assertEqual(output['survivalPct'], 50.)
        self.assertEqual(output['mutual'], len(FIELD)*bench.COUNT)
        self.assertEqual(output['score'], .9)
        self.assertEqual(output['weakestThree'], .9)
        self.assertEqual(output['dps'], 2.)
        self.assertEqual(output['incomingDps'], 1.)
        self.assertEqual(output['netDps'], 1.)
        self.assertEqual(output['withPoison'], 2.5)
        self.assertEqual(output['damageRatio'], 2.)
        self.assertEqual(output['conversionPct'], 100.)
        raw = self.rows()
        for row in raw:
            row[8] = row[11] = 0
        output = score.metrics(score.tensor(raw).sum(axis=0))
        self.assertIsNone(output['conversionPct'])
        self.assertIsNone(output['damageRatio'])

    def test_timeout_requires_explicit_opt_in(self):
        from mobile import check_row

        row = dict(dead=[False, False], gear=[dict(deathmatch=True)], ticks=3000, hp=[4, 4],
                   records=[dict(events=[[3000, 3090, 3525, 4]]) for _ in range(2)],
                   outcome='timeout')
        check_row(row, allow_timeout=True)
        with self.assertRaises(ValueError):
            check_row(row)
        with self.assertRaises(ValueError):
            check_row(dict(row, ticks=2999), allow_timeout=True)
        rows = self.rows()
        for case in rows:
            case[0] += 20000
        rows[0][3:7] = [3000, 'timeout', False, False]
        args = ('deathmatch1', 'reference', rows, {name: name for name in FIELD})
        with self.assertRaises(ValueError):
            bench.validate(*args)
        bench.validate(*args, allow_timeout=True)
        rows[0][3] = 2999
        with self.assertRaises(ValueError):
            bench.validate(*args, allow_timeout=True)

    def test_reject_broken_panels(self):
        rows = self.rows()
        aliases = {name: 'test' for name in FIELD}
        def check(records):
            bench.validate('escape1', 'reference', records, aliases)
        check(rows)
        for bad in (rows[:-1], rows+rows[:1]):
            with self.assertRaises(ValueError):
                check(bad)
        for column, value in [(0,0), (1,'unknown'), (2,True), (3,-1), (4,'exit'),
                              (5,1), (7,-3), (8,0), (11,2)]:
            broken = copy.deepcopy(rows)
            broken[0][column] = value
            with self.assertRaises(ValueError):
                check(broken)

    def test_reference_stays_fixed(self):
        names = ('script', 'frontier', 'blue')
        ids = {c: {n:n for n in names} for c in bench.CELLS}
        x = np.ones((3,4,2,bench.COUNT,len(FIELD),len(score.COUNTS)), dtype=int)
        x[...,0] = 2
        x[...,2] = 0
        x[1,:,0,...,1] = 2
        x[2,:,1,...,1] = 2
        cards, _, pairs = score.summaries(ids, x, dict.fromkeys(names, 'script'), draws=50)
        self.assertEqual({p['control'] for p in pairs if p['comparison']=='referenceBest'}, {'frontier'})
        self.assertTrue(all(p['winPct']==p['winPctHigh']==p['winPctLow']==0
                            for p in pairs if p['model']==p['control']))
        self.assertEqual({p['model'] for p in cards if p['block']=='pooled' and p['rank']==1},
                         {'frontier','blue'})

    def test_snapshot_and_seed_contract(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)/'spec'
            bench.snapshot(directory)
            for cell in bench.CELLS:
                actors, ids = bench.frozen(cell, directory)
                self.assertEqual(ids, bench.fixtures(cell)[1])
                self.assertEqual(set(ids.values()), set(actors))
                seeds = set()
                for block in bench.BLOCKS:
                    games, _ = bench.schedule(cell, actors, ids, [ids['wide']], block)
                    self.assertEqual(len(games), len(FIELD)*bench.COUNT*2)
                    for a, b in zip(games[::2], games[1::2], strict=True):
                        self.assertEqual(a['gear'], b['gear'][::-1])
                        self.assertEqual(a['mobile'], b['mobile'][::-1])
                        self.assertEqual(a['agents'], b['agents'][::-1])
                        self.assertEqual((a['safety'], b['safety']), (50,50))
                    current = {g['seed'] for g in games}
                    self.assertFalse(seeds & current)
                    seeds.update(current)
            path = directory/'manifest.json'
            changed = json.loads(path.read_text())
            changed['cells']['escape1']['players']['wide'] = 'bad'
            path.write_text(json.dumps(changed))
            with self.assertRaisesRegex(ValueError, 'fingerprints'):
                bench.frozen('escape1', directory)
            with self.assertRaises(ValueError):
                bench.first_seed('escape30', 'confirmation', bench.FIRST+1)

    def test_frozen_policy_as_own_challenger(self):
        # An aliased model can tie for first, but can never become its own incumbent.
        actors, ids = bench.frozen('escape1')
        self.assertEqual(bench.digest(actors[ids['depth']]), ids['depth'])
        names = ('script', 'frontier', 'depth', 'challenger')
        players = {c: dict(zip(names, ['A','B','C','C'], strict=True)) for c in bench.CELLS}
        x = np.ones((4,4,2,bench.COUNT,len(FIELD),len(score.COUNTS)), dtype=int)
        x[...,0] = 2
        x[...,2] = 0
        x[2:,...,1] = 2
        _, _, pairs = score.summaries(players, x, dict.fromkeys(names, 'depth'), draws=50)
        for r in pairs:
            if r['model']=='challenger' and r['comparison'] in ('previous','referenceBest'):
                self.assertEqual(r['control'], 'depth')
                for metric in ('score','netDps','winPct','survivalPct'):
                    self.assertEqual([r[metric+s] for s in ('','Low','High')], [0,0,0])
