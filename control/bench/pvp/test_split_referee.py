"""Test paired population schedules and scoring without running a duel."""
import json
import unittest

import blue
import population_referee as prior
import split_referee as ref


def fighter(name, deep, dm):
    return blue.release('frontier', deep, dm)


def decisions(action):
    return dict(turns=2, changes=0, actions=[2*int(i == action) for i in range(7)])


def sample(stage):
    for g in ref.fixtures(stage, fighter)[0]:
        a, b, side = g['candidate'], g['rival'], g['side']
        won = a == 'redDM' or (a == 'blue' and side == 1) or (a in ref.BASELINES and stage.endswith('30'))
        row = dict(candidate=a, rival=b, side=side, seed=g['seed'], ticks=10, result='ko',
                   cell='escape30' if stage in ('reserved', 'repeat') else stage, switch=None,
                   dead=[not won, won], direct=[12, 4], poison=[3, 1])
        if a in ref.ROLES:
            row['population'] = decisions(2)
        if b in ref.ROLES:
            row['otherPopulation'] = decisions(1)
            if side:
                row['dead'] = [True, True]
        yield row


class SplitRefereeTest(unittest.TestCase):
    def test_holdouts_and_reversed_seats(self):
        seen = set()
        for stage in (*prior.TEST, 'repeat', 'confirm30'):
            first, count, _ = prior.design(stage)
            seen.update(range(first, first+count))
        for stage in ref.TEST:
            games, _ = ref.fixtures(stage, fighter)
            reserved = stage == 'reserved'
            self.assertEqual(len(games), 2688 if reserved else 2816)
            seeds = {g['seed'] for g in games}
            self.assertEqual(len(seeds), 64 if reserved else 32)
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            self.assertEqual({g['candidate'] for g in games}, set(ref.PLAYERS))
            if not reserved:
                pairs = {(g['candidate'], g['rival']) for g in games if g['rival'] in ref.PLAYERS}
                self.assertEqual(len(pairs), 9)
                self.assertEqual(set(ref.DIRECT), pairs)
            for a, b in zip(games[::2], games[1::2], strict=True):
                for field in ('seed', 'candidate', 'rival'):
                    self.assertEqual(a[field], b[field])
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for field in ('gear', 'mobile', 'agents'):
                    self.assertEqual(a[field], b[field][::-1])

    def test_reserved_controls_and_predecessors(self):
        result = ref.score('reserved', reversed(list(sample('reserved'))))
        json.dumps(result, allow_nan=False)
        self.assertNotIn('direct', result)
        self.assertEqual(set(result['against']), set(prior.RESERVED))
        for panel in (result['panel'], *result['against'].values()):
            for actor in ref.CHALLENGERS:
                for other in (*ref.PRIOR, *ref.BASELINES):
                    comparison = panel['comparisons'][actor+'-'+other]
                    self.assertEqual(comparison['utility50']['interval95'],
                                     [{'redDM': 1.8, 'redEscape': 0, 'blue': .9}[actor]]*2)
        self.assertEqual(result['panel']['fighters']['blue']['starts'], 384)

    def test_follow_up_panel(self):
        result = ref.score('repeat', sample('repeat'))
        self.assertEqual(set(result['panel']['fighters']), {'redEscape', 'frontier', 'rush', 'priorRed'})
        self.assertEqual(result['starts'], 1536)
        self.assertNotIn('direct', result)
        self.assertEqual(result['panel']['comparisons']['redEscape-rush']['utility50']['delta'], 0)

    def test_stratified_bootstrap_and_direct_perspectives(self):
        results = ref.combined({s: list(sample(s)) for s in ref.pivot.HISTORY})
        for mode in ('escape', 'deathmatch'):
            block = results[mode]
            self.assertEqual(block['starts'], 5632)
            self.assertEqual(block['sameControls'], mode == 'deathmatch')
            self.assertEqual(block['panel']['fighters']['redDM']['starts'], 640)
            # Controls only win at depth 30. Within-depth resampling fixes their share.
            comparison = block['panel']['comparisons']['redDM-frontier']
            self.assertEqual(comparison['winPct']['interval95'], [50, 50])
            self.assertEqual(comparison['deathPct']['interval95'], [-50, -50])
            direct = block['direct']['redDM-blue']
            self.assertEqual((direct['starts'], direct['deaths'], direct['reverse']['deaths']), (128, 64, 128))
            self.assertEqual(direct['population']['actions'][2], 256)
            self.assertEqual(direct['reverse']['population']['actions'][1], 256)
            self.assertEqual(direct['difference']['dps']['delta'], 2)
            self.assertEqual(direct['difference']['withPoison']['delta'], 2.5)

    def test_invalid_records_and_fallbacks(self):
        rows = list(sample('deathmatch1'))
        for bad in (rows[:-1], rows+rows[:1], [dict(rows[0], cell='escape1'), *rows[1:]],
                    [dict(rows[0], result='exit'), *rows[1:]], [dict(rows[0], population=None), *rows[1:]]):
            with self.assertRaises(ValueError):
                ref.score('deathmatch1', bad)
        for candidate, field, value in [('priorBlue', 'population', decisions(6)),
                                       ('rush', 'ticks', 13), ('redDM', 'otherPopulation', None)]:
            row = next(r for r in rows if r['candidate'] == candidate and
                       (field != 'otherPopulation' or r['rival'] == 'redEscape'))
            old = row[field]
            row[field] = value
            with self.assertRaises(ValueError):
                ref.score('deathmatch1', rows)
            row[field] = old
        next(r for r in rows if r['rival'] == 'rush')['population'] = decisions(1)
        with self.assertRaisesRegex(ValueError, 'direct'):
            ref.score('deathmatch1', rows)
