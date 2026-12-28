import unittest
from collections import Counter

from combat_metrics import accuracy, mean_damage, roll_stats
from intercept import HERE, RETEST, COUNT, load, setup, starts
from matched import FIRST, MODELS, PROBES, SIGNAL, trial
from matched_report import first_difference, timing, verify


class MeasuresTest(unittest.TestCase):
    def test_inclusive_draws_and_damage_cap(self):
        for a in range(9):
            for b in range(9):
                hits = sum(x > y for x in range(a+1) for y in range(b+1))
                self.assertAlmostEqual(accuracy(a, b), hits/((a+1)*(b+1)))
                self.assertAlmostEqual(mean_damage(a, b), sum(min(x, b) for x in range(a+1))/(a+1))

    def test_protection_and_incoming_exposure(self):
        r = dict(side=0, style='dagger', attack=1, defence=0, max=10, hp=99,
                 accurate=False, protected=True, robes=True)
        c = roll_stats([r, dict(r, protected=False)], 1)
        self.assertEqual(c['in_expected'], 4)
        self.assertEqual(c['in_rolled'], 0)
        self.assertEqual(c['mitigated'], 1)
        self.assertEqual(c['unprotectedExposure'], 1)
        self.assertEqual(c['in_dagger_robes'], 2)
        with self.assertRaises(ValueError):
            roll_stats([dict(r, damage=7)], 0)

    def test_groups_and_silent_divergence(self):
        self.assertEqual([timing(10, t) for t in (None, 9, 10, 11, 16, 17)],
                         ['noOrder', 'after', 'same', 'oneToSix', 'oneToSix', 'earlier'])
        a = dict(audit=dict(commands=[[None, None]]))
        b = dict(audit=dict(commands=[[None, {'eat': 1}]]))
        self.assertEqual(first_difference(a, b, 1), 0)
        with self.assertRaisesRegex(ValueError, 'Rival'):
            first_difference(a, b, 0)
        with self.assertRaisesRegex(ValueError, 'without an offer'):
            verify(dict(latest=dict(step=[{}, {}], ticks=1), adaptive=dict(ticks=2)), 0)

    def test_design(self):
        self.assertGreaterEqual(FIRST, RETEST + COUNT)
        self.assertTrue(SIGNAL['signal'])
        assignments = Counter()
        for m in starts(FIRST, COUNT):
            s = m['side']
            self.assertEqual(m['context'], '50/1/0')
            assignments[s, m['mobile'][1-s]['reacquire']] += 1
            if m['seed'] == FIRST:
                for arm in PROBES:
                    match = trial(m, arm)
                    plan = match['mobile'][s].pop('intercept')
                    self.assertEqual(match, dict(setup(m, 'adaptive'), measureCombat=True))
                    self.assertTrue(plan['signal'])
                    if arm.startswith('wait'):
                        self.assertEqual(plan, dict(SIGNAL, reconsider=int(arm[-1])))
        self.assertEqual(assignments, {(s, d): COUNT//4 for s in range(2) for d in range(4)})


    def test_saved_panel(self):
        data = load(HERE/'matched-results.json')
        self.assertEqual(data['firstSeed'], FIRST)
        self.assertEqual(data['seeds'], COUNT)
        self.assertEqual(data['modelRounds'], COUNT*2*len(MODELS))
        n = COUNT*2 - data['choices']['none']
        self.assertEqual(sum(data['choices'].values()), COUNT*2)
        self.assertEqual(data['probeRounds'], n*len(PROBES))
        self.assertEqual(data['best'], max(data['utility'], key=data['utility'].get))
        self.assertEqual(data['previous'], 'early')
        self.assertEqual(data['allStarts']['base'], data['allStarts']['adaptive'])
        for arm in (*MODELS, *PROBES):
            c = data['allStarts'][arm]
            e = data['matched'][arm]
            self.assertEqual((c['fights'], e['fights']), (COUNT*2, n))
            if arm in MODELS:
                self.assertAlmostEqual(data['utility'][arm], (c['wins']+.8*c['survived'])/(COUNT*2))
            for panel in (c, e):
                self.assertEqual(panel['survived']+panel['deaths'], panel['fights'])
                self.assertEqual(panel['ready']+panel['cooldown'], panel['ticks'])
                self.assertEqual(panel['meals']*20, panel['healed']+panel['overheal'])
                self.assertEqual(panel['bindCommands'], panel['bindRolls']+panel['bindNoRoll'])
                self.assertEqual(panel['bindRolls'], panel['impacts']+panel['splashes']+panel['accurateNoImpact'])
                self.assertEqual(panel['out_bind_rolls'], panel['bindRolls'])
                self.assertEqual(panel['castDuringCooldown'],
                                 sum(v for k, v in panel.items() if k.startswith('queued')))
                self.assertLessEqual(panel['quick'], panel['converted'])
                self.assertLessEqual(panel['converted'], panel['impacts'])
            for metric in ('wins', 'survived', 'impacts', 'converted', 'hits', 'received'):
                if arm in (*PROBES, 'latest'):
                    self.assertEqual(c[metric]-e[metric],
                                     data['allStarts']['base'][metric]-data['matched']['base'][metric])
                for prefix in ('choice/', 'timing/', 'opponent/', 'cooldown/'):
                    self.assertEqual(e[metric], sum(v[arm][metric] for k, v in data['strata'].items()
                                                    if k.startswith(prefix)))
        for arm in ('wait1', 'wait2'):
            path = data['execution'][arm]
            self.assertEqual(path['reconsidered']+path['expired'], n)
            self.assertLessEqual(path['changes'], path['reconsidered'])
        self.assertEqual(data['execution']['base']['changes'], 0)
        self.assertEqual(data['execution']['pure']['autoBind'], 0)
