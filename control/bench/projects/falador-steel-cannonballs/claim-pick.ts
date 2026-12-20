// This actor connects to the primary world's gateway with a separate disposable account.
import { runScript } from '../../../../sdk/runner';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^rival[a-f0-9]{6}$/.test(BOT_USERNAME ?? '')) throw Error('Isolated rival only');

const result = await runScript(async ({ bot, sdk }) => {
    const player = sdk.getState()?.player;
    const pick = (await sdk.scanGroundItems(3)).find(item => item.id === 1265 && item.x === 3229 &&
        item.z === 3223 && item.reachable !== false);
    if (!pick || player?.level !== 2 || sdk.getInventory().length) throw Error('Wrong castle claim setup');
    const action = await bot.pickupItem(pick);
    if (!sdk.getInventory().some(i => i.id === pick.id && i.count === 1)) throw Error(action.message);
}, { printState: false });
if (!result.success) process.exitCode = 1;
