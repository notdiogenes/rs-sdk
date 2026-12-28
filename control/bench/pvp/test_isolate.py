import unittest

from isolate import ARMS, CORE, EXTENDED, FOCUS, HERE, START, WITHOUT, enabled, load, panel, setup


class IsolationTest(unittest.TestCase):
    def test_actor_only(self):
        stream = panel('focus')
        for m in [next(stream), next(stream)]:
            side = m['side']
            for a in ARMS:
                variant = setup(m, a, [f'omit_{a}'])
                self.assertEqual(variant['mobile'][side]['interventions'], [a])
                self.assertEqual(set(variant['alternatives'][0]), set(ARMS)-{a})
                self.assertEqual(variant['mobile'][1-side], m['mobile'][1-side])
                self.assertEqual(variant['agents'][1-side], m['agents'][1-side])
                self.assertNotIn('interventions', m['mobile'][side])
        self.assertEqual(set(enabled('both')) | set(enabled('neither')), set(ARMS))
        self.assertFalse(set(enabled('both')) & set(enabled('neither')))
        with self.assertRaises(ValueError):
            enabled('unknown')

    def test_schedule(self):
        focused = list(panel('focus'))
        other = list(panel('other'))
        self.assertEqual(len(focused), EXTENDED*2)
        self.assertEqual(len(other), CORE*10)
        self.assertEqual({m['context'] for m in focused}, {FOCUS})
        self.assertNotIn(FOCUS, {m['context'] for m in other})
        self.assertEqual({m['seed'] for m in other}, set(range(START, START+CORE)))
        for m, n in zip(focused[::2], focused[1::2], strict=True):
            self.assertEqual(m['seed'], n['seed'])
            self.assertEqual(m['mobile'], n['mobile'][::-1])

    def test_reproduction_and_counts(self):
        report = load(HERE/'isolation.json')
        prior = load(HERE/'opponent-results.json')['combat'][FOCUS]['scores']
        for arm, name in [('adaptive', 'adaptive'), ('full', 'forecast')]:
            self.assertEqual(report['original']['scores'][arm], prior[name])
        self.assertEqual(report['balanced']['scores']['full']['fights'], 12*CORE)
        self.assertEqual(len(report['panels']), 6)
        for ctx, cell in report['panels'].items():
            actors = set(ARMS) | {'adaptive', 'full'}
            if ctx == FOCUS:
                actors.update([*WITHOUT, 'both', 'neither'])
            self.assertEqual(set(cell['scores']), actors)
            for a, row in cell['scores'].items():
                self.assertEqual(row['fights'], 2*(EXTENDED if ctx == FOCUS else CORE))
                self.assertLessEqual(row['wins'], row['survived'])
                self.assertLessEqual(row['converted'], row['impacts'])
                self.assertLessEqual(row['quick'], row['converted'])
                if row.get('changed') == 0:
                    ref = 'full' if a in WITHOUT else 'adaptive'
                    self.assertEqual({k:v for k,v in row.items() if k != 'changed'}, cell['scores'][ref])
            if ctx.endswith('/1'):
                self.assertEqual(cell['scores']['freeze']['changed'], 0)
