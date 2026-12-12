"""Isolated world with an optional engine-side death stimulus."""
import json
from pathlib import Path
from local_game import LocalGame, checkpoint_bytes, read_json, wait_for
from suite import require


class HeroesGame(LocalGame):
    deaths = 0
    case = None

    def _spawn(self, command, cwd, env, log):
        group = self.case['fixture'].get('group') if self.case else None
        if log == 'engine.log':
            # Keep a clean restart command, without the one-shot death probe.
            self.engine_start = (command, cwd, env.copy())
        if log == 'engine.log' and group == 'gloves':
            from ice_gloves import engine_probe
            command, env = engine_probe(self, command, env)
        elif log == 'engine.log' and group == 'phoenix' and self.case['fixture'].get('source') == 'betty':
            from gang_solo import rune_probe
            command, env = rune_probe(self, command, env)
        elif log == 'engine.log' and group == 'death':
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
        process = super()._spawn(command, cwd, env, log)
        if log == 'engine.log':
            self.checkpoint_engine = process
        return process

    def reload(self):
        if not self.case:
            return super().reload()
        step, outcome = self.case['steps'][-1], self.case['outcome']
        arrival = step == 'ice-lair' and outcome == 'pass'
        refused_in_cavern = (step == 'ice-gloves' and outcome == 'block' and
                             self.case.get('id') in ('queen-untrained', 'queen-no-exit'))
        if not (arrival or refused_in_cavern):
            return super().reload()
        # The verified cavern tile is in continuous combat. A normal logout
        # click is denied there. app.ts maps SIGTERM to the world's native
        # shutdown and save path. Restart only this fixture's private engine.
        previous = self.save.stat()
        engine = self.checkpoint_engine
        require(engine.poll() is None and self.lite.poll() is None, 'Cavern disconnected before checkpoint')
        engine.terminate()
        require(engine.wait(timeout=60) == 0, 'Cavern engine failed to shut down cleanly')
        self.lite.wait(timeout=30)
        data = checkpoint_bytes(self.save, previous)
        require(data and data != (self.directory / 'initial.sav').read_bytes(), 'Missing fresh cavern save')
        (self.directory / 'checkpoint.sav').write_bytes(data)
        restarted = super()._spawn(*self.engine_start, 'reload-engine.log')
        version = wait_for(lambda: read_json(f'http://127.0.0.1:{self.web_port}/api/version'),
                           (restarted,), 60, 'Cavern engine did not restart')
        require(version == self.version, 'Engine version changed on cavern restart')
        return self.attach('reload-lite.log')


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
