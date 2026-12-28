"""Check the Blue training fixture and reward without running the engine."""
import unittest
from unittest.mock import patch

import blue


class BlueTest(unittest.TestCase):
    def test_paired_releases(self):
        games, nets = blue.schedule(1)
        self.assertEqual(len(games), 1536)
        self.assertEqual({g['rival'] for g in games}, set(blue.HISTORY))
        for a, b in zip(games[::2], games[1::2], strict=True):
            self.assertEqual((a['side'], b['side']), (0, 1))
            for field in ('seed', 'candidate', 'rival', 'safety'):
                self.assertEqual(a[field], b[field])
            for field in ('gear', 'mobile', 'agents'):
                self.assertEqual(a[field], b[field][::-1])
            self.assertEqual(a['safety'], 50)
            self.assertIn(a['agents'][0], nets)
            self.assertNotIn('network', a['mobile'][0])

    def test_options_preserve_frontier_except_food_and_retreat(self):
        for dm in (False, True):
            for deep in (False, True):
                kit, base = blue.release('frontier', deep, dm)
                self.assertEqual(blue.option('frontier', deep, dm), (kit, base))
                for name in blue.OPTIONS:
                    gear, plan = blue.option(name, deep, dm)
                    self.assertEqual(gear, kit)
                    self.assertEqual(dict(plan, tickRows=base['tickRows']), base)
                    for a, b in zip(plan['tickRows'], base['tickRows'], strict=True):
                        self.assertEqual((a[0], a[3]), (b[0], b[3]))
                        if dm:
                            self.assertEqual(a[2], 0)

    def test_first_generation_and_missing_or_duplicate_starts(self):
        games, _ = blue.schedule(1)
        rows = [dict(g, dead=[False, False]) for g in games]
        self.assertEqual(set(blue.fit(1, rows)['choices'].values()), {'frontier'})
        with self.assertRaises(ValueError):
            blue.fit(1, rows[1:])
        with self.assertRaises(ValueError):
            blue.fit(1, rows + rows[:1])

    @patch('blue.selection', return_value='sustain')
    @patch('red.initial', side_effect=lambda deep, dm: blue.release('feint', deep, dm))
    def test_response_weights_and_ties(self, red_actor, selection):
        games, _ = blue.schedule(2)
        self.assertEqual(len(games), 1792)
        self.assertEqual(red_actor.call_count, 4)
        self.assertGreater(min(g['seed'] for g in games), blue.START[1] + 4*blue.COUNT - 1)
        # Press beats only Red. Sustain beats all six historical policies.
        # Their scores must tie, so the incumbent Sustain stays.
        rows = [dict(g, dead=[False, g['candidate'] == ('press' if g['rival'] == 'red' else 'sustain')])
                for g in games]
        model = blue.fit(2, rows)
        self.assertEqual(set(model['choices'].values()), {'sustain'})
        for scores in model['scoreFifths'].values():
            self.assertEqual(scores['press'], scores['sustain'])
            self.assertGreater(scores['press'], scores['frontier'])
        for row in rows:
            if row['candidate'] == 'sustain':
                row['dead'] = [True, True]
                break
        self.assertEqual(blue.fit(2, rows)['choices']['escape/1'], 'press')

    @patch('blue.selection', return_value='press')
    @patch('blue.load')
    def test_ablation_excludes_red_and_retains_incumbent_on_tie(self, load, selection):
        # Red makes Sustain win the full objective. With its reward omitted
        # all arms tie and the first-generation Press policy is retained.
        table = {name: {r: dict(wins=int(name == 'sustain' and r == 'red'), survived=1)
                        for r in (*blue.HISTORY, 'red')} for name in blue.OPTIONS}
        load.return_value = {'details': {'deathmatch/30': table}}
        self.assertEqual(blue.rank(table, 'press', len(blue.HISTORY))[0], 'sustain')
        self.assertEqual(blue.ablation(True, True), blue.option('press', True, True))
        load.assert_called_once_with(2)
        selection.assert_called_once_with(1, True, True)
