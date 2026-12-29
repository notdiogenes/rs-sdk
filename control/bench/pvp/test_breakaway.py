import unittest

from breakaway import ARMS, BASE, BLOCKS, schedule
from breakaway_report import check, load, measure, report


class BreakawayTests(unittest.TestCase):
    def test_identical_opening_and_swapped_seats(self):
        for level in BLOCKS:
            games, nets = schedule(level, 1580000000, 1)
            self.assertEqual(len(games), 30)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                self.assertEqual(a['gear'], b['gear'][::-1])
                self.assertEqual(a['mobile'], b['mobile'][::-1])
                self.assertEqual(a['mobile'][0], games[0]['mobile'][0])
                self.assertEqual(nets[a['candidate']], nets['frontier'])

    def test_schedule_and_active_retreat(self):
        rows = load(BASE/'level30-1.csv.gz')
        start, n = BLOCKS[30][0]
        check(rows, start, n)
        with self.assertRaises(ValueError):
            check(rows[:-1], start, n)
        with self.assertRaises(ValueError):
            check([dict(rows[0], south=-1), *rows[1:]], start, n)

    def test_streak_resets_on_miss_and_excludes_terminal_gaps(self):
        frames = []
        for t in range(53):
            elapsed = t % 17
            left = 12-elapsed if t < 34 or t >= 51 else -5-elapsed
            frames.append([3108, 3753, 3108, 3753 if t < 2 else 3751,
                           left if elapsed or t else -20, 0, int(t >= 1), 0, int(elapsed == 1 and t != 35),
                           (t+16)//17])
        # At the next cast input the previous opponent immunity has just ended.
        for t in (17, 34):
            frames[t][4] = -5
        frames[51][4] = -22
        row = measure([ARMS[-1], 'immediate', 0, 100, 'ko', [False, True], [[], []], frames])
        self.assertEqual((row['holds'], row['best'], row['pairs']), (3, 2, 1))
        self.assertEqual((row['thaws'], row['open'], row['timely'], row['rebound']), (2, 2, 2, 1))

    def test_archives(self):
        report(BASE, True)
