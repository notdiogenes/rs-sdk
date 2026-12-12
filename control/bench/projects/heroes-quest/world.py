"""Isolated world with an optional engine-side death stimulus."""
import json
from pathlib import Path
from local_game import LocalGame


class HeroesGame(LocalGame):
    deaths = 0
    case = None

    def _spawn(self, command, cwd, env, log):
        group = self.case['fixture'].get('group') if self.case else None
        if log == 'engine.log' and group == 'death':
            from ice_death import ice_env
            preload = Path(__file__).with_name('ice-death.ts')
            command = [command[0], '--preload', preload, *command[1:]]
            env = dict(env, **ice_env(self.case, self.account))
            if self.case['steps'][-1] == 'rockslide':
                env['HEROES_MINE_TRIGGER'] = str(self.directory.resolve() / 'mine')
            elif self.case['steps'][-1] == 'ice-lair':
                env['HEROES_LADDER_TRIGGER'] = str(self.directory.resolve() / 'ladder')
        elif log == 'engine.log' and group == 'tool':
            from pickaxe_cases import pickaxe_world, contested
            stimulus = pickaxe_world(self.case)
            if stimulus:
                race = stimulus['kind'] == 'spawn-release'
                preload = Path(__file__).with_name('pickaxe-spawn.ts' if race else 'pickaxe-stock.ts')
                if stimulus['kind'] in ('trail-award','dwarf','possessed','rock-crab'):
                    preload = Path(__file__).with_name('pickaxe-rolls.ts')
                if stimulus['kind'] == 'active-match':
                    preload = Path(__file__).with_name('castle-watch.ts')
                if stimulus['kind'] == 'loose-head':
                    preload = Path(__file__).with_name('loose-head.ts')
                    env = dict(env, HEROES_PICKAXE_DIR=str(self.directory.resolve()))
                if race or contested(stimulus['kind'], self.case['fixture']['itemId']):
                    env = dict(env, HEROES_PICKAXE_DIR=str((self.directory/'rival').resolve()))
                command = [command[0], '--preload', preload, *command[1:]]
                env = dict(env, HEROES_PICKAXE_ACTOR=self.account,
                           HEROES_PICKAXE_WORLD=json.dumps(stimulus))
        elif log == 'engine.log' and group in ('meal', 'coins'):
            from meal_cases import meal_world
            preload = Path(__file__).with_name('meal-stock.ts')
            command = [command[0], '--preload', preload, *command[1:]]
            env = dict(env, HEROES_MEAL_ACTOR=self.account,
                       HEROES_MEAL_WORLD=json.dumps(meal_world(self.case)))
        elif log == 'engine.log' and self.deaths:
            preload = Path(__file__).with_name('heroes-death.ts')
            command = [command[0], '--preload', preload, *command[1:]]
            env = dict(env, HEROES_DEATH_COUNT=str(self.deaths), HEROES_DEATH_ACTOR=self.account)
        return super()._spawn(command, cwd, env, log)


def create_game(case, *args):
    game = HeroesGame(*args)
    game.case = case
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
