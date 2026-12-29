import { runScript } from '../../sdk/runner';
import { itemCount } from '../../sdk/item-requirements';

if (!/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) throw Error('Expected local test gateway');
const expected = JSON.parse(process.env.RS_BENCH_BANK ?? '{}') as Record<string, number>;
if (!Object.keys(expected).length) throw Error('No Barrows rewards to verify.');
const check = await runScript(async ({ sdk, bot }) => {
    await sdk.waitForReady();
    if (!(await bot.openBank()).success) throw Error('Bank failed to reopen.');
    for (const [id, quantity] of Object.entries(expected)) {
        const saved = itemCount(sdk.getBankItems(), Number(id));
        if (quantity !== saved) throw Error('Barrows bank mismatch for ' + id + ' expected ' + quantity + ' saved ' + saved);
    }
    if (itemCount(sdk.getBankItems(), 946) !== 1) throw Error('Starting knife was lost.');
    if (itemCount(sdk.getBankItems(), 952) + itemCount(sdk.getInventory(), 952) !== 1)
        throw Error('Barrows spade was not retained across reload.');
    if (!(await bot.closeBank()).success) throw Error('Bank failed to close.');
    console.log('Verified Barrows bank', expected);
}, { printState: false });
process.exitCode = check.success ? 0 : 1;
