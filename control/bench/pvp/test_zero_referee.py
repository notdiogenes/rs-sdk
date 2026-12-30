"""Isolation, pairing and scoring contracts for the Project Zero holdout."""

import gzip
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import zero_referee as ref


class ZeroRefereeTest(unittest.TestCase):
    def test_frozen_weights_and_reserved_seeds(self):
        with TemporaryDirectory() as scratch:
            base = Path(scratch)
            winners = {name: k for k, name in enumerate(ref.CHALLENGERS)}
            (base / 'selection.json').write_text(json.dumps({'winners': winners}))
            bench = {'single': {'first': 1, 'count': 128}, 'parallel': []}
            (base / 'throughput.json').write_text(json.dumps(bench))
            models = {name: {'weights': [k]} for name, k in winners.items()}
            records = [
                {'summary': {'method': k}, 'checkpoint': v, 'rows': [{'seed': 999}]}
                for k, v in models.items()
            ]
            (base / 'training.json.gz').write_bytes(gzip.compress(json.dumps(records).encode()))
            (base / 'validation.json.gz').write_bytes(gzip.compress(b'[]'))
            ref.check_split(base, models)
            with self.assertRaises(ValueError):
                ref.check_split(base, dict(models, pure=models['imitation']))
            first_seed = next(ref.fixtures())[2]
            (base / 'validation.json.gz').write_bytes(
                gzip.compress(json.dumps([{'seed': first_seed}]).encode())
            )
            with self.assertRaises(ValueError):
                ref.check_split(base, models)

    def test_release_schedule(self):
        models = {arm: {'key': arm} for arm in ref.CHALLENGERS}
        fixtures = list(ref.fixtures())
        self.assertEqual(len(fixtures), 4096)
        self.assertEqual(len({key[2] for key in fixtures}), 512)
        self.assertEqual(len(set(fixtures)), len(fixtures))
        self.assertEqual(ref.digest(ref.V12.read_bytes()), ref.V12_HASH)
        for block, design in enumerate(ref.BLOCKS):
            for cell, first, _ in design:
                games, nets = ref.schedule(cell, first, 1, models)
                self.assertEqual(
                    [(g['candidate'], g['side']) for g in games],
                    [key[3:] for key in fixtures if key[:3] == (block, cell, first)],
                )
                for g in games:
                    self.assertEqual(g['gear'][0], g['gear'][1])
                    self.assertEqual(g['gear'][0]['spare'], 4675)
                    self.assertEqual(g['safety'], 50)
                    self.assertEqual(g['encounter']['successor'], g['encounter']['rivalPolicy'])
                    if g['candidate'] == 'mirror':
                        self.assertNotIn('zero', g)
                    else:
                        key = g['zero']['actor']
                        self.assertEqual(key, cell + '-zero-' + g['candidate'])
                        self.assertEqual(nets[key.removeprefix(cell + '-')], models[g['candidate']])

    def test_actor_receipt(self):
        ref.verify_actor({}, None, 10)
        ledger = {'zeroActor': 'pure', 'zeroSteps': 10}
        ref.verify_actor(ledger, 'pure', 10)
        for actor, ticks in [(None, 10), ('other', 10), ('pure', 11)]:
            with self.assertRaises(ValueError):
                ref.verify_actor(ledger, actor, ticks)
        with self.assertRaises(ValueError):
            ref.verify_actor({}, 'pure', 10)

    def test_raw_recount(self):
        f = [0] * 31
        f[16:22] = [99, 2, 99, 2, 70, 70]
        f[23:26] = f[-3:] = [800, 400, 1200]
        end = f.copy()
        end[18] = 0
        sample = {'frames': [f, end], 'zeroActor': 'escape30-zero-pure', 'zeroSteps': 1}
        game = ref.schedule('escape30', 987, 1, {key: {} for key in ref.CHALLENGERS})[0][3]
        raw = {
            'side': 1,
            'seed': 987,
            'arm': 'pure',
            'rival': 'timed',
            'ticks': 1,
            'outcome': 'ko',
            'dead': [True, False],
            'hp': [0, 99],
            'sample': sample,
            'landed': [[], [[1, 99]]],
            'rolls': [],
        }
        with TemporaryDirectory() as scratch:
            path = Path(scratch) / 'record.gz'
            path.write_bytes(gzip.compress(json.dumps(raw).encode()))
            (row,) = ref.collect(path, [game], 0)
            self.assertEqual((row['win'], row['damage'], row['stock'], row['utility']), (1, 99, 99, 9))
            end[23] -= 4
            path.write_bytes(gzip.compress(json.dumps(raw).encode()))
            with self.assertRaises(ValueError):
                ref.collect(path, [game], 0)

    def test_seats_travel_together(self):
        # Every seed switches the winning side, thus no change in pooled performance.
        a = [
            {'cell': 'escape30-0', 'seed': s, 'side': i, 'rival': 'timed', 'win': i, 'utility': 9 * i}
            for s in range(10)
            for i in (0, 1)
        ]
        b = [dict(r, win=1 - r['win'], utility=9 - r['utility']) for r in a]
        scores = ref.compare(b, a)
        self.assertEqual((scores['gained'], scores['lost']), (10, 10))
        for key in ('winPP', 'low', 'high', 'scoreChange', 'scoreLow', 'scoreHigh'):
            self.assertEqual(scores[key], 0)
        with self.assertRaises(ValueError):
            ref.compare(b[:-1], a)

    def test_results_and_starts(self):
        fixture = (0, 'escape22', 1234, 'pure', 0)
        row = {
            'block': 0,
            'cell': 'escape22',
            'seed': 1234,
            'arm': 'pure',
            'side': 0,
            'rival': 'timed',
            'ticks': 90,
            'steps': 90,
            'result': 'draw',
            'win': 0,
            'dead': 0,
            'mutual': 0,
            'utility': 4,
            'covered': 88,
            'damage': 60,
            'taken': 50,
            'oppDamage': 50,
            'holds': 0,
            'accurate': 1,
            'casts': 3,
            'lateDealt': 40,
            'lateTaken': 30,
            'oppHolds': 1,
            'oppAccurate': 1,
            'oppCasts': 1,
            'meals': 0,
            'enemyMeals': 1,
            'stock': 10,
            'endHP': 49,
            'rivalHP': 59,
        }
        with patch.object(ref, 'fixtures', return_value=[fixture]):
            ref.check([row])
            ref.check([dict(row, result='ko', dead=1, mutual=1, utility=0)])
            for change in (
                {'result': 'ko'},
                {'win': 1},
                {'side': 1},
                {'utility': 0},
                {'holds': 2},
                {'steps': 0},
                {'arm': 'mirror'},
                {'seed': 999},
            ):
                with self.assertRaises(ValueError):
                    ref.check([dict(row, **change)])
            for rows in ([], [row, row]):
                with self.assertRaises(ValueError):
                    ref.check(rows)
