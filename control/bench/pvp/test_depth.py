"""Specialist selection, holdout boundaries and paired replay."""
from collections import Counter
from contextlib import redirect_stdout
from io import StringIO
import json
import unittest

import depth
import depth_referee as ref


class DepthTest(unittest.TestCase):
    def test_ranking(self):
        base = dict(deaths=1, wins=8, points=804, tail=140, foes=15)
        more = dict(base, wins=10, points=814)
        risky = dict(more, deaths=2, wins=13, points=825)
        self.assertGreater(depth.rank(1, more, base), depth.rank(1, base, base))
        self.assertGreater(depth.rank(1, base, base), depth.rank(1, risky, base))
        for row in (base, more, risky):
            actual = depth.rank(30, row, base)[0] / (60*240)
            expected = .75*row['points']/(5*240) + .25*row['tail']/(5*48)
            self.assertAlmostEqual(actual, expected - max(0, row['deaths']-base['deaths'])/240)

    def test_specialists_and_blocks(self):
        model = json.loads(depth.MODEL.read_text())
        seen = set()
        for name in depth.TRAIN:
            level, g = name.split('-')
            history = model['history'][level][:3 if g == 'check' else int(g)]
            policies, (games, _) = depth.schedule(name, history)
            seeds = {r['seed'] for r in games}
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            self.assertEqual(len(games), 2*len(seeds)*len(policies))
            for game in games:
                kit = game['gear'][0]
                self.assertEqual((kit['deathmatch'], kit['deep'], game['safety']), (False, level == 'L30', 50))
        self.assertFalse(set(depth.EXTRA) & set(ref.TACTICS))
        for stage in ref.TEST:
            first, count, foes = ref.design(stage)
            seeds = set(range(first, first+count))
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            games, _ = depth.fixtures(stage, model)
            n = 5*len(foes) + (0 if stage.endswith('reactive') else 4)
            self.assertEqual(Counter(g['seed'] for g in games), {s: 2*n for s in seeds})
            for a, b in zip(games[::2], games[1::2], strict=True):
                for key in ('seed', 'candidate', 'rival'):
                    self.assertEqual(a[key], b[key])
                self.assertEqual((a['side'], b['side']), (0, 1))
                for key in ('mobile', 'gear', 'agents'):
                    self.assertEqual(a[key], b[key][::-1])
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                if a['candidate'] == 'blue':
                    label = 'L1' if stage.endswith('1') else 'L30'
                    self.assertEqual(a['mobile'][0]['population']['weights'],
                                     model['final'][label]['policy']['weights'])
        self.assertEqual(len(seen), 715)

    def test_training_replay(self):
        with redirect_stdout(StringIO()):
            model = depth.train(lambda stage, batch: depth.archive(stage))
        self.assertEqual(model, json.loads(depth.MODEL.read_text()))
        for finalist in model['final'].values():
            self.assertTrue(all(finalist['scores'][finalist['champion']]['changed'].values()))

    def test_archive_and_control_parity(self):
        model = json.loads(depth.MODEL.read_text())
        data = depth.report(model, depth.archive)
        self.assertEqual(data, json.loads(depth.RESULTS.read_text()))
        self.assertEqual(data['seeds'], 715)
        stage = 'first-escape1'
        rows = list(map(json.loads, depth.archive(stage).splitlines()))
        with self.assertRaisesRegex(ValueError, 'Missing'):
            ref.checked(stage, rows[:-1])
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            ref.checked(stage, rows+rows[:1])
        next(r for r in rows if r['candidate'] == 'rush')['ticks'] += 1
        with self.assertRaisesRegex(ValueError, 'fallback'):
            ref.checked(stage, rows)


if __name__ == '__main__':
    unittest.main()
