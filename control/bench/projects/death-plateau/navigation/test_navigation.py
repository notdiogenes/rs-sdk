"""Offline runner contract and negative controls, independent of gameplay evidence."""
from copy import deepcopy
import importlib.util
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'script-project'))
import main
import suite

spec = importlib.util.spec_from_file_location('plateau_nav', HERE / 'adapter.py')
nav = importlib.util.module_from_spec(spec)
spec.loader.exec_module(nav)


def fixture(name='north-miss'):
    case, = suite.plan(suite.load_suite(HERE / 'suite.json'), 'path', 228, only=name)
    cfg = nav.seed_config(case)
    trace, rows = [], [dict(name='death-plateau-secret-way', journalStage=7)]

    def observe(phase, tile, **details):
        trace.append(dict(phase=phase, tile=tile, mode=name, tick=100+len(trace), stage=10,
                          path=8 if phase == 'scouted' else 7, bits=51200, map=1, **details))

    def dispatch(target, x, z):
        before = dict(tick=len(rows)+5, revision=len(rows)+15, player=dict(x=x, z=z, plane=0))
        rows.append(dict(name='interactLoc', outcome='dispatched', before=before,
                         parameters=dict(zip(('x','z','locId','optionIndex'), target))))

    door = dict(target=nav.DOOR, direct=False, accepted=True)
    if name != 'clean':
        observe('miss', [2821,3555,0], **door, suppressed=1)
        dispatch(nav.DOOR, 2821, 3555)
    observe('native' if name == 'clean' else 'retry', [2820,3557,0], **door)
    dispatch(nav.DOOR, 2820, 3557)
    observe('landed', [2820,3558,0])
    dispatch(nav.STILE, 2817, 3561)
    observe('stile', [2817,3564,0])
    observe('scouted', nav.SCOUT)
    rows.extend([dict(name='death-plateau-scouted', tick=50, map=1),
                 dict(name='plateau-handoff', step='path', tick=50, player=nav.SCOUT, hp=99, points=0,
                      journal='in-progress', dialog=False, modal=-1, inventory=cfg['inventory'])])
    return case, rows, trace


class NavigationTests(unittest.TestCase):
    def test_runner_contract(self):
        for name in ('clean', 'north-miss'):
            case, rows, trace = fixture(name)
            cfg = nav.seed_config(case)
            self.assertEqual(cfg['position'], dict(x=2821, z=3555, level=0))
            self.assertEqual(cfg['varps'], {314: 10, 315: 7, 316: 51200})
            result = nav.outcome(case, rows, trace, {'tick': 2})
            main.verify_outcome(result, case)
            self.assertEqual(set(result['faults']), set(case['scenarios']))
            self.assertEqual(result['plannedStops']['1'], dict(tick=50, step='path', exit=86))
        with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
            suite.plan(suite.load_suite(HERE / 'suite.json'), 'path', 228)

    def test_native_rejects_missing_effect_or_wrong_state(self):
        case, rows, trace = fixture()
        for index, patch_event in [
            (0, dict(direct=True)), (0, dict(accepted=False)), (0, dict(suppressed=0)),
            (1, dict(map=0)), (1, dict(tick=100)), (1, dict(target=nav.STILE)),
            (1, dict(tile=[2820,3558,0])), (2, dict(tile=[2820,3558,1])),
            (2, dict(path=8)), (3, dict(tile=[2817,3561,0])), (4, dict(tile=[2817,3564,0])),
        ]:
            with self.subTest(index=index, changed=patch_event), self.assertRaises(ValueError):
                bad = deepcopy(trace)
                bad[index].update(patch_event)
                nav.outcome(case, rows, bad, {'tick': 2})
        for bad in (trace[1:], trace[:2]+trace[1:], trace[:2]+trace[3:]):
            with self.assertRaises(ValueError):
                nav.outcome(case, rows, bad, {'tick': 2})

    def test_sdk_rejects_unobserved_retry_and_premature_scout(self):
        case, rows, trace = fixture()
        for change in ('stale', 'missing', 'wrong-option', 'early'):
            bad = deepcopy(rows)
            if change == 'stale':
                bad[2]['before']['revision'] = bad[1]['before']['revision']
            elif change == 'missing':
                del bad[2]
            elif change == 'wrong-option':
                bad[2]['parameters']['optionIndex'] = 2
            else:
                bad[-2]['tick'] = bad[-1]['tick'] = 6
            with self.subTest(change=change), self.assertRaises(ValueError):
                nav.outcome(case, bad, trace, {'tick': 2})

    def test_reload_requires_persisted_map_and_stage(self):
        case, _, _ = fixture()
        state = dict(inGame=True, player=dict(worldX=2866, worldZ=3609, level=0, hp=99, isDead=False),
                     questJournal={'8438':'in-progress'}, questPoints=0, modalOpen=False, dialog=dict(isOpen=False),
                     inventory=nav.seed_config(case)['inventory'], equipment=[])
        game = SimpleNamespace(directory=HERE)
        with patch.object(nav.dt, 'saved', return_value=({}, {}, {})), patch.object(nav, 'saved_progress') as saved:
            saved.return_value = {314:10, 315:8, 316:51200}
            main.checks(nav.verify_reload(game, case, state, state), case['reloadChecks'], 'reload')
            with self.assertRaises(ValueError):
                nav.verify_reload(game, case, state, dict(state, inventory=state['inventory'][1:]))
            saved.return_value = {314:10, 315:7, 316:51200}
            with self.assertRaises(ValueError):
                nav.verify_reload(game, case, state, state)


if __name__ == '__main__':
    unittest.main()
