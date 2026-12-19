// Seed the open-bank entry for finish or read the bank after a verified reload.
// This helper never deposits, withdraws, or chooses a production action.
import { join } from 'node:path';

const candidate = process.argv[2];
if (!candidate || !/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) {
    throw new Error('Use a disposable LocalGame only');
}
const { runScript } = await import(join(candidate, 'sdk/runner.ts')) as typeof import('../../../../sdk/runner');

const result = await runScript(async ({ bot, sdk }) => {
    await sdk.waitForReady();
    const player = sdk.getState()?.player;
    if (!player || player.level !== 0 || Math.max(Math.abs(player.worldX - 3012), Math.abs(player.worldZ - 3355)) > 4) {
        throw new Error('Expected Falador East Bank');
    }
    const opened = await bot.openBank();
    if (!opened.success) throw new Error(opened.message);
    await sdk.waitForCondition(s => s.bank.isOpen);
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
