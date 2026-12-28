"""Regression checks for the cooperative six-tick response study."""
import json
import unittest

import short_reply as sr


class ReplyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads(sr.MODEL.read_text())

    def test_refit_from_paired_training_logs(self):
        model = sr.freeze(sr.archive)
        self.assertEqual(model, self.model)
        self.assertEqual((model['choice'], model['challenger'], model['opponent']),
                         (sr.BASE, 'whip/melee', '6/weave'))

    def test_frozen_openings_and_unchanged_networks(self):
        kit, base = sr.fighter(sr.BASE)
        for a in sr.ARMS[1:]:
            gear, plan = sr.fighter(a)
            read = plan['rushRead'].pop('recheck')
            self.assertEqual((gear, plan), (kit, base))
            self.assertEqual(read['tick'], 5)
            self.assertEqual(read['cues'], sr.PRIOR['rule']['cues'])
            self.assertTrue(set(read['reply']) <= {'protect', 'attack'})
        initial = sr.red(sr.RED)
        for b in sr.CHANGES:
            gear, plan = sr.red(b)
            second = plan['hybrid']['pivot'].pop('second')
            self.assertEqual((gear, plan), initial)
            self.assertGreater(second['tick'], 5)
        with self.assertRaises(ValueError):
            sr.red('4/weave')

    def test_disjoint_blocks_and_paired_components(self):
        stages = [('screen', None), ('validation', self.model['arms']),
                  ('red', self.model), ('redcheck', self.model)]
        batches = [(name, sr.training(name, options)[0]) for name, options in stages]
        batches.extend((name, sr.holdout(name, self.model)[0]) for name in sr.EVAL)
        used = set()
        for stage, games in batches:
            seeds = {g['seed'] for g in games}
            self.assertTrue(used.isdisjoint(seeds))
            used.update(seeds)
            if stage in ('pivot', 'rematch'):
                extra, _ = sr.components(stage, self.model)
                self.assertEqual({g['seed'] for g in extra}, seeds)
                games += extra
            self.assertEqual(len(games), len({sr.key(g) for g in games}))
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                self.assertEqual(sr.key(a)[:-1], sr.key(b)[:-1])
                for field in ('gear', 'agents', 'mobile'):
                    self.assertEqual(a[field], b[field][::-1])

    def test_reject_wrong_second_change_and_reply_tick(self):
        rows = sr.archive('red').splitlines()
        i = next(i for i, line in enumerate(rows) if 'reply' in json.loads(line))
        for field in ('second', 'reply'):
            bad = rows.copy()
            bad[i] = json.dumps(dict(json.loads(bad[i]), **{field: 4})).encode()
            with self.assertRaises(ValueError):
                sr.red_scores(b'\n'.join(bad), 'red', self.model)

    def test_original_red_never_triggers_a_reply(self):
        rows = sr.checked(sr.archive('open'), sr.holdout('open', self.model))
        for (seed, name, rival, side), row in rows.items():
            if name == 'reply':
                self.assertNotIn('reply', row)
                self.assertTrue(sr.gate.same(row, rows[seed, 'previous', rival, side]))
