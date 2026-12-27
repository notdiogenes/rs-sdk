import unittest
from collections import Counter

from freeze_rl import FINAL
from safety50 import ACTORS, COUNT, START, games


class ReplicationTests(unittest.TestCase):
    def test_panel_is_frozen_paired_and_balanced(self):
        self.assertGreater(START, FINAL + 23)
        matches = list(games())
        self.assertEqual(len(matches), COUNT * 4 * 2 * len(ACTORS))
        self.assertEqual(Counter(m['context'] for m in matches),
                         Counter({f'50/{d}/{k}': COUNT*6 for d in (0, 1) for k in (0, 1)}))
        for i in range(0, len(matches), 6):
            block = matches[i:i+6]
            self.assertEqual([m['candidate'] for m in block], list(ACTORS)*2)
            self.assertEqual(len({(m['seed'], m['context'], m['rival']) for m in block}), 1)
            for m in block:
                side = m['side']
                self.assertEqual(m['mobile'][1-side], block[0]['mobile'][1])
                self.assertEqual(m['agents'][1-side], block[0]['agents'][1])
                self.assertEqual(m['gear'], block[0]['gear'])
                if m['gear'][0]['deathmatch']:
                    self.assertTrue(all(r[2] == 0 for p in m['mobile'] for r in p['tickRows']))
                if m['candidate'] == 'adaptive':
                    self.assertEqual(m['mobile'][side]['freeze']['ceiling'], 45)
                    self.assertEqual(m['agents'][side], '50')
            for a, b in zip(block[:3], block[3:], strict=True):
                self.assertEqual(a['mobile'], b['mobile'][::-1])
                self.assertEqual(a['agents'], b['agents'][::-1])
