"""Persistent training opponents at safety 50. Historical studies keep their original schedules."""
from blue import release
from hybrid import GROUPS
import red_open


def roster(deep, dm):
    """Return fresh (kit, policy) pairs for one Wilderness depth and fight mode.

    Include each distinct actor once. Red Open selected the unmodified Frontier
    policy for both deathmatch depths, so it adds an opponent only in escape.
    """
    pool = {name: release(name, deep, dm) for name in (*GROUPS, 'frontier')}
    specialist = red_open.policy(deep, dm)
    if specialist not in pool.values():
        pool['red_open'] = specialist
    return pool
