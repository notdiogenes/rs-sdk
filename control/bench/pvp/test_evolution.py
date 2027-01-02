from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import elastic as e
import evolution as ev

q, x = e.queue, ev.x


class Evolution(TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(TemporaryDirectory()))
        self.p = dict(arch=dict(name="mono", weights=[.1]*472, leave=[0.]*24,
                                aware=True, opening="learned"))

    def test_panel_sizes_and_replay(self):
        def panel(phase,name,start,n,chunk,pool,pairs,opening):
            self.assertEqual(n%10,0)
            self.assertEqual((n//2)%chunk,0)
            games = []
            for i,j in pairs:
                for k in range(2*n):
                    row = dict(trial=i,rival=j,end="timeout",hp=[60,60],healing=[5,5],
                               ticks=20,dealt=7,taken=7,heldTicks=0,during=0)
                    if opening:
                        row.update(actor=j-1,scene=dict(kind=x.en.SCENES[k%5]),
                                   first="attack",firstHeld=None,requested=None,
                                   early=False,available=True)
                    games.append(row)
            return games

        with patch.object(x.w,"finish",create=True):
            for key,arms in [*ev.ARMS.items(), ("confirmation",["current","protected","diverse"])]:
                saved = []
                for replay in range(2):
                    current = [self.p]*3
                    search = ev.Search()
                    for g in range(1,9):
                        current, record = search.train(panel,self.home/key,f"1-{g:02d}",
                            4000000000+g*200,current,{}, {},1,arms,None,None)
                        self.assertEqual(record["games"],1800)
                        if not replay:
                            saved.append(record)
                        else:
                            self.assertEqual(saved[g-1],record)
                        if key == "protection" and g==1:
                            self.assertEqual(current[0],current[1])
                            self.assertNotEqual(current[1],current[2])
                            self.assertEqual(record["selection"]["immediate"]["ids"],
                                             record["selection"]["protected"]["ids"])
                    if "protected" in arms:
                        self.assertTrue(record["selection"]["protected"]["comparison"]["rejected"])
                        self.assertEqual(current[1 if key=="confirmation" else 2],self.p)

    def test_protected_recovery(self):
        search = ev.Search()
        def rows(value):
            return [dict(end=value,hp=[50,50],healing=[0,0],
                         **(dict(scene=dict(kind=x.en.SCENES[i%5])) if i<60 else {}))
                    for i in range(120)]
        old = self.p
        with patch.object(x,"metrics",return_value={}):
            for g in range(1,9):
                family = search.family("protected",old,g,g)
                games = [rows("win" if (i==0)==(g<8) else "death") for i in range(5)]
                old, record = search.select("protected",family,games,g)
        self.assertNotEqual(old,self.p)
        c = record["comparison"]
        self.assertLess(c["initialDelta"],0)
        self.assertGreater(c["finalDelta"],0)
        self.assertEqual(c["ancestor"],ev.identity(self.p))

    def test_diversity(self):
        totals = [10,9,8,7,6]*3
        vectors = [[0],[1],[2],[20],[30]]*3
        self.assertEqual(ev.select_population(totals,vectors,False),[0,5,10])
        kept = ev.select_population(totals,vectors,True)
        self.assertIn(0,kept)
        self.assertTrue(all(totals[i]>=8 for i in kept))
        self.assertIn([2],[vectors[i] for i in kept])

    def test_confirmation(self):
        arms = ev.ARMS["diversity"]
        data = dict(phase="review", arms=arms, plan=dict(number=31,preset="diversity"),
                    manifest=dict(parent="original"), checkpoints=[])
        for seed in range(1,5):
            data["checkpoints"].append(dict(label=f"{seed}-32",design=dict(generation=32),
                scores=[dict(games=768,outcomes=dict(win=w),points=0) for w in (500,300,301)],
                direct={a:dict(games=256,kills=80) for a in arms[1:]}))
        self.assertEqual(ev.pick(data,31,"diversity","original")[0],"diverse")
        data["checkpoints"].pop()
        with self.assertRaises(ValueError):
            ev.pick(data,31,"diversity","original")

    def test_linked_queue(self):
        with q.edit(self.home) as items:
            items.extend([dict(number=29,status="running",preset="longer",parentStudy=25),
                          dict(number=14,status="paused",preset="intent")])
        self.assertEqual(q.add(self.home,"evolution",4),30)
        with self.assertRaises(ValueError):
            q.add(self.home,"evolution",4)
        self.assertIsNone(e.next_plan(self.home,{(29,1):None}))
        e.finish(self.home,29,"done")
        def complete(pipe,home,source,plan,workers,size,rep,prepared):
            x.a.write(home/f"study-{plan['number']:03d}/seed-{rep}/review.json",dict(
                phase="review",plan=plan,replicate=rep,generation=plan["generations"],
                rounds=[],checkpoints=[],timings=[]))
            pipe.send(("end",("review","benchmarked")))
        with patch.object(e,"study",complete), patch.object(ev,"prepare",return_value=()), \
                patch.object(e,"bounds",return_value=dict(cpus=4,memory_slots=4)):
            e.Dispatcher(self.home,self.home,[4,1,4]).run()
        self.assertEqual([(i["number"],i["status"]) for i in q.read(self.home)],
                         [(i,"done") for i in (29,30,31,32)]+[(14,"paused")])
        self.assertTrue((self.home/"STOP").exists())
        for number,n in zip((30,31,32),(32,32,64)):
            self.assertEqual(len(x.schedule(number,1,n)["training"]),n)
