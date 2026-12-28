"""Check independent paired results without running an engine or loading new weights."""
import json
import unittest

import blue
import hold_reply
import intervene
import intervene_red
import intervene_referee
import population_referee as ref
import tick_referee


def actor(name, deep, dm):
    return blue.release('frontier', deep, dm)


def decisions(index):
    counts = [0]*7
    counts[index] = 3
    return dict(turns=3, changes=0, actions=counts)


def examples(stage):
    for game in ref.fixtures(stage, actor)[0]:
        name, foe, side = game['candidate'], game['rival'], game['side']
        if name in ref.BASELINES:
            won = stage.endswith('30')
        else:
            won = name == 'red' or side == 0
        row = dict(candidate=name, rival=foe, seed=game['seed'], side=side, dead=[not won, won],
                   result='ko', ticks=10, direct=[12, 4], poison=[3, 1], switch=None)
        if name in ref.LEARNED:
            row['population'] = decisions(ref.LEARNED.index(name))
        if foe == 'blue':
            row['otherPopulation'] = decisions(1)
            if side == 1:
                row['dead'] = [True, True]
        yield row


class PopulationRefereeTest(unittest.TestCase):
    def test_fresh_reserved_pairs_and_seats(self):
        prior = (*hold_reply.RESERVED, *tick_referee.RESERVED, *hold_reply.POOL, *hold_reply.RED,
                 *intervene.POOL, *intervene_red.POOL, *intervene_referee.RESERVED)
        self.assertTrue(set(ref.RESERVED).isdisjoint(prior))
        second = [ref.tick_reply.opponent(b)[1]['hybrid']['pivot']['second'] for b in ref.RESERVED]
        self.assertEqual({s['reactTo'] for s in second}, {'prayer', 'weapon', 'cast'})
        seen = set()
        for stage in ref.TEST:
            games, _ = ref.fixtures(stage, actor)
            seeds = {g['seed'] for g in games}
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            self.assertEqual(len(games), 1536 if stage == 'reserved' else 1600)
            pairs = {(g['candidate'], g['rival']) for g in games}
            if stage != 'reserved':
                self.assertTrue(set(ref.DIRECT) <= pairs)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual(ref.key(a)[:-1], ref.key(b)[:-1])
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for field in ('gear', 'mobile', 'agents'):
                    self.assertEqual(a[field], b[field][::-1])
        self.assertEqual(len(seen), 192)

    def test_paired_and_direct_scores(self):
        result = ref.score('escape30', reversed(list(examples('escape30'))))
        json.dumps(result, allow_nan=False)
        panel = result['panel']
        self.assertEqual(panel['fighters']['red']['starts'], 320)
        self.assertEqual(panel['fighters']['blue']['population']['actions'][1], 960)
        self.assertEqual(panel['comparisons']['red-blue']['utility50']['interval95'], [.9, .9])
        direct = result['direct']['red-blue']
        self.assertEqual((direct['deaths'], direct['reverse']['deaths']), (32, 64))
        self.assertEqual(direct['reverse']['population']['actions'][1], 192)
        self.assertEqual(direct['difference']['deathPct']['interval95'], [-50, -50])
        self.assertEqual(direct['difference']['dps']['delta'], 2)
        self.assertEqual(direct['difference']['withPoison']['delta'], 2.5)

    def test_combined_resamples_within_depth(self):
        grouped = ref.combined({stage: list(examples(stage)) for stage in ref.pivot.HISTORY})
        for mode in ('escape', 'deathmatch'):
            data = grouped[mode]
            self.assertEqual(data['starts'], 3200)
            self.assertEqual(data['panel']['fighters']['red']['starts'], 640)
            self.assertEqual(data['direct']['red-rush']['starts'], 128)
            self.assertEqual(data['sameControls'], mode == 'deathmatch')
            # The control wins every deep game and loses every shallow game.
            # Pooling seeds before resampling would yield a nonzero interval width.
            for base in ref.BASELINES:
                self.assertEqual(data['panel']['comparisons']['red-'+base]['winPct']['interval95'], [50, 50])

    def test_reject_broken_pairs_and_logs(self):
        rows = list(examples('reserved'))
        for bad in (rows[1:], rows+rows[:1], [dict(rows[0], ticks=0), *rows[1:]],
                    [dict(rows[0], population=None), *rows[1:]],
                    [dict(rows[0], population=dict(decisions(0), changes=4)), *rows[1:]],
                    [dict(rows[0], population=dict(decisions(0), actions=[1, 2])), *rows[1:]]):
            with self.assertRaises(ValueError):
                ref.score('reserved', bad)
        blue_row = next(r for r in rows if r['candidate'] == 'blue')
        blue_row['population'] = decisions(6)
        with self.assertRaisesRegex(ValueError, 'Impossible population'):
            ref.score('reserved', rows)
        duel = list(examples('escape30'))
        duel[-1].pop('otherPopulation')
        with self.assertRaisesRegex(ValueError, 'Missing population'):
            ref.score('escape30', duel)

    def test_reject_changed_fallback(self):
        rows = list(examples('deathmatch1'))
        baseline = next(r for r in rows if r['candidate'] == 'rush')
        baseline['ticks'] += 1
        with self.assertRaisesRegex(ValueError, 'historical'):
            ref.score('deathmatch1', rows)
        baseline['ticks'] -= 1
        direct = next(r for r in rows if r['rival'] == 'rush')
        direct['population'] = decisions(3)
        with self.assertRaisesRegex(ValueError, 'direct'):
            ref.score('deathmatch1', rows)
