"""Check the actual frozen opponent fixtures and score synthetic outcomes only."""
from itertools import product
import json
import unittest

import wide_pool
import wide_referee as ref


def fighter(name, deep, dm):
    return wide_pool.fighter('priorBlue' if name == 'blue' else name, deep, dm)


def log(index):
    return dict(turns=2, changes=0, actions=[2*int(i == index) for i in range(7)])


def sample(stage):
    for g in ref.fixtures(stage, fighter)[0]:
        a, b, side = g['candidate'], g['rival'], g['side']
        won = side == 0
        if a == 'blue' and b in wide_pool.TEST:
            if b != 'priorRed':
                won = b not in ('redDM', 'redEscape')
        row = dict(candidate=a, rival=b, side=side, seed=g['seed'], ticks=10, result='ko',
                   cell='escape30' if stage == 'reserved' else stage, switch=None,
                   dead=[not won, won], direct=[12, 4], poison=[3, 1])
        if a in ref.ROLES:
            row['population'] = log(2)
        if b in ref.ROLES:
            row['otherPopulation'] = log(1)
            if b == 'priorBlue' and side:
                row['dead'] = [True, True]
        yield row


class WideRefereeTest(unittest.TestCase):
    def test_full_schedule(self):
        seen = set()
        total = 0
        foes = ('redDM', 'redEscape', 'priorRed', 'redOpen', 'feint', 'field', 'tri', 'mixed', 'bis')
        for stage in ref.TEST:
            reserved = stage == 'reserved'
            first = 1051000000 if reserved else 1052000000+32*ref.pivot.HISTORY.index(stage)
            seeds = set(range(first, first+(64 if reserved else 32)))
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            pairs = set(product(ref.PLAYERS, ref.RESERVED if reserved else foes))
            if not reserved:
                pairs.update(('blue', b) for b in ('priorBlue', 'rush', 'frontier'))
            expected = set(product(seeds, pairs, (0, 1)))
            games, _ = ref.fixtures(stage, fighter)
            total += len(games)
            for g in games:
                side = g['side']
                pair = g['candidate'], g['rival']
                expected.remove((g['seed'], pair, side))
                self.assertEqual(g['safety'], 50)
                for name, plan in zip(pair, g['mobile'][::1-2*side], strict=True):
                    self.assertEqual(plan.get('population', {}).get('role'), ref.ROLES.get(name))
                if reserved:
                    t, attack, d, cue = g['rival'].split('/')
                    self.assertEqual(g['mobile'][1-side]['hybrid']['pivot']['second'],
                                     dict(tick=int(t), attack=attack, duration=int(d), reactTo=cue))
                    self.assertTrue(all(k['deep'] and not k['deathmatch'] for k in g['gear']))
            self.assertFalse(expected)
        self.assertEqual(total, 11520)
        self.assertEqual(len(seen), 192)

    def test_reserved(self):
        result = ref.score('reserved', reversed(list(sample('reserved'))))
        json.dumps(result, allow_nan=False)
        self.assertNotIn('direct', result)
        self.assertFalse(result['sameControls'])
        self.assertEqual(set(result['against']), {'7/darts/11/weapon', '10/whip/15/cast', '13/weave/18/prayer'})
        self.assertEqual(result['panel']['fighters']['blue']['starts'], 384)
        self.assertEqual(result['consistency']['blue']['ties'], 3)
        for label, value in result['tailComparisons'].items():
            self.assertEqual(value, result['panel']['comparisons'][label]['utility50'])

    def test_combined_consistency_and_direct_reverse(self):
        rows = {s: list(sample(s)) for s in ref.pivot.HISTORY}
        results = ref.combined(rows)
        json.dumps(results, allow_nan=False)
        for mode, result in results.items():
            self.assertEqual(result['starts'], 4992)
            self.assertEqual(result['sameControls'], mode == 'deathmatch')
            self.assertEqual(result['panel']['fighters']['blue']['starts'], 1152)
            self.assertEqual(result['consistency']['blue'], dict(
                worstUtility50=0, bestUtility50=1.8, rangeUtility50=1.8, worstThreeUtility50=.3,
                worstOpponents=['redDM', 'redEscape'], gains=6, ties=1, losses=2))
            self.assertEqual(result['consistency']['priorBlue']['ties'], 9)
            for label in ('blue-priorBlue', 'blue-frontier', 'blue-rush'):
                self.assertEqual(result['tailComparisons'][label], dict(delta=-.6, interval95=[-.6, -.6]))
            self.assertEqual(result['panel']['comparisons']['blue-priorBlue']['utility50']['interval95'], [.4, .4])
            duel = result['direct']['blue-priorBlue']
            self.assertEqual((duel['starts'], duel['deaths'], duel['reverse']['deaths']), (128, 64, 128))
            self.assertEqual(duel['population']['actions'][2], 256)
            self.assertEqual(duel['reverse']['population']['actions'][1], 256)
            self.assertEqual(duel['difference']['withPoison']['delta'], 2.5)

    def test_paired_bootstrap(self):
        # Opposing seed effects must cancel, with fixed shares of both depths.
        rows = {s: list(sample(s)) for s in ref.pivot.HISTORY}
        for s, games in rows.items():
            for r in games:
                if r['candidate'] == 'blue' and r['rival'] in ('redDM', 'redEscape', 'priorRed'):
                    won = ((r['seed'] % 2 == 0) == (r['rival'] == 'redDM')
                           if r['rival'] != 'priorRed' else s.endswith('30'))
                    r['dead'] = [not won, won]
        for result in ref.combined(rows).values():
            interval = result['panel']['comparisons']['blue-frontier']['utility50']['interval95']
            self.assertEqual(interval, [.6, .6])
            lo, hi = result['against']['redDM']['comparisons']['blue-frontier']['utility50']['interval95']
            self.assertLess(lo, 0)
            self.assertGreater(hi, 0)

    def test_bottom_three_reranked_each_draw(self):
        rows = list(sample('deathmatch1'))
        # Two fixed losses, then two tied foes with opposing seed effects. Either
        # can occupy third place. Fixing the order would give a positive upper CI.
        for r in rows:
            if r['candidate'] == 'blue' and r['rival'] in ('priorRed', 'redOpen'):
                win = (r['seed'] % 2 == 0) == (r['rival'] == 'priorRed')
                r['dead'] = [not win, win]
        result = ref.score('deathmatch1', rows)
        tail = result['tailComparisons']['blue-priorBlue']
        self.assertEqual(tail['delta'], -.6)
        self.assertEqual(tail['interval95'][1], -.6)
        self.assertLess(tail['interval95'][0], -.6)

    def test_invalid_logs_and_fallbacks(self):
        rows = list(sample('deathmatch1'))
        for bad in (rows[:-1], rows+rows[:1], [dict(rows[0], cell='escape1'), *rows[1:]],
                    [dict(rows[0], result='exit'), *rows[1:]], [dict(rows[0], population=log(4)), *rows[1:]],
                    [dict(rows[0], otherPopulation=None), *rows[1:]]):
            with self.assertRaises(ValueError):
                ref.score('deathmatch1', bad)
        for a, b, field, new in [('blue', 'priorBlue', 'otherPopulation', log(5)),
                                 ('rush', 'priorRed', 'otherPopulation', log(2)),
                                 ('rush', 'redOpen', 'ticks', 13), ('blue', 'rush', 'population', log(3))]:
            r = next(r for r in rows if (r['candidate'], r['rival']) == (a, b))
            old, r[field] = r[field], new
            with self.assertRaises(ValueError):
                ref.score('deathmatch1', rows)
            r[field] = old
