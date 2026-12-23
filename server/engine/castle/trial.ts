// Same loadout and spawn for both servers. Run from a disposable copy.
import fs from 'node:fs';
let world;
if (fs.existsSync('start.ts')) {
    await import('./start.ts');
    world = (await import('./app.js')).world;
} else {
    const { enterLobby } = await import('./arena.ts');
    const { PlayerLoading } = await import('./src/engine/entity/PlayerLoading.ts');
    const load = PlayerLoading.load;
    PlayerLoading.load = (name, save, client) => {
        const player = load(name, save, client);
        if (save.data.length < 2) enterLobby(player);
        return player;
    };
    await import('./src/app.ts');
    world = (await import('./src/engine/World.ts')).default;
}
