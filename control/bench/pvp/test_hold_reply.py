"""Check the paired hold experiment against saved local duels."""
import json
import unittest

import hold_reply as study


class HoldTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.state = json.loads(study.MODEL.read_text())

    def test_search_and_frozen_controls(self):
        self.assertEqual(study.fit(lambda name, batch: study.archive(name)), self.state)
        free = study.fighter('free')
        for actor, mode in [('explicit', 'explicit'), ('held', 'repeat')]:
            kit, plan = study.fighter(actor)
            self.assertEqual(plan['rushRead']['recheck'].pop('hold'), mode)
            self.assertEqual((kit, plan), free)
        self.assertTrue(set(study.RESERVED).isdisjoint(study.POOL + study.RED))
        self.assertEqual(self.state['weights'], study.candidates()[self.state['challenger']])

    def test_fresh_blocks_both_seats_and_safety(self):
        seen = set()
        for name in (*study.TRAIN, *study.TEST):
            games, _ = (study.train_batch if name in study.TRAIN else study.fixtures)(name, self.state)
            seeds = {g['seed'] for g in games}
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual(study.key(a)[:-1], study.key(b)[:-1])
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for k in ('mobile', 'agents', 'gear'):
                    self.assertEqual(a[k], b[k][::-1])
                self.assertEqual(bool(a.get('measureCombat')), name in study.AUDITS)

    def test_combat_trace_does_not_equate_an_input_to_a_roll(self):
        row = dict(ticks=10, inputs=[[1, 'e', 4151], [2, 'e', 811], [4, 'a', 1], [5, 'a', 1],
                                    [6, 'e', 1231], [7, 'a', 1]],
                   rolls=[[5, 'ranged', 0], [7, 'dagger', 1], [7, 'dagger', 0]], hits=[[10, 6]], direct=[6, 0])
        log = study.audit_row(row)
        self.assertEqual([log[k] for k in ('replacements', 'attacks', 'rolls', 'attackTicks', 'positiveHits')],
                         [1, 3, 3, 2, 1])
        self.assertEqual(log['postCueHitWait'], 5)
        with self.assertRaises(ValueError):
            study.audit_row(dict(row, hits=[]))

    def test_reject_second_hold_in_single_attack_policy(self):
        batch = study.train_batch('screen', self.state)
        lines = study.archive('screen').splitlines()
        first = json.loads(lines[0])
        first['holdStats'].update(started=2, completed=2)
        lines[0] = json.dumps(first).encode()
        with self.assertRaisesRegex(ValueError, 'Impossible hold'):
            study.checked(b'\n'.join(lines), batch)

    def test_full_reproduction(self):
        self.assertEqual(study.report(self.state, study.archive), json.loads(study.RESULTS.read_text()))
