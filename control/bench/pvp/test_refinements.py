"""Paired fights, resource ledgers and withheld-seed scoring."""
import unittest

import numpy as np
import refinements as study
from arena import fleet_match, round_policy


class RefinementTest(unittest.TestCase):
    def test_rebuild(self):
        study.report()

    def test_fixture_and_reference_in_both_seats(self):
        for panel,cell,block,seed,_ in study.cases():
            if block:
                continue
            games, networks = study.schedule(panel,cell,seed,1)
            dm = cell.startswith('deathmatch')
            _, released = fleet_match('interceptor',50,True,dm,cell.endswith('22'))
            self.assertEqual({g['side'] for g in games},{0,1})
            for g in games:
                self.assertEqual(g['safety'],50)
                spec = g['encounter']
                self.assertEqual(spec['successor'],study.MODELS[g['candidate']])
                self.assertEqual('turnAt' in spec,panel=='turn')
                self.assertTrue(spec['recordResources'])
                if panel=='turn':
                    self.assertIn(spec['turnAt'],study.TURNS)
                    self.assertNotIn('breakaway',g)
                for i, gear in enumerate(g['gear']):
                    self.assertEqual(gear,dict(study.ix.GOONDELF, deep=True, deathmatch=dm,
                                               studyLevel=int(cell[-2:])))
                    if panel=='direct' and (i!=g['side'] or g['candidate']=='interceptor'):
                        key = 'successor' if i==g['side'] else 'rivalPolicy'
                        plan = dict(g['mobile'][i],network=networks[g['agents'][i]],adaptive=spec[key])
                        self.assertEqual(plan,round_policy(released['policy'],dm))

    def test_meal_transfer(self):
        self.assertEqual(study.reserve([0]*16+[40,2,61,1]),study.reserve([0]*16+[60,1,61,1]))

    def test_prediction_excludes_test_labels(self):
        train = np.array([True,True,False,False])
        x = np.array([[-1],[1],[0],[2]])
        p = study.estimate(x,np.array([0,1,0,1]),train)
        np.testing.assert_allclose(p,study.estimate(x,np.array([0,1,1,0]),train))
        self.assertGreater(p[1],p[0])
        self.assertEqual(study.evaluate(np.array([0,1]),np.array([.5,.5]))['auc'],.5)

    def test_unanswered_only_counts_followups_delivered_during_hold(self):
        frames = [[0]*16+[80,2,60,2,70,70] for _ in range(30)]
        for t in range(3,26):
            frames[t][4] = 26-t
        frames[23][18:20] = [56,1]
        rolls = [dict(side=0,tick=t,style=style,damage=d)
                 for t,style,d in [(2,'bind',3),(7,'melee',12),(12,'melee',9),(21,'strike',18)]]
        out = [[6,3],[9,12],[14,9],[25,18]]
        data = study.opening(dict(ticks=29,rolls=rolls),frames,0,out,[[24,5]])
        self.assertEqual([data[k] for k in ('firstStuck','follow','outgoing','incoming','ate','swing','complete')],
                         [1,2,21,0,1,24,1])
        self.assertEqual(study.opening(dict(ticks=23,rolls=rolls),frames,0,out,[])['complete'],0)
