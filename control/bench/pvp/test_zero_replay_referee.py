"""Check the larger release panel, historical controls and signed replay contrasts."""

import unittest
from itertools import product

import zero_replay_referee as trial
from zero_replay_referee import prior, read


class ReplayRefereeTest(unittest.TestCase):
    def test_disjoint(self):
        self.assertEqual(
            trial.check_split(trial.DESIGN),
            {3_750_000_000 + 500 * b + 1000 * c + i for b, c, i in product(range(2), range(4), range(64))},
        )
        for base in (3_700_000_000, 3_710_000_000, 3_760_000_000, 3_779_000_000):
            with self.assertRaises(ValueError):
                trial.check_split([trial.bt.blocks(base + 500 * b, 64) for b in range(2)])

    def test_controls_and_schedule(self):
        actors, hashes = trial.freeze_stage("controls", trial.BASE)
        published = read(prior.BASE / "referee" / "study.json")["actors"]
        self.assertEqual(hashes, {a: published[a.removeprefix("old")] for a in trial.STAGES["controls"]})
        plain = prior.freeze_stage("controls", prior.BASE)[0]["plain0"]
        self.assertEqual(trial.z.digest(plain), published["plain0"])
        for i, name in enumerate(trial.STAGES["gates"]):
            actors[name] = {"weights": [float(i)] * 53}
        for name in trial.STAGES["league"]:
            actors[name] = actors["old" + name]
        seen = []
        for b, group in enumerate(trial.DESIGN):
            for cell, first, n in group:
                for arms in trial.STAGES.values():
                    selected = {a: actors[a] for a in arms}
                    games, nets = prior.schedule(selected, plain, cell, first, n, trial.STUDY)
                    for game in games:
                        a, i, r = game["candidate"], game["side"], game["rival"]
                        seen.append((b, cell, game["seed"], a, i, r))
                        self.assertEqual(game["gear"][i]["spare"], 4675)
                        self.assertEqual(game["gear"][1 - i]["spare"], 2415 if r == "interceptor" else 4675)
                        self.assertEqual(game["safety"], 50)
                        if a in ("contrast", "keep", "prune", "random"):
                            self.assertEqual(game["zero"]["actor"], cell + "-zero-plain0")
                            self.assertEqual(game["zero"]["contrast"]["weights"], actors[a]["weights"])
                            self.assertIs(nets["zero-plain0"], plain)
                        else:
                            self.assertNotIn("zero", game)
                            self.assertEqual(game["encounter"]["successor"], actors[a][cell[:-2]])
        self.assertEqual(len(seen), 27648)
        self.assertCountEqual(seen, prior.fixtures(trial.STUDY.arms, trial.STUDY))

    def test_all_ten_comparisons_keep_every_seat_and_rival_together(self):
        counts = {
            "timed": 2,
            "contrast": 3,
            "oldred": 4,
            "oldblue": 2,
            "keep": 4,
            "prune": 5,
            "random": 1,
            "red": 6,
            "blue": 3,
        }
        rows = []
        for b, cell, seed, arm, side, rival in prior.fixtures(trial.STUDY.arms, trial.STUDY):
            rank = (2 * prior.RIVALS.index(rival) + side + seed) % 6
            escape = cell.startswith("escape")
            win = rank < (counts[arm] if escape else 6 - counts[arm])
            rows.append(
                {
                    "block": b,
                    "cell": cell,
                    "seed": seed,
                    "arm": arm,
                    "side": side,
                    "rival": rival,
                    "win": int(win),
                    "utility": (9 if escape else 5) * int(win),
                }
            )
        results = list(prior.family(rows, trial.STUDY))
        self.assertEqual(len(results), 30)
        self.assertAlmostEqual(trial.STUDY.tail, 1 / 1200)
        expected = {
            ("keep", "timed"): 2,
            ("prune", "timed"): 3,
            ("random", "timed"): -1,
            ("red", "timed"): 4,
            ("blue", "timed"): 1,
            ("keep", "contrast"): 1,
            ("red", "oldred"): 2,
            ("blue", "oldblue"): 1,
            ("prune", "keep"): 1,
            ("prune", "random"): 4,
        }
        scales = {"escape": 0.3, "deathmatch": -1 / 6, "normalized": 0}
        self.assertEqual(
            {(r["cell"], r["candidate"], r["reference"]) for r in results},
            {(cell, *pair) for cell, pair in product(scales, expected)},
        )
        for r in results:
            delta = expected[r["candidate"], r["reference"]] * scales[r["cell"]]
            self.assertEqual(r["startsPerStage"], 3072 if r["cell"] == "normalized" else 1536)
            for metric in ("low", "change", "high"):
                self.assertAlmostEqual(r[metric], delta)
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            list(prior.family(rows[1:], trial.STUDY))

    def test_frozen_study(self):
        dest = trial.BASE / "referee"
        study = read(dest / "study.json")
        actors = {}
        for name in trial.STAGES:
            actors.update(trial.freeze_stage(name, trial.BASE)[1])
        self.assertEqual(study["actors"], actors)
        self.assertEqual(study["opponents"], prior.RIVAL_HASHES)
        rows = prior.common.read(dest)
        prior.check(rows, trial.STUDY.arms, trial.STUDY)
        timed = {}
        matched = 0
        for row in rows:
            if row["cell"].startswith("deathmatch"):
                k = row["seed"], row["side"], row["rival"]
                if row["arm"] == "timed":
                    timed[k] = row
                if row["arm"] in ("red", "blue"):
                    self.assertEqual(dict(row, arm="timed"), timed[k])
                    matched += 1
        self.assertEqual(matched, 3072)
        self.assertEqual(study["startsSHA256"], prior.ref.digest(prior.common.csv_bytes(rows)))
        self.assertEqual(
            prior.common.csv_bytes(list(prior.family(rows, trial.STUDY))), (dest / "family.csv").read_bytes()
        )
