// A second Lite account must acquire the public map item before the quest player scans.
import { runScript } from '../../../../sdk/runner';

const { SERVER, BOT_USERNAME, GATEWAY_URL, HEROES_PICKAXE_WORLD } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^rp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '') || !HEROES_PICKAXE_WORLD) throw new Error('Isolated rival only.');
const { itemId, x, z, level } = JSON.parse(HEROES_PICKAXE_WORLD);
const result = await runScript(async ({ sdk, bot }) => {
    const first = sdk.getState();
    if (!first?.player || first.player.level !== level || first.inventory.length || first.equipment.length)
        throw new Error('Unexpected rival loadout.');
    const item = (await sdk.scanGroundItems(3)).find(i => i.id === itemId && i.x === x && i.z === z);
    if (!item || item.count !== 1 || !(await bot.pickupItem(item)).success)
        throw new Error('Rival failed to claim the map item.');
    const live = sdk.getState(), gained = live?.inventory[0];
    if (!live?.player || live.player.lifeId !== first.player.lifeId || live.player.isDead || live.player.level !== level ||
        live.inventory.length !== 1 || !gained || gained.id !== itemId || gained.count !== 1)
        throw new Error('Rival did not gain exactly the requested map item.');
    console.log('[heroes-rival] ' + JSON.stringify({ name: 'heroes-pickaxe-rival', tick: live.tick,
        startTick: first.tick, lifeId: live.player.lifeId, itemId: item.id, x: item.x, z: item.z,
        level: live.player.level, before: first.inventory.length, after: gained.count }));
}, { printState: false });
if (!result.success) process.exitCode = 1;
