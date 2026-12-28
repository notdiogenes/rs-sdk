"""Regression checks for per-tick cooperation and the independent referee."""
import json
import unittest

import tick_reply as train
import tick_referee as ref


class TickReplyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads(train.MODEL.read_text())
        cls.distinct = json.loads(ref.DISTINCT.read_text())

    def test_rebuild_searches_and_selection(self):
        self.assertEqual(ref.rebuild(ref.archive), (self.model, self.distinct))
        self.assertEqual(self.model['blue']['selected'], 'rush')
        self.assertEqual(self.model['blue']['candidate'], 'gen1')
        self.assertEqual(self.distinct['selected'], '9/whip/11')
        self.assertNotIn(self.model['red']['selected'], self.distinct['unique'])

    def test_frozen_network_only_sees_features_and_prior_cue(self):
        kit, actor = train.policy(self.model['blue']['weights'])
        rule = actor['rushRead'].pop('recheck')
        self.assertEqual((kit, actor), train.short.fighter(train.short.BASE))
        self.assertEqual(set(rule), {'tick', 'delay', 'cues', 'dynamic'})
        self.assertEqual(rule['cues'], train.short.PRIOR['rule']['cues'])
        self.assertEqual(set(rule['dynamic']), {'attack', 'protect'})
        for key, count in [('attack', 4), ('protect', 3)]:
            self.assertEqual([len(w) for w in rule['dynamic'][key]], [18]*count)

    def test_held_out_behaviors_and_no_seed_leakage(self):
        pool = set(train.POOL + train.RED)
        self.assertTrue(pool.isdisjoint(ref.RESERVED))
        for name in pool:
            change = train.opponent(name)[1]['hybrid']['pivot'].get('second', {})
            self.assertNotIn('reactTo', change)
        for name in ref.RESERVED:
            self.assertIn('reactTo', train.opponent(name)[1]['hybrid']['pivot']['second'])
        seen = set()
        for stage in (*train.TRAIN, 'distinct'):
            seeds = {json.loads(line)['seed'] for line in ref.archive(stage).splitlines()}
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
        for stage in (*ref.TEST, *ref.DIAGNOSTICS):
            batch = ref.fixtures(stage, self.model) if stage in ref.TEST else ref.diagnostic(stage, self.model, self.distinct)
            games, nets = batch
            seeds = {g['seed'] for g in games}
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual(train.key(a)[:-1], train.key(b)[:-1])
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for field in ('gear', 'agents', 'mobile'):
                    self.assertEqual(a[field], b[field][::-1])

    def test_detect_missed_decision_or_early_ending(self):
        batch = ref.fixtures('reserved', self.model)
        lines = ref.archive('reserved').splitlines()
        i = next(i for i, line in enumerate(lines) if 'tickStats' in json.loads(line))
        for field in ('endSecond', 'ticks'):
            bad = lines.copy()
            row = json.loads(bad[i])
            if field == 'ticks':
                row['tickStats']['ticks'] -= 1
            else:
                row[field] = 1
            bad[i] = json.dumps(row).encode()
            with self.assertRaises(ValueError):
                train.checked(b'\n'.join(bad), batch)

    def test_masked_decisions_remain_inherited(self):
        batch = ref.diagnostic('isolate', self.model, self.distinct)
        rows = train.checked(ref.archive('isolate'), batch)
        for row in rows.values():
            if row['candidate'] in ('prayerOnly', 'attackOnly'):
                key = 'attacks' if row['candidate'] == 'prayerOnly' else 'prayers'
                self.assertEqual(row['tickStats'][key][0], row['tickStats']['ticks'])
