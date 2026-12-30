"""Close-range response, disjoint development and qualification, and replay."""
import json
import unittest

import timed_close as run


class TimedCloseTest(unittest.TestCase):
    def test_frozen_candidate(self):
        policy = run.train()
        self.assertEqual(policy['escape'],run.old.MODELS['escape'])
        self.assertEqual(policy['deathmatch'],run.trial.contact(4,bait=5,staffTicks=3,under=True,switchTicks=1))
        seeds = [s+i for design in (run.FIT,run.VALID,*run.PANELS.values()) for _,s,n in design for i in range(n)]
        self.assertEqual(len(seeds),len(set(seeds)))

    def test_count_decision_separately_from_roll_protection(self):
        adjacent = [10,20,11,21,0,0,4151]
        frames = [adjacent+[32],adjacent+[8],adjacent+[8],[10,20,10,22,0,0,4675,8]]
        casts = [dict(tick=i,protected=i==1,accurate=i==2) for i in range(4)]
        self.assertEqual(run.casting(frames,casts),dict(contactRolls=3,contactAccurate=1,contactProtected=1,
                                                      windowRolls=1,windowAccurate=0,windowProtected=1))

    def test_release_replay(self):
        decision = run.report(run.train())
        self.assertEqual(decision,json.loads((run.BASE/'qualification.json').read_text()))
        self.assertEqual((decision['starts'],decision['prior']['starts']),(16000,3712))
        self.assertEqual(decision['escapePairs'],2048)
        self.assertTrue(decision['passed'])

    def test_fleet_parity_for_both_seats_levels_and_modes(self):
        from arena import fleet_match, round_policy
        policy = json.loads((run.BASE/'policies.json').read_text())
        for cell in run.ix.CELLS:
            dm,mid = cell.startswith('deathmatch'),cell.endswith('22')
            games,nets = run.old.schedule('arena',cell,1,1,candidate=policy,compare=True)
            gear,bot = fleet_match('timed',50,True,dm,mid)
            self.assertEqual(bot['generation'],12)
            seats = set()
            for g in games:
                if g['candidate']!='timed':
                    continue
                i = g['side']
                seats.add(i)
                kit = dict(gear[i],deep=True,deathmatch=dm,studyLevel=int(cell[-2:]))
                del kit['midReplay']
                self.assertEqual(kit,g['gear'][i])
                self.assertEqual(kit['spare'],4675)
                actor = dict(g['mobile'][i],network=nets[g['agents'][i]],adaptive=g['encounter']['successor'])
                self.assertEqual(actor,round_policy(bot['policy'],dm))
            self.assertEqual(seats,{0,1})
        for safety,deep in [(0,True),(100,True),(50,False)]:
            with self.assertRaises(ValueError):
                fleet_match('timed',safety,deep)
