"""Offline cases for the isolated Rellekka probe. No engine, save or logs needed."""
import unittest
from viking_guard import ROUTE, verify_guard


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fixture(misses=2):
    def frame(tick, x=2637, z=3672):
        return dict(tick=tick, player=dict(x=x, z=z, plane=0, hp=65, inCombat=False))

    client, engine = [], []
    for n in range(1, misses + 2):
        tick = 40 * n
        client.append(dict(name='interactLoc', kind='action', outcome='dispatched', option='Steal-from',
                           parameters=dict(locId=4277, x=2638, z=3672, optionIndex=2), before=frame(tick)))
        hunt = dict(name='heroes-meal-engine', event='viking-pull', tick=tick + 100, attempt=n,
                    fish=[0, 0, 0], expired=n > 1)
        if n == 1:
            hunt['guard'] = 101
        engine.append(hunt)
        if n > misses:
            break
        role, npc = ('guard', 1317) if n % 2 else ('owner', 1315)
        engine.append(dict(name='heroes-meal-engine', event='viking-caught', attempt=n, tick=tick + 100,
                           injected=n == 1, guard=100 + n, role=role, npc=npc))
        client.extend([
            dict(name='food-stall-retreat', source=ROUTE, itemId=377, state=frame(tick + 4)),
            dict(name='quest-travel', outcome='complete', before=frame(tick + 4), after=frame(tick + 16, 2630, 3691),
                 destination=dict(x=2629, z=3692, level=0, tolerance=1)),
            dict(name='quest-travel', outcome='complete', before=frame(tick + 26, 2629, 3692), after=frame(tick + 39),
                 destination=dict(x=2637, z=3672, level=0, tolerance=0)),
        ])
    client.append(dict(name='food-theft', source=ROUTE, itemId=377, acquired=1,
                       before=frame(tick), after=frame(tick + 4)))
    engine.extend(dict(name='heroes-meal-engine', event='stall-roll', tick=tick + 101, loc=4277,
                       raw=377, bound=bound, selected=0) for bound in (20, 6))
    return client + engine


def rows(events, label):
    return [e for e in events if e.get('event', e['name']) == label]


class VikingGuardTests(unittest.TestCase):
    def test_native_guard_then_success(self):
        proof = verify_guard(fixture(1), require)
        self.assertEqual(len(proof['actions']), 2)
        self.assertEqual(proof['challenges'][0]['guard'], proof['pulls'][0]['guard'])
        self.assertEqual(proof['theft']['acquired'], 1)

    def test_every_retreat_survives_ambient_owner_and_guard(self):
        proof = verify_guard(fixture(3), require)
        self.assertEqual([e['npc'] for e in proof['challenges']], [1317, 1315, 1317])
        self.assertEqual(len(proof['cycles']), 3)
        self.assertEqual(len(proof['pulls']), len(proof['actions']))

    def test_invalid_dispatch(self):
        for change in (dict(outcome='failed'), dict(option='Examine'),
                       dict(parameters=dict(locId=4277, x=2638, z=3672, optionIndex=1))):
            events = fixture()
            rows(events, 'interactLoc')[1].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                verify_guard(events, require)

    def test_each_wait_and_speech_required(self):
        for cycle in (0, 1):
            events = fixture()
            rows(events, 'quest-travel')[2 * cycle + 1]['before']['tick'] -= 1
            with self.subTest(wait=cycle), self.assertRaisesRegex(ValueError, 'ten-tick'):
                verify_guard(events, require)
            events = fixture()
            events.remove(rows(events, 'viking-caught')[cycle])
            with self.subTest(speech=cycle), self.assertRaisesRegex(ValueError, 'native challenge'):
                verify_guard(events, require)

    def test_reject_wrong_guard_repeated_injection_and_early_loot(self):
        for label, index, change in (
            ('viking-caught', 0, dict(guard=900)),
            ('viking-caught', 1, dict(injected=True, guard=101, role='guard', npc=1317)),
            ('viking-caught', 1, dict(role='guard', npc=1315)),
            ('viking-pull', 1, dict(expired=False)),
            ('viking-pull', 2, dict(fish=[0, 0, 1])),
            ('stall-roll', 0, dict(tick=141)),
        ):
            events = fixture()
            rows(events, label)[index].update(change)
            with self.subTest(label=label, change=change), self.assertRaises(ValueError):
                verify_guard(events, require)


if __name__ == '__main__':
    unittest.main()
