"""Verify the fixtures, controls and frozen Reserve + Split experiment."""
from copy import deepcopy
from itertools import product
import unittest

import reserve_split_referee as rs
from reserve_split import ARMS, BASE, MODES, OLD, TEST, models


class ReserveSplitTest(unittest.TestCase):
    def test_isolation(self):
        for mode in MODES:
            frozen=models(mode)
            for key in ARMS[:-1]:
                self.assertEqual(frozen[key],OLD[mode][key])
            combined=deepcopy(frozen['reserveSplit'])
            rule=combined['pressure']['ice']['counter']
            self.assertEqual((rule['guard'],rule['bait'],rule['variant']),(7,8,'reserveSplit'))
            rule['variant']='split'
            self.assertEqual(combined,frozen['split'])

    def test_full_matrix(self):
        rows=rs.common.read(BASE)
        keys={(r['cell'],r['seed'],r['rival'],r['arm'],r['side']) for r in rows}
        self.assertEqual(len(keys),len(rows))
        self.assertEqual(keys,{(c,s,r,a,i) for c,start,n in TEST for s,r,a,i in
                               product(range(start,start+n),('adaptive',*rs.RUNNERS),ARMS,(0,1))})
        self.assertEqual(len({r['seed'] for r in rows}),192)
        for r in rows:
            if r['rival'] in ('stairs','stairsLate'):
                self.assertEqual(r['moved'],int(bool(r['stairs'])))
            self.assertLessEqual(r['attackedAfter'],r['moved'])
            if r['arm'] in ('split','adaptive'):
                self.assertFalse(r['pauses'])

    def test_rebuild(self):
        rs.report()

    def test_no_visibility_is_not_a_decision(self):
        raw=dict(ticks=8,arm='reserveSplit',stairs=dict(lost=[2],regained=[5]),
                 sample=dict(estimates=[-15]*5,counters=[
                     [t,1,0,0,int(t==7),0,-15] for t in (0,1,5,6,7)],
                     frames=[[0]*16+[70,2,85,2] for _ in range(9)]))
        self.assertEqual(rs.trials.annotate(raw)['firstPause'],7)
        raw['sample']['counters'][2][0]=4
        with self.assertRaises(ValueError):
            rs.trials.annotate(raw)
