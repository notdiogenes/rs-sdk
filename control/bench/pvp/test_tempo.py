import unittest

from tempo import (BIS_DUELS, CONFIRM, DUELS, POOL, SAFETIES, SETS, TEST, TRAIN, VALID, choose, exploration, openings,
                   RISKS, compare, RIVALS)


class TempoTest(unittest.TestCase):
    def test_splits_and_openings(self):
        import balance
        splits = (TRAIN, VALID, TEST, DUELS, CONFIRM, BIS_DUELS, balance.TRAIN, balance.VALID, balance.TEST)
        self.assertEqual(len(set().union(*splits)), sum(map(len, splits)))
        for g in SETS:
            plans = exploration(g)
            self.assertEqual(len(plans), len(openings(g))*len(RISKS))
            for plan in plans.values():
                self.assertFalse(plan['attackFirst'] and plan['advance'])
        self.assertGreater(len(openings('bis')), len(openings('random')))

    def test_reject_regressions_and_break_ties(self):
        keys = [(seed, name, side) for seed in VALID for name in POOL for side in (0, 1)]
        for s in SAFETIES:
            current, new = f'{s}-current', f'{s}-start1'
            options = {current: 0, new: 1}
            rows = {n: dict.fromkeys(keys, (0, 1, '')) for n in options}
            def pick():
                return choose(s, options, rows)['policy']
            self.assertEqual(pick(), 0)
            rows[new][keys[0]] = (1, 1, '')
            self.assertEqual(pick(), 1)
            rows[new][keys[1]] = (0, 0, '')
            self.assertEqual(pick(), 0)
            del rows[new][keys[0]]
            with self.assertRaises(ValueError):
                pick()

    def test_both_seats_and_unseen_filter(self):
        new = {(1, name, side): (int(name not in POOL and side == 0), 1, '')
               for name in RIVALS for side in (0, 1)}
        old = dict.fromkeys(new, (0, 1, ''))
        data = {'bis': {'50-current': old, '50-new': new}}
        self.assertEqual(compare(data, ['bis'], 50, POOL, [1])['wins']['delta'], 0)
        unseen = set(RIVALS)-set(POOL)
        row = compare(data, ['bis'], 50, unseen, [1])
        self.assertEqual(row['new']['fights'], 2*len(unseen))
        self.assertEqual(row['wins'], dict(delta=0.5, interval=[0.5, 0.5]))
        del new[1, 'guard', 1]
        with self.assertRaises(ValueError):
            compare(data, ['bis'], 50, RIVALS, [1])

    def test_frozen_selection(self):
        from balance import first
        from guard import incumbent
        arena, model = incumbent(), first()
        for g in SETS:
            self.assertEqual(arena[g]['100'], model[g]['100'])
            for s in SAFETIES:
                entry = model[g][str(s)]
                stats = entry['validation']
                chosen = stats[entry['generation']]
                self.assertEqual(chosen['fights'], 2*len(POOL)*len(VALID))
                for key in ('wins', 'survived'):
                    self.assertGreaterEqual(chosen[key], stats[f'{s}-current'][key])

    def test_queued_ko_only_excuses_dead_fighters_shield(self):
        from mobile_compare import check_effect
        view = dict(hp=1, shield=1187, shieldSlot=1, worn=[-1]*14)
        act = dict(equip=1187, slot=1)
        check_effect(view, act, view, {'dead': True})
        check_effect(view, act, dict(view, dead=True))
        with self.assertRaises(ValueError):
            check_effect(view, act, view, {'dead': False})
        with self.assertRaises(ValueError):
            check_effect(dict(view, hp=3), act, view, {'dead': True})
