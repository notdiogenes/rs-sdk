import unittest
from collections import Counter

from intercept import HERE, load
from matched import FIRST as PRIOR, trial
from queue_report import check_execution, reference_group
from queue_study import COUNT, FIRST, MODELS, PANEL, STRATEGIES, schedule, starts


def example():
    cast = {'cast': 2, 'component': 1592}
    frames = [[1, 1, 2, 50, 1, 32, 3753, 3753, 0, 0, 50, 0, 0, 0, 0] for _ in range(4)]
    frames[0][-1] = 2
    frames[0][0] = 0
    return dict(freezeLog=dict(tick=0, queue=dict(first=0, prayer=1, retry=2, estimate=2)),
                stats=[dict(casts=1, impacts=0), {}],
                audit=dict(commands=[[cast, None], [{'pray': 12}, None], [cast, None], [None, None]],
                           frames=frames, rolls=[dict(side=0, style='bind', tick=2, accurate=False)]))


class QueueStudyTest(unittest.TestCase):
    def test_pairing(self):
        self.assertGreaterEqual(FIRST, PRIOR+COUNT)
        for m in list(starts(FIRST, 384))[:16]:
            for forced in (True, False):
                for arm in STRATEGIES:
                    match = schedule(m, arm, forced)
                    mode = match['mobile'][m['side']]['freeze'].pop('queue')
                    self.assertEqual(mode, 'current' if arm == 'latest' else arm)
                    self.assertEqual(match, trial(m, 'bind' if forced else 'latest'))
            for arm in MODELS[:-1]:
                self.assertEqual(schedule(m, arm), trial(m, arm))

    def test_group_is_first_input_through_deadline(self):
        row = example()
        self.assertEqual(reference_group(row, 0), 'prayer')
        row['audit']['commands'][1][0] = {'eat': 0}
        self.assertEqual(reference_group(row, 0), 'otherInput')
        row['audit']['commands'][1][0] = None
        row['audit']['commands'][2][0] = {'pray': 13}
        self.assertEqual(reference_group(row, 0), 'prayer')
        row['audit']['frames'][0][-1] = 1
        self.assertEqual(reference_group(row, 0), 'quiet')

    def test_no_double_spend_and_no_retry_after_roll(self):
        row = example()
        self.assertEqual(check_execution(row, 0, 'retry')[0], [0, 2])
        row['audit']['rolls'][0]['tick'] = 1
        with self.assertRaisesRegex(ValueError, 'after rune'):
            check_execution(row, 0, 'retry')
        row = example()
        row['audit']['rolls'] *= 2
        row['stats'][0]['casts'] = 2
        with self.assertRaisesRegex(ValueError, 'Inconsistent'):
            check_execution(row, 0, 'retry')

    def test_no_retry_without_protection(self):
        row = example()
        row['audit']['commands'][1][0] = {'pray': 10}
        with self.assertRaisesRegex(ValueError, 'protection switch'):
            check_execution(row, 0, 'retry')

    def test_published_panel(self):
        r = load(HERE/'queue-results.json')
        self.assertEqual((r['firstSeed'], r['seeds'], r['context']), (FIRST, COUNT, '50/1/0'))
        self.assertEqual(sum(r['choices'].values()), COUNT*2)
        self.assertEqual(set(r['scores']), set(MODELS))
        self.assertEqual(r['previous'], 'early')
        self.assertEqual(r['best'], max(r['utility'], key=r['utility'].get))
        natural = r['unforcedAtSignal']
        c = natural['counts']
        self.assertEqual(c['fights'], r['forced']['counts']['latest']['fights'])
        self.assertAlmostEqual(natural['utility'], (c['wins']+.8*c['survived'])/c['fights'])
        for arm in STRATEGIES:
            for key in ('wins', 'survived', 'converted', 'quick'):
                delta = natural['paired'][arm+'-natural'][key]
                self.assertEqual(delta['gained']-delta['lost'], r['forced']['counts'][arm][key]-c[key])
        for name, x in r['scores'].items():
            self.assertEqual(x, r['panel']['counts'][name])
            self.assertAlmostEqual(r['utility'][name], (x['wins']+.8*x['survived'])/(2*COUNT))
        for stage, arms, n in [('panel', PANEL, COUNT*2), ('forced', STRATEGIES, COUNT*2-r['choices']['none'])]:
            study = r[stage]
            self.assertEqual(study['rounds'], n*len(arms))
            self.assertEqual(study['bestStrategy'], max(STRATEGIES, key=study['strategyUtility'].get))
            ref = study['counts']['latest']
            joint = Counter(study['overlap'])
            self.assertEqual(sum(v for k, v in joint.items() if k.startswith('rolls_')), ref['intents'])
            for arm in arms:
                x = study['counts'][arm]
                self.assertEqual(x['fights'], n)
                self.assertEqual(x['sent']+x['expired'], x['intents'])
                self.assertEqual(x['commands'], x['sent']+x['retry'])
                self.assertEqual(x['bindRolls']+x['noRoll'], x['intents'])
                self.assertEqual(x['natureRunes'], 4*x['bindRolls'])
                self.assertEqual(x['splash']+x['accurateNoImpact']+x['impacts'], x['bindRolls'])
                self.assertLessEqual(x['quick'], x['converted'])
                self.assertLessEqual(x['converted'], x['wins'])
                self.assertEqual(x['survived']+x['deaths'], n)
                if arm in STRATEGIES:
                    self.assertEqual(x['intents'], ref['intents'])
                    self.assertEqual(x['exact']+x['earlyEstimate']+x['lateEstimate'], ref['intents'])
                    self.assertEqual(x['bindRolls']-ref['bindRolls'], joint[arm+'Recovered']-joint[arm+'Lost'])
                    for metric in ('fights', 'wins', 'survived', 'impacts', 'converted', 'bindRolls'):
                        for by_opponent in [True, False]:
                            self.assertEqual(x[metric], sum(g[arm][metric] for name, g in study['groups'].items()
                                                            if name.startswith('opponent/') == by_opponent))
            self.assertEqual(study['counts']['retry']['changed'], study['counts']['retry']['retry'])
            self.assertEqual(study['counts']['delay']['changed'], study['counts']['delay']['deferred'])
