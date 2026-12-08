import { join } from 'node:path';

const candidate = process.argv[2];
if (!candidate) throw new Error('Expected candidate checkout');
const { runScript } = await import(join(candidate, 'sdk/runner.ts')) as typeof import('../../../sdk/runner');

const result = await runScript(async ({ sdk }) => {
    await sdk.waitForReady();
    const logout = await sdk.sendClickComponent(2458);
    if (!logout.success) throw new Error(logout.message);
}, { printState: false });

process.exitCode = result.success ? 0 : 1;
