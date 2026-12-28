// Read back the saved stack via the normal bank interface after a bench reload.
import { runScript } from '../../sdk/runner';

if (!process.env.RS_BENCH_ACK || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? ''))
    throw Error('Expected local bench gateway');

const check = await runScript(async ({ bot, sdk }) => {
    await sdk.waitForReady();
    if (!(await bot.openBank()).success) throw Error('Bank did not reopen');
    const saved = sdk.getBankItems().find((item) => item.id === 1523)?.count;
    console.log(JSON.stringify({ saved }));
    const expected = Number(process.env.RS_BENCH_LOCKPICK_EXPECTED ?? 10);
    if (saved !== expected) throw Error(`Expected ${expected} saved lockpicks`);
    if (!(await bot.closeBank()).success) throw Error('Bank did not close');
}, { printState: false });
process.exitCode = check.success ? 0 : 1;
