// A separate local account claims the actual spawn or drops a loose set of bones.
import { runScript } from '../../../../sdk/runner';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^rival[0-9a-f]{6}$/.test(process.env.BOT_USERNAME ?? '')) throw new Error('Local rival only.');
const { id, x, z } = JSON.parse(process.env.MERLIN_SUPPLY_RIVAL!) as { id: number; x: number; z: number };
const result = await runScript(async ({ sdk, bot }) => {
    if (id === 530) {
        const item = sdk.getInventory().find(i => i.id === id);
        if (!item || !(await bot.dropItem(item)).success || sdk.getInventory().some(i => i.id === id)) {
            throw new Error('Rival did not drop the bones.');
        }
    } else {
        const item = (await sdk.scanGroundItems(3)).find(i => i.id === id && i.x === x && i.z === z);
        if (!item || !(await bot.pickupItem(item)).success || !sdk.getInventory().some(i => i.id === id)) {
            throw new Error('Rival did not claim the spawn.');
        }
    }
    console.log('MERLIN_RIVAL ' + JSON.stringify({ id, x, z, tick: sdk.getState()?.tick }));
}, { printState: false });
if (!result.success) process.exitCode = 1;
