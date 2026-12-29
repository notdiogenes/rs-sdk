"""Check paired Ancient self-play, frozen choices and every score."""
import json
import unittest

import ice_duel_referee as ref
from ice_duel_referee import duel, common, BASE, MODES


class IceDuelTest(unittest.TestCase):
    def test_rebuild(self):
        ref.report()

    def test_split(self):
        seen=set()
        count=0
        for stage in (*duel.STAGES,'duel','combined','south'):
            rows=common.read(BASE,stage+'.csv.gz')
            seeds={r['seed'] for r in rows}
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            if stage in duel.STAGES:
                count+=len(rows)
            for r in rows:
                self.assertIn(r['cell'],duel.bt.CELLS)
                self.assertEqual(r['win']+r['dead'],int(r['result']=='ko'))
                self.assertIn(r['side'],(0,1))
        self.assertEqual(count,10944)

    def test_mirrors(self):
        rows=common.read(BASE,'duel.csv.gz')
        mirror={(r['seed'],r['side']):r for r in rows if r['arm']==r['rival']=='original'}
        self.assertEqual(len(mirror),384)
        for (seed,i),r in mirror.items():
            other=mirror[seed,1-i]
            self.assertEqual(r['damage'],other['taken'])
            self.assertEqual(r['win'], int(other['dead'] and not r['dead']))
            self.assertEqual(r['stock'],-other['stock'])
            self.assertEqual(r['holds'],other['oppHolds'])

    def test_equal_kits_and_reused_pairs(self):
        history=json.loads((BASE/'policies.json').read_text())
        for m in MODES:
            pool=ref.lineup(m,history)
            for panel,spec in ref.fixture_groups():
                if panel=='south' and m=='deathmatch':
                    continue
                for (a,b),(x,y) in ref.canonical(panel,m,history):
                    self.assertEqual(pool[a],pool[x])
                    if panel=='south':
                        self.assertEqual(b,y)
                    else:
                        self.assertEqual(pool[b],pool[y])
                for c,s,n in spec:
                    if not c.startswith(m):
                        continue
                    games,_=ref.schedule(panel,c,s,1,history)
                    for g in games:
                        self.assertEqual(g['gear'],[dict(duel.ix.GOONDELF,deep=True,
                                         deathmatch=m=='deathmatch',studyLevel=int(c[-2:]))]*2)
                        self.assertEqual(g['safety'],50)
                        self.assertEqual(g['encounter']['successor'],pool[g['candidate']])
                        if panel!='south':
                            self.assertEqual(g['encounter']['rivalPolicy'],pool[g['rival']])
