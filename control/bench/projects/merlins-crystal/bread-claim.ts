// A second disposable Lite account takes the real spawn before Merlin reaches it.
import { runScript } from '../../../../sdk/runner';
if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '')) throw new Error('Local game only.');
const result = await runScript(async ({ sdk, bot }) => {
    const item = (await sdk.scanGroundItems(3)).find(i => i.id === 2309 && i.x === 2564 && i.z === 9670);
    if (!item) throw new Error('Missing contested loaf');
    await bot.pickupItem(item);
    if (sdk.getInventory().filter(i => i.id === 2309).length !== 1) throw new Error('Claim failed');
    console.log('BREAD_CLAIM', JSON.stringify({ itemId: item.id, x: item.x, z: item.z, tick: sdk.getState()?.tick }));
}, { printState: false });
if (!result.success) process.exitCode = 1;
