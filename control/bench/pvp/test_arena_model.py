import json
import unittest

from arena_league import panel
from arena_model import HERE, probes, selections
from guard import incumbent
from mobile import baseline


class ArenaReleaseTest(unittest.TestCase):
    def test_approved_sources_and_no_script_fallback(self):
        model = selections()
        self.assertEqual(set(model), {'low', 'bis', 'random'})
        for group, entries in model.items():
            self.assertEqual(set(entries), {0, 50, 100})
            for safety, actual in entries.items():
                source = 'tempo'
                if safety == 100:
                    source = 'cover'
                elif (group, safety) == ('random', 50):
                    source = 'balance'
                expected = json.loads((HERE/f'{source}-model.json').read_text())[group][str(safety)]
                self.assertEqual(actual['selection'], source)
                self.assertEqual(actual['generation'], expected['generation'])
                self.assertEqual(actual['policy'], expected['policy'])
                self.assertNotEqual(actual['generation'], 'guard')
                self.assertNotEqual(actual['policy'], baseline(safety))
        self.assertEqual(model['bis'][100]['policy'], incumbent()['bis']['100']['policy'])
        self.assertNotEqual(model['random'][100]['policy'], incumbent()['random']['100']['policy'])

    def test_probe_coverage_and_visible_whip(self):
        model = selections()
        cases = {name: (gear, plan) for name, _, _, gear, _, plan in probes()}
        for g, entries in model.items():
            for s, entry in entries.items():
                self.assertEqual(cases[f'{g}-{s}'][1], entry)
        gear, entry = cases['steel-vs-whip']
        self.assertEqual(entry, model['low'][100])
        self.assertEqual(gear[0]['worn']['3'], entry['policy']['openingAgainst']['weapon'])

    def test_league_does_not_double_weight_unchanged_policy(self):
        plans, rivals = panel()
        self.assertEqual(plans['script'], baseline(50))
        self.assertEqual(plans['challenger'], selections()['bis'][50]['policy'])
        self.assertEqual(len(rivals), 5)
        self.assertEqual(len({json.dumps(p, sort_keys=True) for p in rivals.values()}), 5)
