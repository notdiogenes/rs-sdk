from copy import deepcopy
import unittest
import numpy as np

from human_fights import examples


def capture():
    human = dict(food=[0,1], hp=99)
    bot = dict(foe=dict(hp=None, distance=1, weapon=2415), hp=98, hits=[], overhead=8, weapon=4151,
               foeZ=3753, spare=2415, worn=[], pack=[])
    return dict(summary=dict(source='fleet-human',schema=1,id='test',ticks=7,tickMs=400,valid=True,
                             human=dict(inputs=1),kit='goondelf',outcome='Bot wins by KO'),
                rolls=[dict(side=0)],frames=[dict(tick=t,views=deepcopy([human,bot]),hits=[[],[]]) for t in range(8)])


class HumanFightTest(unittest.TestCase):
    def test_labels_and_privacy(self):
        a = capture()
        b = deepcopy(a)
        b['summary']['id'] = 'meal'
        for f in b['frames'][4:]:
            f['views'][0].update(food=[1],hp=75)
        b['frames'][3]['hits'][1]=[[1,12]]
        (_,x,y),(_,x2,y2)=examples([a,b])
        np.testing.assert_array_equal(x,x2)
        self.assertEqual(x[0,3],2)
        self.assertEqual(y[0,1],0)
        self.assertEqual(y2[0,1],1)
        self.assertEqual(y2[2,3],1)
        self.assertTrue(np.all(y2[:,[0,4]]==-1))
        self.assertTrue(np.all(y[-1]==-1))

    def test_incomplete_invalid_and_idle(self):
        r=capture()
        for change in [dict(valid=False),dict(outcome='Round reset'),dict(human=dict(inputs=0)),dict(kit='tri')]:
            self.assertFalse(list(examples([dict(r,summary={**r['summary'],**change})])))
        r['frames'].pop()
        with self.assertRaises(ValueError):
            list(examples([r]))
