"""Check schedules and seed-paired summaries independently of any learned policy."""
import json
import unittest

import blue
import hold_reply
import intervene
import intervene_red
import intervene_referee as ref
import tick_referee


def baseline(name, deep, dm):
    return blue.release('frontier', deep, dm)


def examples(stage):
    games, _ = ref.fixtures(stage, baseline, intervene_red.POOL[0])
    for game in games:
        side = game['side']
        yield dict(seed=game['seed'], candidate=game['candidate'], rival=game['rival'], side=side,
                   ticks=20, result='ko', dead=[bool(side), not side], direct=[10, 4][::1-2*side],
                   poison=[2, 0][::1-2*side], switch=None)


class InterveneRefereeTest(unittest.TestCase):
    def test_disjoint_reserve_and_matching_seats(self):
        prior = (*hold_reply.RESERVED, *tick_referee.RESERVED, *hold_reply.POOL, *hold_reply.RED,
                 *intervene.POOL, *intervene_red.POOL)
        self.assertTrue(set(ref.RESERVED).isdisjoint(prior))
        reactions = {ref.tick.opponent(name)[1]['hybrid']['pivot']['second']['reactTo']
                     for name in ref.RESERVED}
        self.assertEqual(reactions, {'weapon', 'prayer', 'cast'})
        seen = set()
        starts = 0
        for stage in ref.TEST:
            games, _ = ref.fixtures(stage, baseline, intervene_red.POOL[0])
            starts += len(games)
            seeds = {g['seed'] for g in games}
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual(ref.key(a)[:-1], ref.key(b)[:-1])
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for field in ('gear', 'mobile', 'agents'):
                    self.assertEqual(a[field], b[field][::-1])
        self.assertEqual((len(seen), starts), (320, 6272))
        state = dict(blue=dict(policy=dict(force='rush')), screen=dict(order=list(intervene_red.POOL)))
        for stage in intervene.TRAIN:
            games, _ = intervene.fixtures(stage, state)
            self.assertTrue(seen.isdisjoint(g['seed'] for g in games))
            self.assertTrue(set(ref.RESERVED).isdisjoint(g['rival'] for g in games))
        with self.assertRaisesRegex(ValueError, 'Reserved'):
            ref.fixtures('counter', baseline, ref.RESERVED[0])

    def test_paired_activations_and_damage(self):
        rows = list(examples('primary'))
        for r in rows:
            if r['candidate'] == 'blue' and r['side']:
                r.update(choice='8/whip', frames=[[1]+[0]*17], dead=[False, True])
        report = ref.score('primary', reversed(rows))
        json.dumps(report, allow_nan=False)
        panel = report['panel']
        actor = panel['fighters']['blue']
        self.assertEqual(actor['choices'], {'8/whip': 192, 'rush': 192})
        self.assertEqual((actor['cues'], actor['activations'], actor['changedFromRush']), (192, 192, 192))
        self.assertEqual(actor['dps'], .875)
        self.assertEqual(panel['comparisons']['blue-rush']['winPct']['interval95'], [50, 50])
        self.assertEqual(panel['comparisons']['blue-frontier']['utility50']['interval95'], [.9, .9])
        self.assertEqual(report['against'][ref.RESERVED[0]]['fighters']['blue']['starts'], 128)

    def test_reject_unmatched_or_uncued_starts(self):
        rows = list(examples('ordinary'))
        for bad in (rows[1:], rows+rows[:1], [dict(rows[0], seed=1), *rows[1:]],
                    [dict(rows[0], ticks=0), *rows[1:]], [dict(rows[0], choice='8/whip'), *rows[1:]]):
            with self.assertRaises(ValueError):
                ref.score('ordinary', bad)
        rows[0]['direct'][0] += 1
        with self.assertRaisesRegex(ValueError, 'Abstention'):
            ref.score('ordinary', rows)

    def test_direct_fallback_and_mirror(self):
        rows = list(examples('deathmatch30'))
        data = ref.score('deathmatch30', rows)
        self.assertEqual(data['panel']['fighters']['blue']['starts'], 320)
        for rival in ('rush', 'frontier'):
            direct = data['direct'][rival]
            self.assertEqual((direct['starts'], direct['wins'], direct['losses']), (64, 32, 32))
            self.assertEqual(direct['difference']['winPct']['interval95'], [0, 0])
        direct = [r for r in rows if r['rival'] in ('rush', 'frontier')]
        direct[0]['ticks'] += 1
        with self.assertRaisesRegex(ValueError, 'Direct fallback'):
            ref.score('deathmatch30', rows)
        direct[2]['ticks'] += 1
        with self.assertRaisesRegex(ValueError, 'mirror'):
            ref.score('deathmatch30', rows)
