"""Protocol 3. Extend the frozen launcher's matrix, never its on-disk simulator."""

from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

import numpy as np
import autonomous as a
import search_protocol as protocol
import training_lineup as lineup

# The first seven 39-column rows retain their original sequence meanings.
# Coordinate indices here with mechanics.ts.in. The two retired rows never vary.
ROWS = 25
WIDTH = 39
GROUPS = (
    lineup.ACTIVE,
    range(7, 11),
    range(11, 15),
    range(15, 17),
    range(17, 20),
    range(20, 23),
    range(23, 25),
)
TEMPLATE = Path(__file__).with_name("mechanics.ts.in").read_text()
SPEC = dict(
    protocol.WEAPONS,
    version=3,
    rows=ROWS,
    practice=3,
    controller=a.checkpoint_id(TEMPLATE),
)
original_stage = a.train.stage
original_weights = a.weights


def valid(weights):
    return (
        np.shape(weights) in ((7, WIDTH), (ROWS, WIDTH))
        and np.asarray(weights).dtype.kind in "fiu"
        and np.isfinite(weights).all()
    )


def expand(weights):
    if not valid(weights):
        raise ValueError("Invalid combat weights")
    if len(weights) == ROWS:
        return weights
    return weights + [[0.0] * WIDTH for _ in range(ROWS - 7)]


def begin(folder):
    # Old manifests, including a protocol 2 cycle between stages, are immutable.
    path = folder / "search.json"
    if path.exists() and a.read(path) == protocol.WEAPONS:
        return 2
    return 3 if protocol.begin(folder, SPEC) else 1


def practice(seed, held):
    name, one, two = protocol.practice(seed, held)
    # Rotate each pair across all seven nonempty subsets and both spellbooks.
    # Preserve the two seats and the champion/history assignments.
    block, pair = divmod(seed // 2, 8)
    mask = 1 + (pair + block) % 7
    for index, kit in enumerate((one, two)):
        pack = kit["pack"]
        pack[:] = [p for p in pack if p[0] not in lineup.WEAPONS]
        dagger = 1215 if (block // 7 + pair + index) % 2 else 1231
        for bit, weapon in enumerate((dagger, 4151, 4153)):
            if mask & (1 << bit):
                pack.append([weapon, 1])
        # Short Standard rune stacks make Snare available without Entangle.
        if not kit["ancient"] and (block + pair + index) % 2:
            pack[:] = [[i, 3 if i == 561 else n] for i, n in pack]
        if len(pack) > 28 or any(i == lineup.SWORD for i, _ in pack):
            raise ValueError("Invalid practice kit")
    return name, one, two


def population(history, seed, generation, rounds, center):
    """One control, four mirrored pairs. No new action has a preferred sign."""
    current = np.asarray(expand(history[-1]))
    parent = np.asarray(expand(center)) if center is not None else current
    rng = np.random.default_rng(seed)
    active = tuple(j for group in GROUPS for j in group)
    stalled = len(history) >= 3 and history[-1] == history[-2] == history[-3]
    scale = 0.04 * (1 - 0.55 * generation / rounds)
    pool = [a.seq.policy(current.tolist())]
    # The two focused pairs rotate independently of the prior winner.
    for source, group, rate in (
        (current, active, 0.5),
        (current, GROUPS[(seed // 4096 + generation) % len(GROUPS)], 1),
        (current, GROUPS[(seed // 4096 + generation + 3) % len(GROUPS)], 1),
        (parent, active, 1),
    ):
        delta = np.zeros_like(current, dtype=float)
        delta[list(group)] = rng.normal(size=(len(group), WIDTH)) * rate * scale
        if stalled and rate == 0.5:
            delta *= 2
        for sign in (1, -1):
            pool.append(a.seq.policy((source + sign * delta).tolist()))
    return pool


def stage(root, model):
    """Only the temporary simulation copies see the additional decisions."""
    engine = original_stage(root, model)
    lock = root / a.b.parity.LOCK
    for path in (lock, lock.parent / "prior"):
        (path / "mechanics.ts").write_text(TEMPLATE)
        a.b.bench.edit(
            path / "full-combat.ts",
            [
                (
                    "export function fullCombat(config: CombatConfig) {",
                    """import { mechanics } from './mechanics.js';
export function fullCombat(config: CombatConfig) {""",
                ),
                (
                    "if (config.weapons) gear?.setWeapons(config.weapons);",
                    """if (config.weapons) gear?.setWeapons(config.weapons);
    const joint = mechanics(config, config.weapons?.context?.sequence);
    if (joint && gear) {
        const originalPlan = gear.plan;
        gear.plan = (t,v,orders,calibrated,cooldown) => {
            const food = orders.primary && 'eat' in orders.primary;
            const revised = joint.plan(v,orders,Math.max(0,ready-t),selfLeft>0,t>=nextEat || food);
            const result = originalPlan(t,v,revised,calibrated,cooldown,joint);
            if (result.primary && 'eat' in result.primary) nextEat=t+3;
            else if (food && nextEat===t+3) nextEat=t;
            return result;
        };
    }""",
                ),
            ],
        )
        a.b.bench.edit(
            path / "loadout.ts",
            [
                (
                    "calibrated: boolean, cooldown = 0) {",
                    "calibrated: boolean, cooldown = 0, joint?) {",
                ),
                (
                    "if (weapons) orders = weaponOrders(weapons, v, orders, cooldown);",
                    """if (weapons) orders = weaponOrders(weapons, v, orders, cooldown);
        if (joint) orders = joint.special(v, orders);""",
                ),
                (
                    "value(id, style, threat) - value(current, style, threat);",
                    """value(id, style, threat) - value(current, style, threat)
                  + (joint?.armour(slot, id, current) ?? 0);""",
                ),
            ],
        )
    return engine


@contextmanager
def training():
    with patch.object(
        a, "weights", lambda model: expand(original_weights(model))
    ), patch.multiple(a.train, stage=stage, training_kits=practice):
        yield


def transfer_groups(rows):
    """Post-run diagnostics only. Reconstruct the actor's kit, never its actions."""
    kits = {}
    groups = {}
    p = a.b.parity
    for row in rows:
        seed, side = row["seed"], row["side"]
        key = (seed, side)
        if key not in kits:
            label, left, right = a.panel.held(seed, True)
            if label == "native":
                if row["panel"] == "duel":
                    pair = list(p.pair(seed))
                else:
                    games, _ = p.fixtures(row["panel"], row["cell"], seed, 1)
                    game = next(g["mixed"] for g in games if g["side"] == side)
                    pair = [game["defender"], game["attacker"]]
                for kit in pair:
                    lineup.clean(kit, seed)
            else:
                pair = [right, left] if side else [left, right]
            actor = pair[0]
            ids = {i for i, n in actor["pack"] if n > 0} | set(actor["worn"].values())
            whip = "Whip available" if 4151 in ids else "No whip"
            book = "Ancients" if actor["ancient"] else "Standard"
            maul = "Maul available" if 4153 in ids else "No maul"
            tags = [whip, whip + " / " + book, maul + " / " + book]
            if 4151 not in ids and ids & {1215, 1231}:
                tags.append("Dagger without whip / " + book)
            kits[key] = p.digest(pair), tags
        digest, tags = kits[key]
        if row["kit"] != digest:
            raise ValueError("Unmatched transfer kit")
        for tag in tags:
            groups.setdefault("Loadout / " + tag, []).append(row)
    return groups
