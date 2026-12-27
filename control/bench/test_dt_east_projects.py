"""Fixture contracts. No gameplay or campaign credit."""
import importlib.util
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / 'script-project'))
import suite


def project(slug):
    path = HERE / 'projects' / slug
    module = importlib.util.spec_from_file_location('adapter', path / 'adapter.py')
    adapter = importlib.util.module_from_spec(module)
    module.loader.exec_module(adapter)
    return suite.load_suite(path / 'suite.json'), adapter


class EastProjects(unittest.TestCase):
    def test_full_scope_needs_all_scenarios_and_pairs(self):
        for slug in ('priest-in-peril', 'the-dig-site'):
            spec, adapter = project(slug)
            self.assertEqual(set(spec['cohorts']), set(suite.cohort_layout(spec)))
            for name, cohort in spec['cohorts'].items():
                with self.subTest(slug=slug, cohort=name):
                    if any(v is None for v in cohort['coverage'].values()):
                        with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
                            suite.plan(spec, name, 216)
                    for row in cohort['cases']:
                        if row['fixture'] is None:
                            continue
                        for case in suite.plan(spec, name, 216, only=row['id']):
                            config = adapter.seed_config(case)
                            self.assertLessEqual(len(config['inventory']), 28)
                            for skill in ['Attack', 'Strength', 'Defence', 'Hitpoints']:
                                self.assertEqual(config['skills'][skill], 99)

    def test_settled_login_has_correct_journal_points_and_pack(self):
        for slug, varp, level, points, item, count in [
            ('priest-in-peril', 302, 60, 1, 2952, 1), ('the-dig-site', 131, 9, 2, 2357, 2)
        ]:
            spec, adapter = project(slug)
            cases = suite.plan(spec, 'completed', 216)
            packs = {}
            for case in cases:
                config = adapter.seed_config(case)
                self.assertEqual(config['varps'][varp], level)
                self.assertEqual(config['varps'][101], points)
                self.assertEqual(adapter.dt.counts(config['inventory'])[item], count)
                packs[case['id']] = len(config['inventory'])
            self.assertEqual(packs, {'clean': count, 'full': 28})

    def test_held_and_missing_cases_are_distinct(self):
        for slug, step, name, item in [
            ('priest-in-peril', 'priest-essence', 'last-bank', 1436),
            ('the-dig-site', 'dig-site-tablet', 'cleared-cave', 699),
        ]:
            spec, adapter = project(slug)
            held = adapter.seed_config(suite.plan(spec, step, 216, only='clean')[0])
            missing = suite.plan(spec, step, 216, only=name)[0]
            config = adapter.seed_config(missing)
            self.assertEqual(missing['supplyTarget']['id'], item)
            self.assertEqual(missing['supplyTarget']['count'], 1)
            self.assertEqual(held['inventory'], adapter.dt.items(item))
            self.assertEqual(config['inventory'], [])
            self.assertEqual(config['bank'], adapter.dt.items(1436) if item == 1436 else [])

    def test_poured_pair_and_expert_loss_have_different_entry_states(self):
        spec, adapter = project('the-dig-site')
        pair = suite.plan(spec, 'blockage--dig-site-tablet', 216, only='clean')[0]
        self.assertEqual(pair['steps'], ['blockage', 'dig-site-tablet'])
        poured = adapter.seed_config(pair)
        self.assertEqual(poured['position'], dict(x=3379, z=9826, level=0))
        self.assertEqual(poured['varps'][131], 7)
        self.assertEqual(poured['inventory'], adapter.dt.items(590))
        case = suite.plan(spec, 'dig-site-tablet', 216, only='expert-loss-twice')[0]
        config = adapter.seed_config(case)
        plan = case['fixture']['loss']
        self.assertEqual(config['varps'][plan['varp']], plan['value'])
        self.assertTrue(plan['dialogue'])
        self.assertEqual(plan['deaths'], 2)
        self.assertEqual(config['inventory'], adapter.dt.items(699))
        self.assertEqual(config['bank'], [])

    def test_tablet_route_retry_is_not_a_second_dispatch(self):
        _, adapter = project('the-dig-site')
        item = dict(name='useItemOnNpc', target=dict(id=619), item=dict(id=699, count=1))
        failed = dict(item, before=dict(tick=132), outcome='failed', resultPhase='routing',
                      reason='route_search_unavailable')
        retry = dict(name='quest-handoff-replan', itemId=699, npc=619, tick=133)
        sent = dict(item, before=dict(tick=134), outcome='dispatched', resultPhase='dispatch')
        deliveries, retries = adapter.tablet_deliveries([failed, retry, sent])
        self.assertEqual(deliveries, [sent])
        self.assertEqual(retries, [dict(failed=132, replanned=133, dispatched=134)])
        self.assertEqual(adapter.tablet_deliveries([sent, sent])[0], [sent, sent])
        for rows in ([failed], [failed, sent], [failed, retry, failed], [retry, sent],
                     [dict(failed, resultPhase='dispatch'), retry, sent],
                     [dict(failed, reason='other'), retry, sent],
                     [failed, retry, dict(sent, before=dict(tick=133))]):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                adapter.tablet_deliveries(rows)


    def test_engine_and_sdk_ticks_have_independent_origins(self):
        _, adapter = project('the-dig-site')
        deliveries = [dict(before=dict(tick=t)) for t in (28, 350)]
        death = dict(tick=66, tile=[3355, 3334, 0], inventory=[[699, 1]], modal=968)
        before = dict(tick=55, player=dict(x=3355, z=3334, plane=0), inventory=adapter.dt.items(699), dialog=True)
        replacement = [dict(tick=265)]

        def check(trigger=death, interrupted=before, resumed=63):
            recovery = dict(before=interrupted, resumed=dict(tick=resumed))
            observed = dict(deaths=[trigger], recovery=[recovery])
            adapter.interrupted_dialogues(deliveries, observed, replacement)

        check()
        check(dict(death, tick=9000))
        with self.assertRaises(ValueError):
            check(interrupted=dict(before, dialog=False))
        with self.assertRaises(ValueError):
            check(dict(death, tile=[3355, 3333, 0]))
        with self.assertRaises(ValueError):
            check(resumed=270)


    def test_full_route_shortages_are_isolated_and_pending(self):
        for slug, count in [('priest-in-peril', 4), ('the-dig-site', 12)]:
            spec, adapter = project(slug + '/supply')
            with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
                suite.plan(spec, 'supply-finish', 216)
            configs = []
            for row in spec['cohorts']['supply-finish']['cases']:
                [case] = suite.plan(spec, 'supply-finish', 216, only=row['id'])
                config = adapter.seed_config(case)
                self.assertNotIn(config, configs)
                configs.append(config)
                if case['id'] == 'clean':
                    continue
                item = case['supplyTarget']['id']
                self.assertFalse(adapter.dt.counts(config['inventory'] + config['equipment'])[item])
                self.assertEqual(adapter.dt.counts(config['bank'])[item], int(case['id'] in ('dig-mix', 'dig-tied')))
            self.assertEqual(len(configs), count)

    def test_shop_proof_requires_paid_delta_before_examiner(self):
        _, adapter = project('the-dig-site/supply')
        target = dict(id=1978, count=1, source='tea-seller')
        purchase = dict(name='supply-purchase', itemId=1978, acquired=1, requested=1, source='tea-seller',
                        coinsSpent=10, state=dict(tick=12))
        satisfied = dict(name='requirement-satisfied', itemId=1978, carried=1)
        exam = dict(name='talkToNpc', target=dict(id=618), before=dict(tick=18))
        proof = adapter.exam_proof([purchase, satisfied, exam], target)
        self.assertEqual((proof['tick'], proof['held']), (12, 1))
        for change in (dict(acquired=0), dict(coinsSpent=0), dict(source='other'), dict(state=dict(tick=21))):
            with self.subTest(change=change), self.assertRaises(ValueError):
                adapter.exam_proof([dict(purchase, **change), satisfied, exam], target)


if __name__ == '__main__':
    unittest.main()
