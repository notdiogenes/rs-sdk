"""Contract-only tests with a minimized prior audit and synthetic new observations."""
from copy import deepcopy
import json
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
PRIOR = json.loads((HERE / 'prior-route.json').read_text())


def case(name):
    row, = suite.plan(SPEC, 'departure', 216, only=name)
    return row


def observations(banked):
    """Add test-only bank observations and boundary markers to selected historical actions."""
    rows = []
    sample = PRIOR['firstActionAfterPhase']['before']
    player = sample['player']
    markers = dict(kind='check', name='departure-stock', tick=270, tile=[2895, 3528, 0], points=1, lifeId=1,
                   prayer=43, hp=99, journal='in-progress', prerequisite='complete', dialog=False,
                   modal=False, bank=False, inventory=adapter.seed_config(case('clean'))['inventory'],
                   equipment=adapter.pair.KIT)
    slots = iter([(3105, 1), (385, 30), (2434, 1), (1101, 1)])
    for row in deepcopy(PRIOR['rows']):
        if not banked and row['name'] in ('talkToNpc', 'bankWithdraw', 'useInventoryItem', 'requirement-satisfied'):
            continue
        if row['name'] == 'bankWithdraw':
            item, stock = next(slots)
            rows.append(dict(kind='check', name='departure-bank-slot', id=item, stock=stock, open=True,
                             notes=False, tick=row['before']['tick'], **row['parameters']))
        rows.append(row)
        if row.get('region') == 'south':
            rows.append(markers)
    rows.append(dict(markers, name='departure-arena', tick=sample['tick'], hp=player['hp'],
                     tile=[player['x'], player['z'], player['plane']]))
    return rows


def save(path, bank=26, told=16):
    data = pack('>HHHHB', 0x2004, 10, *adapter.ARENA) + bytes(13 + 2 + 4 + 21 * 5)
    data += pack('>H', 4) + b''.join(pack('>HB', k, v) for k, v in ((314, 80), (315, 8), (317, 10), (318, told)))
    data += pack('>BHH', 3, 93, 22) + pack('>HBHB', 996, 200, 2435, 1) + pack('>HB', 386, 1) * 20
    data += pack('>HH', 94, 3) + b''.join(pack('>HB', item + 1, 1) for item in adapter.KIT.values())
    data += pack('>HHHB', 95, 1, 386, bank)
    path.write_bytes(data + pack('>I', crc32(data)))


class DepartureTest(unittest.TestCase):
    def test_exact_archived_seeds(self):
        scopes.checked_paths(HERE, SPEC['adapterFiles'])
        scopes.checked_paths(HERE.parents[4], SPEC['checksumFiles'])
        self.assertTrue(scopes.active(SPEC, 'departure'))
        with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
            suite.plan(SPEC, 'departure', 216)
        for name, archive in [('clean', 'troll-climb-empty'), ('bank-boots', 'troll-branches')]:
            data = json.loads((HERE.parents[2] / f'evidence/dt/{archive}.json').read_text())
            expected = data['fixture']
            expected.setdefault('equipment', [])
            planned = case(name)
            self.assertEqual(json.loads(json.dumps(adapter.seed_config(planned))), expected)
            if name == 'bank-boots':
                self.assertEqual(data['auditSha256'], PRIOR['auditSha256'])
                self.assertEqual(planned['supplyTarget'], dict(id=3105, count=1, source='bank-boots'))

    def test_both_outcomes(self):
        for name in ('clean', 'bank-boots'):
            planned = case(name)
            rows = observations(name == 'bank-boots')
            result = adapter.proof(rows, planned, 1, dict(simulation=True))
            main.verify_outcome(result, planned)
            self.assertEqual(result['plannedStops']['1']['exit'], 86)
            self.assertEqual(result['checks']['route']['crossings'][-1]['attempts'], 3)
            self.assertEqual(result['handoffs'][0]['evidence']['tile'], [2897, 3618, 0])
            if name == 'bank-boots':
                del result['checks']['source-bank-boots']
                with self.assertRaises(ValueError):
                    main.verify_outcome(result, planned)

    def test_wrong_source(self):
        for key, value in [('notes', True), ('open', False), ('stock', 0), ('id', 1101), ('slot', 4)]:
            rows = observations(True)
            next(r for r in rows if r['name'] == 'departure-bank-slot')[key] = value
            with self.assertRaises(ValueError):
                adapter.proof(rows, case('bank-boots'), 1, True)
        with self.assertRaises(ValueError):
            adapter.proof(observations(True), case('clean'), 1, True)
        with self.assertRaises(ValueError):
            adapter.proof(observations(False), case('bank-boots'), 1, True)

    def test_wrong_crossing_or_late_stop(self):
        rows = observations(False)
        missing_rock = [r for r in rows if r.get('parameters', {}).get('locId') != 3791]
        early_challenge = rows[:-2] + [dict(kind='action', name='interactNpc')] + rows[-2:]
        for bad in (missing_rock, early_challenge, rows + [PRIOR['firstActionAfterPhase']]):
            with self.assertRaises(ValueError):
                adapter.proof(bad, case('clean'), 1, True)
        for key, value in [('prayer', 42), ('points', 2), ('tile', [2896, 3618, 0]), ('lifeId', 2),
                           ('inventory', rows[-1]['inventory'][:-1]), ('equipment', []), ('modal', True)]:
            with self.assertRaises(ValueError):
                adapter.proof(rows[:-1] + [dict(rows[-1], **{key: value})], case('clean'), 1, True)

    def test_saved_state(self):
        mark = observations(True)[-1]
        state = dict(inGame=True, player=dict(worldX=2897, worldZ=3618, level=0, hp=89, isDead=False),
                     inventory=mark['inventory'], equipment=mark['equipment'], dialog=dict(isOpen=False),
                     questJournal={'191': 'in-progress', '8438': 'complete'}, questPoints=1, modalOpen=False,
                     prayers=dict(prayerPoints=43), bank=dict(isOpen=False), skills=[dict(name='Agility', experience=1)])
        with TemporaryDirectory() as directory:
            game = SimpleNamespace(directory=Path(directory))
            path = game.directory / 'checkpoint.sav'
            save(path)
            adapter.verify_reload(game, case('bank-boots'), state, state)
            with self.assertRaises(ValueError):
                adapter.verify_reload(game, case('bank-boots'), state, dict(state, skills=[]))
            for bank, told in ((27, 16), (26, 24), (26, 0)):
                save(path, bank, told)
                with self.assertRaises(ValueError):
                    adapter.verify_reload(game, case('bank-boots'), state, state)


if __name__ == '__main__':
    unittest.main()
