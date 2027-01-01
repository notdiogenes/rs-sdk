import gzip
import json
import os
from pathlib import Path
import tempfile
from unittest import TestCase, skipUnless
from unittest.mock import patch
import progress
import research as r

w, a = r.w, r.a


class Research(TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.source = self.home / "wilderness"
        self.root = self.home / "research/study-995"
        self.plan = dict(r.PLAN, number=995, generations=1, openings=16)
        self.parent = w.initial(self.home)
        key = a.checkpoint_id(self.parent)
        self.state = dict(
            source=w.version(),
            champion=self.parent,
            origin=self.parent,
            initial=key,
            digest=key,
            next=0,
        )
        a.write(self.source / "state.json", self.state)

    def test_projections(self):
        variants = r.population(self.parent, 3350002048, 0, 8)
        self.assertEqual(len(variants), 21)
        for label, p in list(variants.items())[1:]:
            group, fields = label.split("/")
            expected = set(fields.split("+"))
            self.assertEqual({k for k in p if p[k] != self.parent[k]}, expected)
            for key in expected:
                self.assertEqual(p[key], variants[group + "/" + key][key])
        self.assertEqual(self.parent, w.initial(self.home))

    def test_fresh_seeds(self):
        training, *rest = r.schedule(r.PLAN)
        seeds = [
            s
            for design in training + rest
            for _, _, start, n in design
            for s in range(start, start + n)
        ]
        self.assertEqual(len(seeds), 1280)
        self.assertEqual(len(set(seeds)), 1280)
        self.assertGreater(min(seeds), w.BASE + 24000 * w.STRIDE)
        self.assertLess(max(seeds), r.schedule(dict(r.PLAN, number=2))[0][0][0][2])

    def test_audit_and_contrasts(self):
        folder = self.source / "cycle-000000"
        a.write(folder / "summary.json", dict(cycle=0, outcome="screened-out"))
        stage = folder / "validation"
        a.write(stage / "inputs.json", {})
        rows = [
            dict(
                seed=s,
                side=d,
                rival=k,
                trial=i,
                level=22,
                kit="a",
                opening=[],
                loadout="b",
                end="death" if i else "win",
                intent=[1, 0, 0],
                changes=0,
                returns=0,
            )
            for s in (0, 1)
            for d in (0, 1)
            for k in (2, 3, 4)
            for i in (0, 1)
        ]
        path = stage / "batch.json.gz"
        path.write_bytes(gzip.compress(json.dumps(rows).encode()))
        w.finish(stage, dict(games=len(rows), winner=None, scores=w.board(rows, 2)))
        screen = r.audit(self.source)[0]["screen"][0]
        self.assertEqual(set(screen["failed"]), {"margin", "kit", "rival", "level"})
        name = "combat+/combat+intent"
        delta = r.contrasts(rows, ["combat+/combat", name], [2, 3, 4])[name]
        self.assertEqual(delta["points"], -2400)
        self.assertEqual(delta["worse"], 2)
        path.write_bytes(b"broken")
        with self.assertRaises(ValueError):
            r.audit(self.source)

    def test_pause_resume_and_review(self):
        def run(stopped):
            r.run(self.root, self.source, self.plan, 1, 8, lambda: stopped)
            return a.read(self.root / "review.json")

        self.assertEqual(run(True)["phase"], "paused")
        with (
            patch.object(w, "play", return_value=[]),
            patch.object(w, "finish"),
            patch.object(r, "contrasts", return_value={}),
            patch.object(w, "qualify") as referee,
        ):
            final = run(False)
            self.assertEqual(final["phase"], "review")
            self.assertEqual(final["outcome"], "screened-out")
            self.assertEqual(final["size"], 4)
            self.assertEqual(final, run(False))
            referee.assert_not_called()
        self.assertEqual(a.read(self.source / "state.json"), self.state)
        self.assertEqual(
            progress.research_snapshot(self.root.parent, 0)["phase"], "review"
        )

    @skipUnless(os.environ.get("PVP_RESEARCH_SMOKE"), "requires built simulator")
    def test_live_practice(self):
        # Use non-study seeds. Verify compact transport against the ordinary worker.
        parent = self.parent
        with r.runner.Scheduler(1) as scheduler:
            for j in range(2):
                seed = 3353000000 + 64 * j
                pool = list(r.population(parent, seed, j, 8).values())
                design = [("wilderness", "escape30", seed, 1)]
                pairs = [(k, m) for k in range(21) for m in (21, 22)]
                models = pool + [parent, pool[1]]
                with patch.object(a, "simulate", scheduler.simulate):
                    rows = w.play(
                        self.home / f"round-{j + 1:02d}",
                        design,
                        models,
                        pairs,
                        1,
                        lambda: False,
                    )
                self.assertEqual(len(rows), 84)
                self.assertEqual(
                    len(
                        r.contrasts(
                            rows, list(r.population(parent, seed, j, 8)), (21, 22)
                        )
                    ),
                    8,
                )
                control = w.play(
                    self.home / f"control-{j}", design, models, pairs, 1, lambda: False
                )
                self.assertEqual(a.checkpoint_id(rows), a.checkpoint_id(control))
                parent = pool[3]

    def test_paired_transfer_report(self):
        plan = dict(self.plan, preset="combat-transfer", generations=2)
        observed = []

        def play(folder, design, pool, pairs, workers, stop, *, held=False):
            observed.append((folder.name, design, pool, held))
            return [
                dict(
                    seed=seed,
                    side=side,
                    rival=k,
                    trial=i,
                    level=int(cell[-2:]),
                    kit="native" if held else "competing",
                    opening=[],
                    loadout="fixture",
                    end="win"
                    if folder.name != "validation"
                    and ((i == 1 and not held) or (i == 2 and held))
                    else "death",
                    intent=[1, 0, 0],
                    changes=0,
                    returns=0,
                    ticks=1,
                )
                for _, cell, start, count in design
                for seed in range(start, start + count)
                for side in (0, 1)
                for i, k in pairs
            ]

        with patch.object(w, "play", side_effect=play), patch.object(w, "finish"):
            r.run(self.root, self.source, plan, 1, 4, lambda: False)
        final = a.read(self.root / "review.json")
        self.assertEqual(final["phase"], "review")
        self.assertEqual(observed[0][1:3], observed[1][1:3])
        self.assertEqual([x[3] for x in observed], [False, True, True])
        self.assertEqual(final["rounds"][0]["panel"], "practice")
        result = final["rounds"][1]["transfer"]
        self.assertEqual(result["practiceWinner"], 1)
        self.assertEqual(result["diverseWinner"], 2)
        self.assertFalse(result["sameWinner"])
        self.assertEqual(len(result["practiceDeltas"]), 9)
        self.assertEqual(a.read(self.source / "state.json"), self.state)

    def test_benchmark_resumes_and_checks_receipts(self):
        plan = dict(self.plan, preset="benchmark", generations=4)
        with (
            patch.object(r.runner, "capacity", return_value=8),
            patch.object(
                r.runner, "trial", return_value=dict(digest="same", fights=2304)
            ) as trial,
        ):
            r.run(self.root, self.source, plan, 8, 4, lambda: trial.call_count == 1)
            self.assertEqual(a.read(self.root / "review.json")["phase"], "paused")
            r.run(self.root, self.source, plan, 8, 4, lambda: False)
            self.assertEqual(
                [c.args[0] for c in trial.call_args_list], [(3, 1, 8)] * 3 + [(8, 1, 8)]
            )
            self.assertTrue(all(c.args[1] == self.parent for c in trial.call_args_list))
            self.assertEqual(
                a.read(self.root / "review.json")["outcome"], "benchmarked"
            )
            self.assertEqual(a.read(self.source / "state.json"), self.state)
            trial.side_effect = [dict(digest="first"), dict(digest="different")]
            with self.assertRaisesRegex(ValueError, "replay mismatch"):
                r.run(
                    self.root.parent / "study-996",
                    self.source,
                    dict(plan, number=996),
                    8,
                    4,
                    lambda: False,
                )

    def test_chain_choices(self):
        def board(points):
            return [dict(points=x, outcomes={}) for x in points]

        x = board([0, 90, -500, 80, 40])
        y = board([0, -300, 120, 25, 40])
        self.assertEqual([r.chain_choice(k, x, y) for k in r.RULES], [1, 2, 3, 4])
        self.assertEqual(r.chain_choice("both", x[:3], y[:3]), 0)

    def test_chains_matched_resume_and_checkpoint_map(self):
        plan = dict(self.plan, preset="combat-chains", generations=2)
        seen = []

        def play(folder, design, pool, pairs, workers, stop, *, held=False):
            seen.append((folder.name, design, pool, held))

            def end(i, s):
                if folder.name == "validation":
                    return "death"
                if held:
                    return "win" if i == 2 or (i == 3 and s % 2 == 0) else "death"
                return "win" if i == 1 or (i == 3 and s % 2 == 0) else "death"

            return [
                dict(
                    seed=seed,
                    side=side,
                    rival=k,
                    trial=i,
                    level=int(cell[-2:]),
                    kit="native" if held else "competing",
                    opening=[],
                    loadout="fixture",
                    end=end(i, seed),
                    intent=[1, 0, 0],
                    changes=0,
                    returns=0,
                    ticks=1,
                )
                for _, cell, start, count in design
                for seed in range(start, start + count)
                for side in (0, 1)
                for i, k in pairs
            ]

        with (
            patch.object(w, "play", side_effect=play),
            patch.object(w, "finish"),
            patch.object(w, "qualify") as ref,
        ):
            r.run(self.root, self.source, plan, 1, 4, lambda: len(seen) == 1)
            self.assertEqual(a.read(self.root / "review.json")["phase"], "paused")
            seen.clear()
            r.run(self.root, self.source, plan, 1, 4, lambda: False)
            ref.assert_not_called()
        final = a.read(self.root / "review.json")
        self.assertEqual(len(final["branches"]), 2)
        self.assertEqual(
            [d["winner"] for d in final["branches"][0].values()], [1, 2, 1, 3]
        )
        self.assertEqual(len(final["rounds"]), 8)
        for a1, b1 in zip(seen[:-1:2], seen[1:-1:2]):
            self.assertEqual(a1[1:3], b1[1:3])
            self.assertEqual([a1[3], b1[3]], [False, True])
        self.assertEqual(len(final["validation"]["checkpoints"]), 4)
        self.assertEqual(
            [c["index"] for c in final["validation"]["checkpoints"]], [1, 2, 1, 3]
        )
        self.assertEqual(a.read(self.source / "state.json"), self.state)
