"""The rapid rule has independent seeds. Only real stair resets truncate immunity."""
import unittest

import rapid_stairs as rapid
from encounter_report import interrupted_holds


class StairTest(unittest.TestCase):
    def test_timer_reset(self):
        f=[[3100,3753,3100,10151,10],[3100,3753,3101,3753,-100]]
        self.assertEqual(interrupted_holds(f,[1]),{10})
        with self.assertRaises(ValueError):
            interrupted_holds(f,[])
        f[0][3]=3753
        with self.assertRaises(ValueError):
            interrupted_holds(f,[1])
        self.assertEqual(interrupted_holds([[0]*4+[1],[0]*5],[]),set())

    def test_rebuild(self):
        rapid.report()
        rows=rapid.common.read(rapid.BASE)
        self.assertEqual(len(rows),3072)
        self.assertEqual(len({r['seed'] for r in rows}),64)
        self.assertFalse({r['seed'] for r in rows}.intersection(
            r['seed'] for r in rapid.common.read(rapid.main.BASE)))
