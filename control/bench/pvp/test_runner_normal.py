import unittest

from history import history, load
from runner_normal import COUNT, GENERAL, SEEDS, START, change, schedule, summarize


class NormalTest(unittest.TestCase):
    def test_normal_rules_and_pairing(self):
        self.assertGreater(START, max(SEEDS.values())+10000)
        matches = iter(schedule())
        for _ in range(8*6):
            a, b = next(matches), next(matches)
            self.assertEqual(a['mobile'], b['mobile'][::-1])
            self.assertEqual(a['agents'], b['agents'][::-1])
            self.assertEqual((a['side'], b['side']), (0, 1))
            self.assertTrue(a['gear'][0]['deep'])
            for m in (a, b):
                c = change(m, 'general', GENERAL)
                i = m['side']
                self.assertEqual(m['mobile'][1-i], c['mobile'][1-i])
                self.assertEqual(m['mobile'][i], {k: v for k, v in c['mobile'][i].items() if k != 'pursuit'})
                if m['gear'][0]['deathmatch']:
                    self.assertTrue(all(row[2] == 0 for p in m['mobile'] for row in p['tickRows']))

    def test_no_adjacent_intervention(self):
        a = dict(log=dict(distance=1, arm='base', tick=10), impact=1, casts=1, ticks=20,
                 win=0, alive=1, end='draw')
        row = dict(seed=1, results=dict(original=a, general=a, specialist=a))
        self.assertIsNone(summarize([row])['distantGainPP'])
        row['results']['specialist'] = dict(a, win=1, end='ko')
        with self.assertRaises(ValueError):
            summarize([row])

    def test_results_and_history(self):
        report = load('runner-normal')
        self.assertEqual(report['matched'], COUNT*12)
        for name, scores in report['pooled']['scores'].items():
            for metric, value in scores.items():
                self.assertEqual(value, sum(p['scores'][name][metric] for p in report['panels'].values()))
            self.assertLessEqual(scores['distantQuick'], scores['distantWins'])
            self.assertLessEqual(scores['distantWins'], scores['distant'])
            self.assertLessEqual(scores['quick'], scores['converted'])
        for row in history():
            self.assertTrue(0 <= row['wins'] <= row['survived'] <= row['fights'])
            if 'prior' in row:
                self.assertEqual(row['fights'], row['prior']['fights'])
        self.assertEqual(next(r['wins'] for r in history() if r['source'] == 'runner-normal'), report['pooled']['scores']['specialist']['wins'])
