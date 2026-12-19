/** Actual game check; executed by brimhaven-live.py against a freshly seeded local world. */
import assert from 'node:assert/strict';
import { runScript } from '../runner';

const scenario = process.env.RS_BRIMHAVEN_CASE;
const raw = process.env.RS_BRIMHAVEN_EXPECT;
if (!scenario || !raw || !process.env.SERVER?.startsWith('127.0.0.1:')) {
    throw new Error('Use brimhaven-live.py with a disposable local world.');
}
const expected = JSON.parse(raw) as { destination: { x: number; z: number; level: number }; success: boolean; coins: number; reason?: string };
const result = await runScript(async ({ bot, sdk }) => {
    await sdk.waitForReady();
    const before = sdk.getState()!;
    const outcome = await bot.travelTo(expected.destination, { report: console.log });
    const after = sdk.getState()!;
    const coins = after.inventory.filter(item => item.id === 995).reduce((total, item) => total + item.count, 0);
    const position = { x: after.player!.worldX, z: after.player!.worldZ, level: after.player!.level };
    console.log(JSON.stringify({ case: scenario, before: before.player, outcome, position, coins, tick: after.tick }));
    assert.equal(after.player!.lifeId, before.player!.lifeId, 'must survive the trip');
    assert.equal(outcome.success, expected.success, outcome.message);
    assert.equal(coins, expected.coins, 'verify the actual fare or absence of duplicate payment');
    if (expected.success) assert.deepEqual(position, expected.destination);
    if (expected.reason) assert.equal(outcome.reason, expected.reason);
    if (!expected.success) assert.equal(after.player!.level, before.player!.level);
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
