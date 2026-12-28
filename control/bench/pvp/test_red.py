"""Verify matched Red training and selection without consuming evaluation seeds."""
import json
import shutil
import subprocess
import unittest

import red
from arena import fleet_match, round_policy


def opponent(deep, dm, group='feint'):
    gear, actor = fleet_match(group, 50, deep, dm)
    return dict(gear[1], deep=deep, deathmatch=dm), round_policy(actor['policy'], dm)


class RedTest(unittest.TestCase):
    def test_allowed_offense_variants_and_both_seats_match(self):
        seen = set()
        for version in (1, 2):
            games, nets = red.schedule(version, opponent)
            seeds = {g['seed'] for g in games}
            self.assertEqual(len(seeds), 4 * red.COUNT)
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual(a['seed'], b['seed'])
                for k in ('agents', 'gear', 'mobile'):
                    self.assertEqual(a[k], b[k][::-1])
                self.assertEqual(a['gear'][0], a['gear'][1])
                if a['candidate'] == 'frontier':
                    kit = a['gear'][0]
                    _, base = opponent(kit['deep'], kit['deathmatch'], 'frontier')
                    self.assertEqual(dict(a['mobile'][0], network=nets[a['agents'][0]]), base)
                else:
                    self.assertNotIn('hybrid', a['mobile'][0])
                    self.assertEqual(a['mobile'][0], dict(a['mobile'][1], offense=a['candidate']))
                self.assertEqual(nets[a['agents'][0]], nets[a['agents'][1]])

    def test_mode_choice_draws_and_rejected_records(self):
        games, _ = red.schedule(1, opponent)
        rows = [dict(seed=g['seed'], candidate=g['candidate'], side=g['side'], rival=g['rival'],
                     dead=[False, g['candidate'] == 'weave' and g['gear'][0]['deathmatch']],
                     direct=[40 + int(g['candidate'] == 'darts'), 20]) for g in games]
        rows[0]['dead'] = [True, True]
        model = red.fit(1, rows)
        self.assertEqual(model['choices'], dict(escape='darts', deathmatch='weave'))
        baseline = model['scores']['escape']['frontier']
        self.assertEqual((baseline['wins'], baseline['survived']), (0, 4 * red.COUNT - 1))
        for bad in (rows[1:], rows + rows[:1], [dict(rows[0], rival='unknown')] + rows[1:]):
            with self.assertRaises(ValueError):
                red.fit(1, bad)

    @unittest.skipUnless(shutil.which('bun'), 'Bun required for real tactics controller')
    def test_real_controller_accepts_and_dispatches_attacks(self):
        # Adjacent whip opponent with melee protection. Simulate a five-air
        # consumption for Wave and a visible swing for the feint.
        probe = """
            import { tactics } from './tools/lockstep/tactics.ts';
            const results = {};
            for (const [arm, plan] of Object.entries(await Bun.stdin.json())) {
                const play = tactics(plan, 0);
                const view = {
                    dead:false, hp:99, maxHp:99, weapon:4151, food:[4,5], hits:[],
                    x:3107, z:3753, foeX:3108, foeZ:3753, overhead:8, active:[14,10],
                    foe:{index:2,distance:1,weapon:4151,hp:91,maxHp:99},
                    spare:1231, slot:2, points:60, energy:100, armed:false, worn:[],
                    pack:[[0,561,200],[1,555,250],[2,557,250],[3,554,800],[8,565,400],
                          [9,556,200],[6,811,80],[7,2417,1]]
                };
                play(0, view);
                const first = play(1, view);
                if (first?.component === 1189) view.pack[5][2] -= 5;
                if (first?.attack) view.swing = 4151;
                results[arm] = [first, play(2, view)];
            }
            console.log(JSON.stringify(results));
        """
        plans = {arm: red.actor(False, True, arm)[1] for arm in red.ARMS}
        output = subprocess.check_output(['bun', '-e', probe], input=json.dumps(plans), text=True,
                                         cwd=red.HERE.parents[2] / 'server/engine')
        actions = json.loads(output)
        wave = dict(cast=2, component=1189)
        self.assertEqual(actions['wave'], [wave, wave])
        self.assertEqual(actions['weave'], [wave, dict(attack=2)])
        self.assertEqual(actions['feint'], [dict(attack=2), dict(equip=811, slot=6)])
        self.assertEqual(actions['darts'][0]['equip'], 811)
        self.assertEqual(actions['switch'][0]['equip'], 2417)
