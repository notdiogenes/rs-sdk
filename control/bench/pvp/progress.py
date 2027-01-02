"""Read an autonomous search without importing or locking the trainer."""

import argparse
import gzip
import json
from pathlib import Path
import time

SHORT_WINDOW = 60
WINDOW = 300
VENUES = ("arena", "duel", "wilderness")
ROOT = Path("runs/autonomous")


def load(path):
    try:
        return json.loads(path.read_bytes())
    except FileNotFoundError:
        return None


def count(stage, result, now):
    cutoff = now - WINDOW
    # Each worker atomically publishes one gzip array. A committed result
    # replaces these counts. Never sum overlapping Referee comparison groups.
    if result is None:
        total = 0
    elif stage.name == "referee" and "fights" in result:
        total = result["fights"]
    elif stage.name == "validation" and "games" not in result:
        total = sum(score["games"] for score in result["scores"])
    else:
        total = result["games"]

    recent = minute = 0
    if result is None or (stage / "result.json").stat().st_mtime >= cutoff:
        for batch in stage.glob("*.json.gz"):
            saved = batch.stat().st_mtime
            fresh = saved >= cutoff
            if fresh or result is None:
                with gzip.open(batch) as f:
                    size = len(json.load(f))
                if result is None:
                    total += size
                if fresh:
                    recent += size
                if saved >= now - SHORT_WINDOW:
                    minute += size
    return total, recent, minute


def compare(base, candidate, games):
    return dict(
        games=games,
        baseline=base,
        candidate=candidate,
        baseline_pct=100 * base / games,
        candidate_pct=100 * candidate / games,
        delta_pp=100 * (candidate - base) / games,
    )


def validation(data):
    scores = data["scores"]
    base, champion = scores[:2]

    # Include the standing champion even when every challenger screens out.
    def rates(other):
        games = base["games"]
        if games != other["games"] or games % len(VENUES):
            raise ValueError("Unequal validation coverage")
        return {
            "combat": compare(base["wins"], other["wins"], games),
            **{
                v: compare(base["byVenue"][v], other["byVenue"][v], games // 3)
                for v in VENUES
            },
        }

    winner = data["winner"]
    return dict(
        champion=rates(champion),
        selected=rates(scores[winner]) if winner is not None else None,
    )


def referee(data):
    rates = {}
    opponents = {}
    names = data.get("opponents", [])
    for key in ("combat", *VENUES, "direct", *("against/" + n for n in names)):
        row = data["comparison"][key]
        a, b = row["incumbent"], row["challenger"]
        if a["starts"] != b["starts"]:
            raise ValueError("Unequal Referee coverage")
        row = compare(a["success"], b["success"], a["starts"])
        if key.startswith("against/"):
            opponents[key[8:]] = row
        else:
            rates[key] = row
    return dict(
        candidate=data["candidate"],
        rates=rates,
        checks=data["checks"],
        opponents=opponents,
        diagnostics={
            k: dict(
                ci=r.get("success", {}).get("interval975"),
                timeouts=[
                    r[side].get("timeout") for side in ("incumbent", "challenger")
                ],
                wins=[r[side]["success"] for side in ("incumbent", "challenger")],
                starts=r["challenger"]["starts"],
                observations={
                    key: [r[side][key] for side in ("incumbent", "challenger")]
                    for key in ("underStarts", "snareStarts", "weaponChanges")
                    if key in r["incumbent"] and key in r["challenger"]
                },
            )
            for k, r in data["comparison"].items()
            if k.startswith("Loadout / ")
            or k
            in (
                "combat",
                "duel",
                "arena",
                "wilderness",
                "competing",
                "unseen",
                "reconstructed",
                "native",
                "direct",
            )
        },
    )


def population_status(root, status, state):
    number = status.get("cycle", state.get("next"))
    if number is None:
        return None
    cycle = root / f"cycle-{number:06d}"
    plan = load(cycle / "population.json")
    if not plan:
        return None
    sources = [entry["cycle"] for entry in plan["parents"]]
    generation = status.get("generation") if status["phase"] == "self-play" else None
    selected = completed = 0
    if sources:
        for i in range(1, plan["rounds"] + 1):
            result = load(cycle / f"round-{i:02d}" / "result.json")
            if result:
                completed += 1
                selected += result["selected"] in (7, 8)
    return dict(
        cycle=number,
        sources=sources,
        active=(
            sources[(generation - 1) % len(sources)] if generation and sources else None
        ),
        wins=selected,
        generations=completed,
    )


def snapshot(root, now):
    status = load(root / "status.json") or {"phase": "No run yet"}
    state = load(root / "state.json") or {}
    counts = {"self-play": 0, "validation": 0, "referee": 0}
    outcomes = {"screened-out": 0, "rejected": 0, "breakthrough": 0}
    recent = minute = 0
    history = []
    latest_val = latest_ref = last = None
    for cycle in sorted(root.glob("cycle-[0-9]*")):
        number = int(cycle.name.split("-")[1])
        summary = load(cycle / "summary.json")
        if summary:
            outcome = summary["outcome"]
            outcomes[outcome] += 1
            last = dict(cycle=number, outcome=outcome)
            if outcome == "breakthrough":
                history.append(dict(cycle=number, candidate=summary["candidate"]))
        for stage in cycle.iterdir():
            kind = "self-play" if stage.name.startswith("round-") else stage.name
            if kind not in counts or not stage.is_dir():
                continue
            result = load(stage / "result.json")
            total, new, last_minute = count(stage, result, now)
            counts[kind] += total
            recent += new
            minute += last_minute
            if result and kind == "validation":
                latest_val = dict(cycle=number, **validation(result))
            if result and kind == "referee":
                latest_ref = dict(cycle=number, **referee(result))

    return dict(
        status=status,
        rounds=state.get("rounds"),
        champion=state.get("digest"),
        population=population_status(root, status, state),
        referee_plan=(
            load(root / f"cycle-{state['next']:06d}/referee-plan.json")
            if "next" in state
            else None
        ),
        stop_requested=(root / "STOP").exists(),
        fights=sum(counts.values()),
        stages=counts,
        cycles=sum(outcomes.values()),
        outcomes=outcomes,
        last=last,
        fps_60s=minute / SHORT_WINDOW,
        fps=recent / WINDOW,
        window_seconds=WINDOW,
        validation=latest_val,
        referee=latest_ref,
        breakthroughs=history,
    )


def pursuit_snapshot(root, now):
    """Keep pursuit data separate. Never label a specialist as a breakthrough."""
    state = load(root / "state.json")
    if not state:
        return None
    total = minute = recent = 0
    generation = last = comparison = evaluation = None
    for folder in sorted(root.glob("cycle-[0-9]*")):
        n = int(folder.name.split("-")[1])
        summary = load(folder / "summary.json")
        if summary:
            last = dict(cycle=n, outcome=summary["outcome"])
        for stage in sorted(folder.iterdir()):
            kind = stage.name
            if not (
                kind.startswith("round-") or kind in ("validation", "matched", "runner")
            ):
                continue
            result = load(stage / "result.json")
            saved, window, short = count(stage, result, now)
            total += saved
            recent += window
            minute += short
            if not result or kind in ("matched", "runner"):
                continue
            scores = result["scores"]
            if kind == "validation":
                screen = summary or load(folder / "screen.json")
                selected = screen and screen["selected"]
                comparison = dict(
                    cycle=n,
                    baseline=scores[0],
                    candidate=scores[selected] if selected is not None else None,
                )
            if kind.startswith("round-"):
                winner = max(scores, key=lambda r: (r["kos"], -r["timeouts"]))
                generation = dict(cycle=n, number=int(kind[-2:]), winner=winner)
        verdict = load(folder / "qualification.json")
        if verdict:
            evaluation = dict(
                cycle=n,
                passed=verdict["passed"],
                checks={k: v["checks"] for k, v in verdict["reports"].items()},
                matched=verdict["matched"][:2],
                runner=verdict["runner"][:2],
            )
    return dict(
        status=load(root / "status.json") or dict(phase="starting"),
        fights=total,
        fps=recent / WINDOW,
        fps_60s=minute / SHORT_WINDOW,
        stop_requested=(root / "STOP").exists(),
        cycles=state["next"],
        retained=state["retained"],
        last=last,
        generation=generation,
        validation=comparison,
        referee=evaluation,
    )


def cpu():
    with open("/proc/stat") as f:
        ticks = list(map(int, f.readline().split()[1:9]))
    return sum(ticks), ticks[3] + ticks[4]


def system_usage(before, after, meminfo):
    total, idle = (b - a for a, b in zip(before, after))
    mem = {
        line.split(":")[0]: int(line.split()[1])
        for line in meminfo.splitlines()
        if line.startswith(("MemTotal:", "MemAvailable:"))
    }
    used = mem["MemTotal"] - mem["MemAvailable"]
    return dict(
        cpu_pct=100 * (total - idle) / total if total > 0 else None,
        ram_pct=100 * used / mem["MemTotal"],
        used_gib=used / 2**20,
        total_gib=mem["MemTotal"] / 2**20,
    )


def table(title, rates, label):
    print(f"\n{title}")
    print(
        f"{'Win rate':15} {'Patched v16.5':>14} {label:>14} {'Change':>11} {'Starts/arm':>11}"
    )
    for key, row in rates.items():
        games = row["games"]
        a, b = (row[k] / games for k in ("baseline", "candidate"))
        name = {"combat": "All combat", "direct": "Head-to-head"}.get(
            key, key.title() if key in VENUES else key
        )
        print(f"{name:15} {a:14.2%} {b:14.2%} {row['delta_pp']:+8.2f} pp {games:11,}")


def display(data, full):
    status = data["status"]
    fields = [status["phase"]]
    if "cycle" in status:
        fields.append(f"cycle {status['cycle']}")
    if "generation" in status:
        fields.append(f"generation {status['generation']}/{data['rounds']}")
    if status.get("extension"):
        missing = ", ".join(k for k, pair in status["decisions"].items() if 0 in pair)
        fields.append(
            f"extra starts {status['extension']} · missing selections in {missing}"
        )
    if data["stop_requested"] and status["phase"] != "paused":
        fields.append("stop requested")
    if "updated" in status:
        fields.append(status["updated"][:19] + "Z")
    print("PvP training  |  " + "  |  ".join(fields))
    if status.get("error"):
        print(status["error"])
    counts = data["stages"]
    print(
        f"Fights saved  {data['fights']:,}  |  {data['fps_60s']:.2f} fights/s over 60s"
        f"  |  {data['fps']:.2f} fights/s over 5 min"
    )
    print("              " + "  ·  ".join(f"{v:,} {k}" for k, v in counts.items()))
    print(
        f"Cycles done   {data['cycles']:,}  |  "
        + "  ·  ".join(f"{k} {v}" for k, v in data["outcomes"].items())
    )
    hunt = data.get("pursuit")
    if hunt:
        print(
            f"Pursuit research  {hunt['status']['phase']} · {hunt['cycles']} cycles · {hunt['fights']:,} fights · {hunt['retained']} retained"
        )
    plan = data.get("referee_plan")
    if plan:
        print(
            f"Referee plan  {len(plan['opponents'])} opponents · {plan['direct']} direct starts per model"
        )
    pop = data["population"]
    if pop:
        n = len(pop["sources"])
        label = (
            f"{n} parent" + ("s" if n != 1 else "")
            if n
            else "waiting for a validation winner"
        )
        if pop["active"] is not None:
            label += f"  ·  parent cycle {pop['active']}"
        if pop["generations"]:
            label += f"  ·  variants won {pop['wins']}/{pop['generations']} generations"
        print(f"Near misses   {label}")
    if data["last"]:
        print("Last result   cycle {cycle}  ·  {outcome}".format(**data["last"]))
    host = data["host"]
    if host:
        pct = host["cpu_pct"]
        busy = "n/a" if pct is None else f"{pct:.1f}%"
        print(
            f"VPS usage     CPU {busy}  |  RAM {host['ram_pct']:.1f}% "
            f"({host['used_gib']:.1f} / {host['total_gib']:.1f} GiB)"
        )
    else:
        print("VPS usage     unavailable")

    val = data["validation"]
    if val:
        title = f"Validation · cycle {val['cycle']} · matched starts"
        table(title, val["champion"], "Champion")
        if val["selected"]:
            table(title, val["selected"], "Selected")
    else:
        print("\nValidation pending")
    ref = data["referee"]
    if ref:
        table(
            f"Referee · cycle {ref['cycle']} · {ref['candidate'][:12]}",
            ref["rates"],
            "Challenger",
        )
        if ref.get("opponents"):
            table("Matched opponents", ref["opponents"], "Challenger")
        checks = ref["checks"]
        print(f"Checks passed {sum(checks.values())}/{len(checks)}")
        for passed, label in [(True, "Passed"), (False, "Failed")]:
            print(label, ", ".join(k for k, v in checks.items() if v == passed) or "—")
    else:
        print("No Referee result yet")

    history = data["breakthroughs"]
    print(f"\nBreakthroughs  {len(history)}")
    if len(history) > 5 and not full:
        print("Latest five shown. Use --history for all.")
    for item in history if full else history[-5:]:
        print(f"  cycle {item['cycle']}  {item['candidate'][:12]}")


def telemetry(folder, status, now):
    phase = status["phase"]
    stage = {
        "self-play": "round",
        "search": "round",
        "validation": "validation",
        "referee": "referee",
        "pursuit referee": "matched",
    }.get(phase)
    if stage is None:
        return None
    if stage == "round":
        stage = f"round-{status['generation']:02d}"
    if stage == "matched" and (folder / "matched/result.json").exists():
        stage = "runner"
    path = folder / stage
    manifest = load(path / "inputs.json")
    if not manifest:
        return None
    times = [f.stat().st_mtime for f in path.glob("*.json.gz")]
    total = len(manifest["blocks"])
    started = (path / "inputs.json").stat().st_mtime
    # Suppress estimates on resume and for unequal Referee batch sizes.
    eta = None
    if (
        len(times) >= 2
        and min(times) > started
        and "referee" not in phase
        and len(times) < total
    ):
        eta = round((max(times) - started) * (total - len(times)) / len(times))
    return dict(
        stage=stage,
        batches=len(times),
        total=total,
        age=round(max(0, now - max(times))) if times else None,
        eta=eta,
    )


def wilderness_snapshot(root, now):
    state = load(root / "state.json")
    status = load(root / "status.json")
    if not state and not status:
        return None
    state = state or {}
    history = []
    recent = minute = fights = retained = 0
    latest = referee_result = validation_result = None
    for cycle in sorted(root.glob("cycle-[0-9]*")):
        n = int(cycle.name.split("-")[1])
        summary = load(cycle / "summary.json")
        if summary:
            retained += int(summary["outcome"] == "retained")
            history.append(summary)
        for stage in sorted(cycle.iterdir()):
            if not (
                stage.name.startswith("round-")
                or stage.name in ("validation", "referee")
            ):
                continue
            result = load(stage / "result.json")
            total, new, last = count(stage, result, now)
            fights += total
            recent += new
            minute += last
            if not result:
                continue
            if stage.name == "referee":
                referee_result = dict(
                    cycle=n,
                    **{
                        k: result[k]
                        for k in ("checks", "baseline", "candidate", "lower", "fights")
                    },
                )
            elif stage.name == "validation":
                validation_result = dict(cycle=n, winner=result["winner"], games=total)
            else:
                latest = dict(
                    cycle=n,
                    generation=int(stage.name[-2:]),
                    **result["scores"][result["winner"]],
                )
    return dict(
        status=status or dict(phase="starting", cycle=state["next"]),
        cycles=len(history),
        retained=retained,
        history=history[-30:],
        champion=state.get("digest"),
        latest=latest,
        referee=referee_result,
        validation=validation_result,
        fights=fights,
        fps_60s=minute / SHORT_WINDOW,
        fps=recent / WINDOW,
        stop_requested=(root / "STOP").exists()
        or (root.parent / "rotation.stop").exists(),
    )


def research_snapshot(root, now):
    reports = sorted(root.glob("study-???/review.json"))
    if not reports:
        return None
    items = load(root / "queue.json") or []
    paths = {p.parent.name: p for p in reports}
    active = [
        i["number"]
        for i in items
        if i["status"] == "running" and f"study-{i['number']:03d}" in paths
    ]
    if not active:
        return study_snapshot(root, reports[-1], now)
    pool = load(root / "pool.json") or {}
    counts = pool.get("active", {}) if now - pool.get("updated", 0) < 30 else {}
    studies = [study_snapshot(root, paths[f"study-{n:03d}"], now) for n in active]
    first = studies[0]
    if counts:
        first["pool"] = dict(
            limit=pool["limit"],
            active=counts,
            tps=pool.get("tps"),
            fps=pool.get("fps", sum(s["fps"] for s in studies)),
            window=pool.get("window", WINDOW),
            probe=pool.get("probe"),
            ticks=pool.get("ticks"),
            fights=pool.get("fights"),
            studies={
                str(n): dict(
                    phase=s["phase"],
                    fights=s["fights"],
                    generation=s.get("generation"),
                    stage=s.get("stage"),
                    equipment=s.get("equipment"),
                )
                for n, s in zip(active, studies)
            },
        )
    return first


def study_snapshot(root, path, now):
    data = load(path)
    total = recent = 0
    phases = {
        key: dict(saved=0, goal=None) for key in ("practice", "validation", "referee")
    }
    for stage in path.parent.iterdir():
        if not stage.is_dir():
            continue
        if stage.name in ("validation", "referee") or stage.name.startswith(("round-", "validation-", "referee-")):
            games, fresh, _ = count(stage, load(stage / "result.json"), now)
            total += games
            recent += fresh
            key = "practice" if stage.name.startswith("round-") else stage.name.split("-")[0]
            row = phases[key]
            row["saved"] += games
            manifest = load(stage / "inputs.json")
            if manifest:
                # Study 001 plays both seats against every rival. Validation
                # includes only distinct winners, so use the actual roster.
                seeds = sum(block[3] for block in manifest["blocks"])
                actors = len(manifest["actors"])
                if key == "practice":
                    row["goal"] = (
                        2 * seeds * (actors - 2) * 2 * data["plan"]["generations"]
                    )
                elif key == "validation":
                    row["goal"] = 2 * seeds * (actors - 3) * 3
                else:
                    # 384 matched seeds x 12 fights plus 256 direct x 4.
                    row["goal"] = 5632
    if data.get("plan", {}).get("preset") in ("architecture", "learning", "continuation", "rewards", "engagement", "monolith", "overnight", "steps", "jumps", "rivals", "longer", "protection", "diversity", "confirmation"):
        for key, goal in data["goals"].items():
            phases[key]["goal"] = goal
    if "panelLimit" in data:
        # Identical branches reuse panels, so the final fight count is adaptive.
        row = phases["practice"]
        row["goal"] = row["saved"] if data.get("practiceComplete") else None
    data.update(
        phases=phases,
        fights=total,
        fps=recent / WINDOW,
        stop_requested=(root / "STOP").exists(),
    )
    return data


def main():
    parser = argparse.ArgumentParser(prog="rs-pvp progress", description=__doc__)
    parser.add_argument("--json", action="store_true", help="print a JSON snapshot")
    parser.add_argument(
        "--history", action="store_true", help="show every breakthrough"
    )
    args = parser.parse_args()
    try:
        now = time.time()
        data = snapshot(ROOT, now)
        data["pursuit"] = pursuit_snapshot(ROOT.parent / "pursuit", now)
        data["wilderness"] = wilderness_snapshot(ROOT.parent / "wilderness", now)
        data["research"] = research_snapshot(ROOT.parent / "research", now)
        data["rotation"] = load(ROOT.parent / "rotation.json")
        for task, report in (
            ("autonomous", data),
            ("pursuit", data["pursuit"]),
            ("wilderness", data["wilderness"]),
        ):
            if report and (n := report["status"].get("cycle")) is not None:
                folder = ROOT.parent / task / f"cycle-{n:06d}"
                report["lineup"] = load(folder / "lineup.json")
                report["protocol"] = load(folder / "search.json")
                report["batch"] = telemetry(folder, report["status"], now)
                batch = report["batch"]
                if (
                    task == "wilderness"
                    and batch
                    and batch["stage"].startswith("round-")
                ):
                    batch["optimized"] = (
                        folder / batch["stage"] / "practice-optimized"
                    ).is_file()
                record = load(folder.parent / "running.json")
                if record:
                    try:
                        process_args = (
                            (Path("/proc") / str(int(record["pid"])) / "cmdline")
                            .read_bytes()
                            .split(b"\0")
                        )
                        launcher = (
                            b"wilderness.py"
                            if task == "wilderness"
                            else (
                                b"rs-pvp-pursuit.py"
                                if task == "pursuit"
                                else b"rs-pvp-near-misses.py"
                            )
                        )
                        if b"run" in process_args and any(
                            x.endswith(launcher) for x in process_args
                        ):
                            report["running"] = record["revision"]
                    except OSError:
                        pass
    except (OSError, ValueError, KeyError, EOFError) as exc:
        parser.error(f"Cannot read training results ({exc})")
    try:
        before = cpu()
        time.sleep(0.25)
        data["host"] = system_usage(before, cpu(), Path("/proc/meminfo").read_text())
    except (OSError, KeyError, ValueError, IndexError):
        data["host"] = None
    if args.json:
        print(json.dumps(data, indent=2))
    else:
        if wild := data["wilderness"]:
            status = wild["status"]
            print(
                f"Wilderness · {status['phase']} · cycle {status.get('cycle')} · "
                f"{wild['fights']:,} saved fights · {wild['fps_60s']:.2f} fights/s over 60s · "
                f"{wild['fps']:.2f} fights/s over 5 min"
            )
            if status.get("error"):
                print(status["error"])
            if args.history:
                print(json.dumps(wild["history"], indent=2))
        else:
            display(data, args.history)


if __name__ == "__main__":
    main()
