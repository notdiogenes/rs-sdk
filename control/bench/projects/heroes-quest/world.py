"""Isolated world with an optional engine-side death stimulus."""
from pathlib import Path
from local_game import LocalGame


class HeroesGame(LocalGame):
    deaths = 0

    def _spawn(self, command, cwd, env, log):
        if log == 'engine.log' and self.deaths:
            preload = Path(__file__).with_name('heroes-death.ts')
            command = [command[0], '--preload', preload, *command[1:]]
            env = dict(env, HEROES_DEATH_COUNT=str(self.deaths), HEROES_DEATH_ACTOR=self.account)
        return super()._spawn(command, cwd, env, log)


def create_game(case, *args):
    game = HeroesGame(*args)
    game.deaths = case['fixture'].get('deaths', 0)
    return game


def saved_stage(path):
    # PlayerLoading.ts stores sparse ID / variable-length value pairs since v7.
    data = path.read_bytes()
    assert data[:4] == b'\x20\x04\x00\x0a', 'Expected a revision 289 v10 checkpoint'
    offset = 28 + 21 * 5
    count = int.from_bytes(data[offset:offset + 2], 'big')
    offset += 2
    for _ in range(count):
        key = int.from_bytes(data[offset:offset + 2], 'big')
        offset += 2
        value = 0
        while True:
            byte = data[offset]
            offset += 1
            value = (value << 7) | (byte & 127)
            if byte < 128:
                break
        if key == 188:
            return value
    return 0
