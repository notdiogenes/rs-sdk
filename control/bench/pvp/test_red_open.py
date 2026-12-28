"""Checks for the expanded Red hybrid search against Blue 2."""
import json
import shutil
import subprocess
import unittest

import blue
import red_open as r


class RedOpenTest(unittest.TestCase):
    def test_frozen_control_distinct_plans_and_deathmatch_rules(self):
        for d, dm in r.CELLS:
            kit, base = blue.release('frontier', d, dm)
            self.assertEqual(r.actor(d, dm, r.BASE), (kit, base))
            seen = set()
            for name in r.ARMS:
                own, plan = r.actor(d, dm, name)
                self.assertEqual(own, kit)
                self.assertEqual(plan.pop('network'), base['network'])
                self.assertEqual(plan['offense'], 'feint')
                self.assertEqual(plan['freeze']['deathmatch'], dm)
                self.assertTrue(all((row[2] == 0) == dm for row in plan['tickRows']))
                seen.add(json.dumps(plan, sort_keys=True))
            self.assertEqual(len(seen), 32)

    def test_training_and_validation_pairing(self):
        seen = set()
        for stage, (_, n) in r.STAGES.items():
            arms = r.ARMS if stage == 'screen' else r.ARMS[:4]
            options = {r.cell(*c): arms for c in r.CELLS}
            games, nets = r.schedule(stage, options)
            self.assertEqual(len(games), 8*n*len(arms))
            seeds = {g['seed'] for g in games}
            self.assertEqual(len(seeds), 4*n)
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual(a['seed'], b['seed'])
                for key in ('gear', 'agents', 'mobile'):
                    self.assertEqual(a[key], b[key][::-1])
                self.assertEqual(a['gear'][0], a['gear'][1])
            for d, dm in r.CELLS:
                game = next(g for g in games if g['rival'] == 'blue2-' + r.cell(d, dm))
                kit, plan = blue.policy(d, dm)
                self.assertEqual(kit, game['gear'][1])
                self.assertEqual(plan, dict(game['mobile'][1], network=nets[game['agents'][1]]))
            rows = [dict(g, dead=[True, True], direct=[20, 10], ticks=10) for g in games]
            score = r.fit(stage, options, rows)['escape/1'][r.BASE]
            self.assertEqual((score['wins'], score['survived']), (0, 0))
            for bad in (rows[1:], rows + rows[:1], [dict(rows[0], rival='unknown')] + rows[1:]):
                with self.assertRaises(ValueError):
                    r.fit(stage, options, bad)

    def test_validation_falls_back_on_tie_or_fewer_wins(self):
        rows = {r.BASE: dict(wins=4, survived=10), 'tie': dict(wins=4, survived=10),
                'fewer': dict(wins=3, survived=15)}
        self.assertEqual(r.select({'a': rows}), {'a': r.BASE})
        rows['gain'] = dict(wins=4, survived=11)
        self.assertEqual(r.select({'a': rows}), {'a': 'gain'})

    @unittest.skipUnless(shutil.which('bun'), 'Bun required to instantiate the real controller')
    def test_real_hybrid_opening_and_meal(self):
        probe = """
            import { tactics } from './tools/lockstep/tactics.ts';
            const view = {
                dead:false, hp:99, maxHp:99, weapon:4151, food:[4,5], hits:[],
                x:3107, z:3753, foeX:3108, foeZ:3753, overhead:8, active:[14,10],
                foe:{index:2,distance:1,weapon:4151,hp:91,maxHp:99},
                spare:1231, slot:2, points:60, energy:100, armed:false, worn:[],
                pack:[[0,561,200],[1,555,250],[2,557,250],[3,554,800],[8,565,400],
                      [9,556,200],[6,811,80],[7,2417,1]]
            };
            const samples = {};
            for (const [arm, plan] of Object.entries(await Bun.stdin.json())) {
                samples[arm] = [tactics(plan, 0)(0, view), tactics(plan, 1)(0, {...view,hp:56})];
            }
            console.log(JSON.stringify(samples));
        """
        plans = {arm: r.actor(True, False, arm)[1] for arm in r.ARMS}
        samples = json.loads(subprocess.check_output(['bun', '-e', probe], text=True,
                             input=json.dumps(plans), cwd=r.MODEL.parents[3]/'server/engine'))
        self.assertEqual(samples[r.BASE][0]['equip'], 2417)
        self.assertEqual(samples['close/base'][0], {'charge': True})
        self.assertEqual(samples['frontier/early'][1], {'eat': 4})
        self.assertNotIn('eat', samples[r.BASE][1])

    def test_saved_choices_reproduce_selection_and_loaded_actors(self):
        model = json.loads(r.MODEL.read_text())
        screen = model['scores']['screen']
        validation = model['scores']['validation']
        self.assertEqual(r.finalists(screen), {c: list(t) for c, t in validation.items()})
        self.assertEqual(r.select(validation), model['choices'])
        for pair in r.CELLS:
            ctx = r.cell(*pair)
            self.assertEqual(set(screen[ctx]), set(r.ARMS))
            self.assertEqual(r.policy(*pair), r.actor(*pair, model['choices'][ctx]))
