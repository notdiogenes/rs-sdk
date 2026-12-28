"""Blue response integrity checks without engine replays."""
import unittest

import blue
import blue_response as br


class BlueResponseTest(unittest.TestCase):
    def test_screen_pairs(self):
        games, nets = br.schedule('screen')
        self.assertEqual(len(games), 1560)
        seen = {}
        for g in games:
            side = g['side']
            kit = g['gear'][side]
            self.assertEqual(g['safety'], 50)
            self.assertFalse(kit['deathmatch'] and g['rival'] == br.RED)
            own = g['mobile'][side]
            self.assertIn(g['agents'][side], nets)
            name, action = g['candidate'].split('/')
            self.assertEqual(own['freeze']['withhold'], action == 'hold')
            key = g['seed'], name, g['rival']
            decisions = dict(own, freeze=dict(own['freeze'], withhold=False))
            self.assertEqual(decisions, seen.setdefault(key, decisions))
        self.assertEqual(len(seen), 390)

    def test_read_only_release_and_learned_features(self):
        fit = {'regression': {k: {'weights': [0.1]*25} for k in ('escape', 'deathmatch')}}
        for deep, dm in br.CELLS:
            kit, original = blue.release('frontier', deep, dm)
            self.assertEqual(br.actor(deep, dm, 'frontier'), (kit, original))
            self.assertEqual(br.actor(deep, dm, 'blue2'), blue.policy(deep, dm))
            for route in br.ROUTES:
                _, learned = br.actor(deep, dm, route+'/learned', fit)
                _, inherited = br.actor(deep, dm, route+'/inherited', fit)
                self.assertEqual(dict(learned, freeze=inherited['freeze']), inherited)
                self.assertEqual(set(learned['freeze']), {'queue', 'deathmatch', 'weights', 'ceiling', 'margin'})
                self.assertEqual(learned['freeze']['weights'], [0.1]*25)
                self.assertEqual(learned['network'], original['network'])
            self.assertEqual((kit, original), blue.release('frontier', deep, dm))

    def test_matched_feature_fit(self):
        X = [[1, k]+[0]*23 for k in (-1, 1)]
        weights = br.fit([(X[0], -1, 1), (X[1], 1, 1)])['weights']
        self.assertEqual(weights[0], 0.)
        self.assertGreater(weights[1], 0.)
        with self.assertRaises(ValueError):
            br.fit([([1], 1, 1)])

    def test_fallback_and_challenger(self):
        def score(h, red, extra=0):
            return dict(weightedFifths=5*(h+3*red)+4*extra, wins=h+red,
                        red=dict(wins=red, survived=8), history=dict(wins=h, survived=48+extra))
        table = {'frontier': score(6, 2), 'blue2': score(6, 2),
                 'rush/learned': score(5, 3), 'rush/inherited': score(5, 3)}
        self.assertEqual(br.select(table), ('frontier', 'rush/learned'))
        table['rush/learned'] = score(10, 1)
        self.assertEqual(br.select(table)[0], 'frontier')
        table['rush/learned'] = score(5, 2, 2)
        self.assertEqual(br.select(table)[0], 'frontier')
        table['rush/learned'] = score(7, 2)
        self.assertEqual(br.select(table)[0], 'rush/learned')
