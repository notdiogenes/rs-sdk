"""The timing probe must observe a real outage, re-entry, cast and XP."""
from pathlib import Path
import runpy
import unittest

recovery = runpy.run_path(str(Path(__file__).with_name('adapter.py')))['recovery']


class Recovery(unittest.TestCase):
    def setUp(self):
        self.rows = [
            dict(name='plateau-net-omitted', tick=12),
            dict(name='interactNpc', target=dict(id=322), option='Net', outcome='failed',
                 reason='route_search_unavailable'),
            dict(name='plateau-net-timeout', tick=12, elapsedMs=12002, held=30, success=False,
                 ageMs=12001, reason='route_search_unavailable'),
            dict(name='quest-interrupted', reason='stale', before=dict(life=1)),
            dict(name='plateau-net-fresh', tick=42, life=1, hp=99, ageMs=250),
            dict(name='plateau-net-fresh', tick=43, life=1, hp=99, ageMs=250),
            dict(name='quest-resumed', state=dict(tick=43, life=1), reason='stale'),
            dict(name='quest-journal-available', component=8438, status='in-progress'),
            dict(name='interactNpc', target=dict(id=322), option='Net', outcome='dispatched'),
            dict(name='fishing-cast-dialog-opened', catches=1, xpGained=500, spot=dict(id=322), option='Net'),
            dict(name='plateau-net-catch'),
        ]
        for row in self.rows:
            row['kind'] = 'action' if row['name'] == 'interactNpc' else 'check'

    def test_one_interruption_and_verified_catch(self):
        self.assertEqual(recovery(self.rows)['gain']['xpGained'], 500)

    def test_missing_timeout(self):
        self.rows[2]['ageMs'] = 10000
        with self.assertRaisesRegex(ValueError, 'timeout'):
            recovery(self.rows)

    def test_same_tick_and_early_dispatch(self):
        self.rows[4]['tick'] = 43
        with self.assertRaisesRegex(ValueError, 'fresh living'):
            recovery(self.rows)
        self.rows[4]['tick'] = 42
        self.rows.insert(5, dict(name='walkTo', kind='action', outcome='dispatched'))
        with self.assertRaisesRegex(ValueError, 'Dispatched'):
            recovery(self.rows)

    def test_no_xp(self):
        self.rows[-2]['xpGained'] = 0
        with self.assertRaises(ValueError):
            recovery(self.rows)
