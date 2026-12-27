"""Offline contract tests. Generated observations and saves are never run receipts."""
import json
from copy import deepcopy
from pathlib import Path
from struct import pack
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from zlib import crc32

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'script-project'))
import main
import scopes
import suite

adapter = main.load_adapter(HERE / 'adapter.py')
SPEC = suite.load_suite(HERE / 'suite.json')
PAIR = HERE.parent / 'evidence/godric--dunstan/216'
RECEIPT = json.loads((PAIR / '001-fight-twig.json').read_text())


def case(name):
    row, = suite.plan(SPEC, 'godric', 216, only=name)
    return row


def observations():
    """Reconstruct the action fields from pair 216 and synthesize the new boundary fields."""
    trace = json.loads((PAIR / 'key-sequence.json').read_text())
    rescued = RECEIPT['observation']['handoffs'][0]['evidence']
    entry = dict(rescued, checkpoints=rescued['checkpoints'][:-1])
    attacks = [dict(kind='action', name='interactNpc', parameters=dict(npcIndex=a['index']),
                    option=a['option'], target=dict(id=a['form']), outcome='dispatched',
                    before=dict(tick=a['tick'])) for a in trace['attacks']]

    def action(name, data, **extra):
        return dict(kind='action', name=name, outcome='dispatched', before=dict(tick=data.pop('tick')),
                    parameters=data, **extra)

    fight = [*attacks, trace['defeat'], action('pickupItem', trace['pickup'])]
    debit = dict(kind='check', name='godric-debit', tile=adapter.CELL, hp=99, lifeId=1, tick=76,
                 inventory=adapter.dt.items(*([385] * 10)), equipment=adapter.pair.KIT, journal='in-progress',
                 dialog=True, modal=False, points=1)
    held = [trace['held'], action('interactLoc', trace['unlock'], option='Unlock'), debit]
    returned = [rescued, dict(kind='phase', name='troll-stronghold-return'),
                dict(debit, name='godric-rescued', tick=89, dialog=False)]
    return [entry], fight, held, returned


def save(path, version, flags, landing=adapter.CELL):
    """Construct a minimal checked prefix for the v6 and v10 decoders."""
    data = pack('>HHHHB', 0x2004, version, *landing) + bytes(13 + 2 + 4 + 21 * 5)
    if version == 6:
        data += pack('>H', 319) + b''.join(pack('>I', flags.get(k, 0)) for k in range(319))
    else:
        data += pack('>H', len(flags)) + b''.join(pack('>HB', k, v) for k, v in flags.items())
    data += pack('>BHH', 2, 93, 10) + pack('>HB', 386, 1) * 10
    data += pack('>HH', 94, 3) + b''.join(pack('>HB', item + 1, 1) for item in adapter.KIT)
    path.write_bytes(data + pack('>I', crc32(data)))


class GodricTest(unittest.TestCase):
    def test_plan(self):
        scopes.checked_paths(HERE, SPEC['adapterFiles'])
        scopes.checked_paths(HERE.parents[4], SPEC['checksumFiles'])
        self.assertTrue(scopes.active(SPEC, 'godric'))
        with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
            suite.plan(SPEC, 'godric', 216)
        for name in ('clean', 'after-debit', 'fight-twig'):
            planned = case(name)
            self.assertEqual(planned['seed'], RECEIPT['case']['seed'])
            self.assertEqual(planned['steps'], ['godric'])
            config = adapter.seed_config(planned)
            self.assertEqual(config['varps'], adapter.BEFORE)
            self.assertFalse(config['bank'])
            if name == 'fight-twig':
                self.assertEqual(config, adapter.pair.seed_config(RECEIPT['case']))
                self.assertEqual(planned['supplyTarget'], RECEIPT['case']['supplyTarget'])
            else:
                self.assertEqual(adapter.dt.counts(config['inventory']), {385: 10, 3136: 1})
                self.assertNotIn('supplyTarget', planned)

    def test_clean_and_source_distinct(self):
        entry, fight, held, returned = observations()
        for name, source in [('clean', []), ('fight-twig', fight)]:
            row = case(name)
            rows = entry + source + held + returned
            checks, faults = adapter.proof(rows, row)
            mark = adapter.handoff(rows, False)
            main.verify_outcome(dict(outcome='pass', faults=faults, checks=dict(checks, clock=True, handoff=mark),
                                     handoffs=[dict(step='godric', tick=mark['tick'], evidence=mark)]), row)
        with self.assertRaises(ValueError):
            adapter.proof(entry + held + returned, case('fight-twig'))
        with self.assertRaises(ValueError):
            adapter.proof(entry + fight + held + returned, case('clean'))

    def test_deny_unconfirmed_effects(self):
        entry, fight, held, returned = observations()
        for source in (fight[:-1], fight + [fight[-1]], fight[:-2] + [dict(fight[-2], hp=1), fight[-1]],
                       [dict(fight[0], parameters=dict(npcIndex=0))] + fight[1:]):
            with self.assertRaises(ValueError):
                adapter.proof(entry + source + held + returned, case('fight-twig'))
        for bad in ([dict(held[0], carried=2), *held[1:]], [*held[:2], *held[1:]],
                    [*held[:2], dict(held[2], tick=74)], [*held[:2], dict(held[2], inventory=[])]):
            with self.assertRaises(ValueError):
                adapter.proof(entry + bad + returned, case('clean'))
        for tail in (entry + returned[1:], returned[1:], returned + [held[1]],
                     returned[:-1] + [dict(returned[-1], points=2)]):
            with self.assertRaises(ValueError):
                adapter.handoff(entry + held + tail, False)

    def test_interruption_cannot_replay_the_door(self):
        entry, _, held, returned = observations()
        adapter.proof(entry + held, case('after-debit'))
        with self.assertRaises(ValueError):
            adapter.proof(entry + held + returned, case('after-debit'))
        adapter.handoff(returned, True)
        for extra in (held[:1], held[1:2], entry, [dict(kind='action', name='clickComponent',
                                                         parameters=dict(componentId=2458), outcome='dispatched')]):
            with self.assertRaises(ValueError):
                adapter.handoff(extra + returned, True)

    def test_save_and_reload(self):
        mark = observations()[-1][-1]
        state = dict(inGame=True, player=dict(worldX=2832, worldZ=10078, level=0, hp=99, isDead=False),
                     inventory=mark['inventory'], equipment=mark['equipment'], dialog=dict(isOpen=False),
                     questJournal={'191': 'in-progress'}, questPoints=1, modalOpen=False,
                     skills=[dict(name='Attack', experience=42)], tick=4)
        with TemporaryDirectory() as directory:
            game = SimpleNamespace(directory=Path(directory))
            path = game.directory / 'checkpoint.sav'
            save(path, 6, adapter.BEFORE)
            self.assertEqual(adapter.progress(path), adapter.BEFORE)
            save(path, 10, adapter.AFTER)
            adapter.verify_reload(game, case('clean'), state, state)
            interrupted = dict(state, dialog=dict(isOpen=True))
            adapter.checkpoint(game, interrupted, state, interrupted=True)
            altered = deepcopy(state)
            altered['skills'][0]['experience'] += 1
            for bad in (altered, interrupted, dict(state, equipment=[]), dict(state, questPoints=2)):
                with self.assertRaises(ValueError):
                    adapter.checkpoint(game, state, bad)
            for flags, tile in ((adapter.BEFORE, adapter.CELL), (adapter.AFTER, [2832, 10079, 0])):
                save(path, 10, flags, tile)
                with self.assertRaisesRegex(ValueError, 'Incorrect rescue save'):
                    adapter.checkpoint(game, state, state)
            path.write_bytes(path.read_bytes()[:-1])
            with self.assertRaisesRegex(ValueError, 'Save CRC mismatch'):
                adapter.progress(path)


if __name__ == '__main__':
    unittest.main()
