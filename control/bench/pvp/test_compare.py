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

class EatingTest(unittest.TestCase):
    def setUp(self):
        self.result = dict(seed=251, ticks=3, food=1, hp=[35,1], dead=[False,True])
        self.rows = []
        for t in range(4):
            hp = [[99,99],[35,40],[35,60],[35,1]][t]
            decisions = [[{'attack':2},{'attack':1}], [None,{'eat':0}],
                         [None,{'attack':1}], [None,None]][t]
            views = [dict(hp=hp[i], dead=(i==1 and t==3), food=[] if i==1 and t>=2 else [0],
                          foe=dict(index=2-i,hp=None)) for i in (0,1)]
            self.rows.append(dict(tick=t, seed=251, hp=hp, views=views, decisions=decisions,
                                  actions=[(a or {}).get('attack') for a in decisions]))

    def test_death_during_regeneration(self):
        self.assertEqual(checked(self.rows,self.result),self.rows)
        self.rows[-1]['views'][1]['dead'] = False
        with self.assertRaises(ValueError):
            checked(self.rows,self.result)

    def test_eat_requires_consumption_and_reattack(self):
        for key,value in [('food',[0]), ('attack',None)]:
            bad = deepcopy(self.rows)
            if key == 'food':
                bad[2]['views'][1]['food'] = value
            else:
                bad[2]['actions'][1] = bad[2]['decisions'][1] = value
            with self.assertRaises(ValueError):
                checked(bad,self.result)

    def test_cannot_see_initial_opponent_hp(self):
        self.rows[0]['views'][0]['foe']['hp'] = 99
        with self.assertRaises(ValueError):
            checked(self.rows,self.result)

    def test_missing_policy_inputs(self):
        del self.rows[0]['views']
        with self.assertRaisesRegex(ValueError, 'Missing decision'):
            checked(self.rows, self.result)

    def test_safety_controls_timing(self):
        checked(self.rows, dict(self.result, safety=[0, 75]))
        with self.assertRaisesRegex(ValueError, 'Unexpected meal'):
            checked(self.rows, dict(self.result, safety=[0, 0]))
        with self.assertRaisesRegex(ValueError, 'Missed meal'):
            checked(self.rows, dict(self.result, safety=[75, 75]))
