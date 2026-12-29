"""Safety, isolation and reproducibility of Blue's hold adjustment."""
from copy import deepcopy
import json
import unittest

import freeze_referee as fr
from freeze_referee import BASE,br,bt,common,study


class FreezeTest(unittest.TestCase):
    def test_choice(self):
        models = deepcopy(study.fit())
        for mode,values in models.items():
            self.assertEqual(values['prior'],study.PREVIOUS[mode]['blue'])
            for k,v in bt.FIXED.items():
                self.assertEqual(values[k],v)
        self.assertEqual(models['deathmatch']['blue'],models['deathmatch']['prior'])
        rule = models['escape']['blue']['pressure']['intercept'].pop('freeze')
        self.assertEqual(rule,dict(guard=3,range=10,goal=20,tail=4))
        self.assertEqual(models['escape']['blue'],models['escape']['prior'])

    def test_gate(self):
        base = dict(swing=2,points=100,runnerWins=4,exits=1,deaths=3,timeouts=0)
        better = dict(base,swing=3)
        self.assertTrue(study.qualifies(better,base))
        for key,change in dict(swing=-1,points=-1,runnerWins=-1,exits=1,deaths=1,timeouts=1).items():
            self.assertFalse(study.qualifies({**better,key:better[key]+change},base))

    def test_receipts(self):
        fr.report()

    def test_settings(self):
        models = json.loads((BASE/'policies.json').read_text())
        for p,c,b,s,n in fr.cases():
            games,_ = br.schedule(p,c,s,1,models)
            self.assertEqual({g['side'] for g in games},{0,1})
            self.assertEqual({g['candidate'] for g in games},set(br.ARMS))
            for g in games:
                self.assertEqual(g['safety'],50)
                self.assertEqual(g['gear'],[dict(fr.ix.GOONDELF,deep=True,studyLevel=int(c[-2:]),
                                                  deathmatch=c.startswith('deathmatch'))]*2)
                self.assertTrue(g['encounter']['recordResources'])
                self.assertEqual(g['encounter']['successor'],models[c[:-2]][g['candidate']])
                if p=='againstCombined':
                    self.assertEqual(g['encounter']['rivalPolicy'],bt.COMBINED)

    def test_fresh(self):
        seen = {s+i for _,_,_,s,n in br.cases() for i in range(n)}
        for name,size in [('fit',1568),('validate',2016),('starts',17024)]:
            rows = common.read(BASE,name+'.csv.gz')
            used = {r['seed'] for r in rows}
            self.assertEqual(len(rows),size)
            self.assertTrue(used.isdisjoint(seen))
            seen.update(used)
        self.assertEqual(len(used),896)
        self.assertEqual(used,{s+i for _,_,_,s,n in fr.cases() for i in range(n)})
