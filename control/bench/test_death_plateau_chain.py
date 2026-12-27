"""Check the actual accepted Denulth save against the next legal entry."""
from collections import Counter
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
PROJECT = HERE / 'projects/death-plateau'
sys.path[:0] = [str(PROJECT), str(HERE / 'script-project'), str(HERE)]
import chain


class PlateauChain(unittest.TestCase):
    def test_acceptance_to_path(self):
        root = PROJECT / 'evidence/supplies/228-stocked-start'
        receipt = json.loads((root / '001-stocked-start.json').read_text())
        snapshot = receipt['reloaded']
        record = json.loads((root / 'quest-state.json').read_text())['checkpoint']
        config = chain.seed('path')
        self.assertEqual(record['sha256'], receipt['checkpointSaveSha256'])
        self.assertEqual(record['varps'], {str(k):config['varps'].get(k, 0) for k in (314,315,316)})
        self.assertEqual(config['varps'][316] >> 9, 100)
        self.assertEqual(list(config['position'].values()), chain.dt.tile(snapshot))
        self.assertEqual(chain.dt.counts(config['inventory']), chain.dt.counts(snapshot['inventory']))
        self.assertFalse(snapshot['equipment'] or config['bank'])
        self.assertTrue(receipt['reloadChecks']['saved-checkpoint']['bankEmpty'])

    def test_wager(self):
        # Stake is one coin over the amount Denulth assigned to Harold.
        rows = [dict(name='death-plateau-equipment-room', journalStage=i) for i in range(1, 8)]
        rows.extend(dict(name='talkToNpc', target=dict(name=n)) for n in ('Eohric', 'Harold'))
        rows += [dict(name='death-plateau-wager-submitted', bet=101, outcome='complete'),
                 dict(name='death-plateau-wager-result', bet=101, iou=True, coinsChanged=100)]
        chain.verify('equipment', rows, Counter({995:3550}))
        # A self-consistent zero payout means that the seeded purse was lost.
        rows[-1]['coinsChanged'] = 0
        with self.assertRaisesRegex(ValueError, '101 stake'):
            chain.verify('equipment', rows, Counter({995:3450}))

    def test_late_state(self):
        root = PROJECT / 'evidence/equipment/228-stocked-start'
        observed = json.loads((root / 'quest-state.json').read_text())['checkpoint']['varps']
        self.assertEqual(observed['316'], chain.AFTER_WAGER)
        self.assertFalse(chain.AFTER_WAGER & (3 << 26))


if __name__ == '__main__':
    unittest.main()
