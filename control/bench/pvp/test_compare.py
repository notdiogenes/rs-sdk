from copy import deepcopy
import unittest

from compare import checked, lite


class FrameTest(unittest.TestCase):
    def setUp(self):
        self.result = dict(seed=7, ticks=1, hp=[0, 90])
        self.frames = [dict(seed=7, tick=0, hp=[99, 99], actions=[2, 1]),
                       dict(seed=7, tick=1, hp=[0, 90], actions=[None, None])]

    def test_empty_duplicate_or_missing_ko(self):
        for bad in ([], self.frames[:1], self.frames + self.frames[-1:]):
            with self.assertRaises(ValueError):
                checked(bad, self.result)

    def test_reject_wrong_target_order_or_result(self):
        for field, value in (('tick', 3), ('actions', [1, 2]), ('hp', [99, 78])):
            bad = deepcopy(self.frames)
            bad[0][field] = value
            with self.assertRaises(ValueError):
                checked(bad, self.result)

    def test_lite_projection(self):
        rows = [dict(tick=f['tick'], obs=[dict(player=dict(name='a', hp=n), foe=dict(name='b'))
                                        for n in f['hp']],
                     actions=[dict(target=k, option=2, result=dict(success=True)) if k else None
                              for k in f['actions']]) for f in self.frames]
        self.assertEqual(lite(rows, self.result), self.frames)
        rows[0]['actions'][0]['result']['success'] = False
        with self.assertRaises(ValueError):
            lite(rows, self.result)
