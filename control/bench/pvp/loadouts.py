"""Reproducible melee equipment, sampled independently of simulated combat."""
from random import Random


def kit(helm, cape, amulet, main, body, shield, legs, hands, boots, spare):
    slots = (0, 1, 2, 3, 4, 5, 7, 9, 10)
    items = (helm, cape, amulet, main, body, shield, legs, hands, boots)
    return dict(worn={str(s): v for s, v in zip(slots, items) if v}, spare=spare)


LOW = kit(1157, 1007, 1725, 1325, 1119, 1193, 1069, 0, 1061, 1311)
BIS = kit(1149, 1052, 1704, 4151, 3140, 1187, 4087, 1495, 4131, 4153)
POOLS = [
    [1157, 1159, 1161, 1163, 1149], [1007, 1052], [1725, 1731, 1704],
    [1325, 1329, 1331, 1333, 4151], [1119, 1121, 1123, 1127, 3140],
    [1193, 1197, 1199, 1201, 1187], [1069, 1071, 1073, 1079, 4087],
    [0, 1495], [1061, 4123, 4127, 4129, 4131], [1311, 1315, 1317, 1319, 4153],
]


def mixed(seed):
    rng = Random(seed)
    return kit(*(rng.choice(pool) for pool in POOLS))


# Whip + dragon dagger(p), completed Zamorak book. Keep steel as a legacy fixture.
CONTENDERS = {
    'monk': kit(0, 1007, 1725, 4151, 544, 3842, 542, 0, 1061, 1231),
    'hide': kit(1149, 1052, 1704, 4151, 2503, 3842, 2497, 1495, 4131, 1231),
    'mixed': kit(1149, 1052, 1704, 4151, 2503, 3842, 4087, 1495, 4131, 1231),
}

# Second capture's modal equipment plus its one visible weapon switch.
GOONDELF = dict(kit(4089, 2412, 1708, 4151, 2503, 3842, 2497, 778, 3105, 2415),
                tribrid=True, field=True, goondelf=True)

# Both Ancient book Arena seats keep the whip and switch to an Ancient staff.
ANCIENT_GOONDELF = dict(GOONDELF, spare=4675)

TRIBRID = dict(CONTENDERS['mixed'], worn={**CONTENDERS['mixed']['worn'], '1': 2414}, tribrid=True)
