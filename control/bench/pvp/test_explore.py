import copy
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import numpy as np
import elastic as e
import explore as x

q = e.queue


class Exploration(TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(TemporaryDirectory()))
        self.parent = dict(arch=dict(name="mono", weights=[.1]*472, leave=[0.]*24, aware=True, opening="learned"))

    def test_mutation_controls(self):
        p = copy.deepcopy(self.parent)
        control = x.m.proposals(p, 28)
        self.assertEqual(x.proposals(p,28,"current",0),control)
        for arm, misses, ratio in [("small-fast",0,.5), ("large",0,4),
                                   ("adaptive",1,1), ("adaptive",2,2), ("adaptive",9,8)]:
            family = x.proposals(p,28,arm,misses)
            for i in range(5):
                for key in ("weights","leave"):
                    old = np.array(p["arch"][key])
                    expected = old+ratio*(np.array(control[i]["arch"][key])-old)
                    np.testing.assert_allclose(family[i]["arch"][key],expected,atol=1e-8)
        resets = x.proposals(p,28,"reset-rows",0)
        self.assertEqual(resets,x.proposals(p,28,"reset-rows",0))
        for child,n in zip(resets, [0,1,1,5,5], strict=True):
            self.assertEqual(sum(v!=.1 for v in child["arch"]["weights"]),33*n)
            self.assertEqual(child["arch"]["leave"],p["arch"]["leave"])
        self.assertEqual(p,self.parent)

    def test_disjoint(self):
        seen = set()
        for job,n in zip((26,27,28,990),q.FOLLOW.values(),strict=True):
            for rep in range(1,5):
                plan=x.schedule(job,rep,n)
                groups=[(k,200) for k in plan["training"]]
                for p in plan["panels"]:
                    groups.extend([(p["opening"],p["encounters"]), (p["matched"],p["count"]),
                                   (p["direct"],p["duels"])])
                for start,count in groups:
                    self.assertGreater(start,3930000000)
                    self.assertLess(start+count,2**32)
                    keys=set(range(start,start+count))
                    self.assertFalse(keys & seen)
                    seen.update(keys)
        self.assertEqual(x.goals(32),dict(practice=230400,validation=34816,referee=6144))

    def setup_batch(self):
        old=q.add(self.home,"intent",4)
        e.finish(self.home,old,"paused")
        night=q.add(self.home,"overnight",4)
        with self.assertRaises(ValueError):
            q.add(self.home,"explore",4)
        e.finish(self.home,night,"paused")
        q.add(self.home,"explore",4)
        with self.assertRaises(ValueError):
            q.add(self.home,"explore",4)
        self.assertEqual([j["preset"] for j in q.read(self.home)],["overnight",*q.FOLLOW,"intent"])
        return night

    def test_expired_batch(self):
        night=self.setup_batch()
        e.finish(self.home,night,"done")
        x.a.write(self.home/f"study-{night:03d}/window.json",dict(deadline=time.time()-1))
        d=e.Dispatcher(self.home,self.home,[4,1,4])
        d.limit=4
        d.claim()
        self.assertFalse(d.lanes)
        self.assertTrue(d.stop.exists())

    def test_handoff(self):
        self.setup_batch()
        def complete(pipe,home,source,plan,workers,size,rep,prepared):
            root=home/f"study-{plan['number']:03d}"
            x.a.write(root/f"seed-{rep}/review.json",dict(
                phase="review",plan=plan,replicate=rep,generation=plan["generations"],
                rounds=[],checkpoints=[],timings=[]))
            pipe.send(("end",("review","benchmarked")))
        with patch.object(e,"study",complete), patch.object(x.m,"prepare",return_value=()), \
                patch.object(x,"prepare",return_value=()), \
                patch.object(e,"bounds",return_value=dict(cpus=4,memory_slots=4)):
            d=e.Dispatcher(self.home,self.home,[4,1,4])
            d.run()
        self.assertEqual([j["status"] for j in q.read(self.home)],["done"]*5+["paused"])
        self.assertTrue(d.stop.exists())
        windows=[x.a.read(self.home/f"study-{i:03d}/window.json") for i in range(3,8)]
        self.assertEqual(windows,[windows[0]]*5)
