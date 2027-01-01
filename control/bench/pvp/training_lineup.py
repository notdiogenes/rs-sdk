"""Launcher-only kit rotation for the autonomous simulator and its Referee."""

from contextlib import contextmanager
from unittest.mock import patch

import autonomous as a

SWORD = 1305
WEAPONS = (1231, 4151, 4153)
ACTIVE = tuple(i for i, item in enumerate(a.seq.IDS[1:]) if item != SWORD)
SPEC = dict(
    version=1, weapons=list(WEAPONS), excluded=[SWORD], energy=[0, 25, 50, 75, 100]
)


def enabled(folder):
    # An in-flight cycle must use its original population and kit hashes to
    # completion. The new manifest precedes the very first simulator input.
    file = folder / "lineup.json"
    if file.exists():
        if a.read(file) != SPEC:
            raise ValueError("Changed weapon lineup")
    elif (folder / "round-01/inputs.json").exists():
        return False
    else:
        a.write(file, SPEC)
    return True


def clean(kit, seed):
    if kit is None:
        return
    pack = kit["pack"]
    worn = kit["worn"]
    removed = any(item == SWORD for item, _ in pack) or SWORD in worn.values()
    if not removed:
        return
    pack[:] = [pair for pair in pack if pair[0] != SWORD]
    for slot in list(worn):
        if worn[slot] == SWORD:
            del worn[slot]
    # Preserve a melee option in the reconstructed sword-and-staff kit.
    if not (set(worn.values()) | {i for i, _ in pack}) & {*WEAPONS, 1215, 1333}:
        pack.append([WEAPONS[(seed // 8) % 2], 1])


def filtered(triple, seed):
    for kit in triple[1:]:
        clean(kit, seed)
    return triple


def practice(seed, held):
    # Each 16-seed block includes both opponent assignments for every
    # omission. Keep the full lineup on the other ten starts.
    name, one, two = filtered(a.seq.first.prior.competing(seed, True), seed)
    pair = (seed // 2) % 8
    for kit in (one, two):
        a.seq.first.add_maul(kit)
        if pair < len(WEAPONS):
            kit["pack"] = [x for x in kit["pack"] if x[0] != WEAPONS[pair]]
        if pair in (0, 2, 4, 6):
            kit["strata"] = dict(energy=SPEC["energy"][(seed // 4) % 5])
    return name, one, two


@contextmanager
def lineup():
    held = a.panel.held
    prior = a.panel.prior
    outfits = prior.outfits
    native = a.b.prev.prev
    original = native._original_expand

    def expand(*args, **kwargs):
        games = original(*args, **kwargs)
        for game in games:
            match = game.get("mixed", game)
            for side in ("defender", "attacker"):
                kit = match[side]
                if match["meta"]["loadout"] == "native":
                    clean(kit, game["seed"])
                if SWORD in kit["worn"].values() or any(
                    i == SWORD for i, _ in kit["pack"]
                ):
                    raise ValueError("Excluded weapon in simulation")
        return games

    with patch.object(a.train, "training_kits", practice), patch.object(
        a.panel, "held", lambda s, h: filtered(held(s, h), s)
    ), patch.object(
        prior, "outfits", lambda s, h: filtered(outfits(s, h), s)
    ), patch.object(
        native, "_original_expand", expand
    ):
        yield


def focus(pool, history, cycle, generation, rounds, parent):
    # Preserve checkpoint dimensions, including both unused sword rows.
    # One pair varies a single option, one takes half steps, the others
    # explore jointly. No option gets a fixed advantage or action bonus.
    selected = ACTIVE[(cycle * rounds + generation) % len(ACTIVE)]
    for j in range(1, len(pool)):
        center = parent if j >= 7 and parent is not None else history[-1]
        weights = a.weights(pool[j])
        for row, base in enumerate(center):
            if row not in ACTIVE or (j in (5, 6) and row != selected):
                weights[row] = base[:]
            elif j in (3, 4):
                weights[row] = [
                    (x + y) / 2 for x, y in zip(weights[row], base, strict=True)
                ]
    return pool
