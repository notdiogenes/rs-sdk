"""Rebuild the selection and confirm controlled, mirrored matches."""
import json
import unittest
from copy import deepcopy

import counter_trials_referee as ar
from counter_trials import BASE, RIVALS, ARMS, MODES, common


class TrialsTest(unittest.TestCase):
    def test_rebuild(self):
        ar.report()

    def test_isolation(self):
        models=json.loads((BASE/'policies.json').read_text())
        for m in MODES:
            original=RIVALS[m]['adaptive']
            self.assertEqual(models[m]['adaptive'],original)
            for name in ARMS[1:]:
                variant=deepcopy(models[m][name])
                rule=variant['pressure']['ice']['counter']
                self.assertEqual(rule.pop('variant'),name)
                if name=='split':
                    self.assertIn(rule['guard'],ar.study.OFFENSE)
                    self.assertIn(rule['bait'],ar.study.DEFENSE)
                    for k in ('guard','bait'):
                        rule[k]=original['pressure']['ice']['counter'][k]
                self.assertEqual(variant,original)

    def test_seeds(self):
        seen=set()
        for name,n,seeds in [('train',1800,20),('validation',1600,40),('starts',7680,192)]:
            rows=common.read(BASE,name+'.csv.gz')
            active={r['seed'] for r in rows}
            self.assertEqual((len(rows),len(active)),(n,seeds))
            self.assertTrue(active.isdisjoint(seen))
            seen.update(active)

    def test_mirrors_and_inactive(self):
        rows=common.read(BASE)
        idx={(r['seed'],r['rival'],r['side'],r['arm']):r for r in rows}
        self.assertEqual(len(idx),len(rows))
        for (seed,rival,side,arm),r in idx.items():
            if arm=='adaptive' and rival=='adaptive':
                other=idx[seed,rival,1-side,arm]
                self.assertEqual(r['stock'],other['rivalStock'])
                self.assertEqual(r['dealt'],other['taken'])
                self.assertEqual(r['win'],int(other['dead'] and not r['dead']))
            if r['first']==-1 or (arm=='reserve' and not r['pauses']):
                self.assertEqual(dict(r,arm='adaptive'),idx[seed,rival,side,'adaptive'])
            if arm!='reserve':
                self.assertEqual(r['pauses'],0)
            if arm=='confirm':
                self.assertEqual(r['switches'],r['both'])
