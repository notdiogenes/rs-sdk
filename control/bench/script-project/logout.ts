import { join } from 'node:path';
import type { BotSDK } from '../../../sdk';

// login_logout/logout.rs2 holds logout for 16 ticks after combat. World.ts
// clears a denied request even if the client acknowledged the button click.
export async function requestCheckpointLogout(sdk: Pick<BotSDK, 'waitForReady' | 'waitForTicks' | 'sendClickComponent'>) {
    let state = await sdk.waitForReady();
    const start = state.tick;
    while (true) {
        const combat = state.player?.combat;
        if (!combat) throw new Error('Missing combat state before checkpoint logout');
        if (!combat.inCombat && (combat.lastDamageTick < 0 || state.tick - combat.lastDamageTick >= 16)) break;
        state = await sdk.waitForTicks(1);
    }
    if (start !== state.tick) console.log('Checkpoint logout deferred after combat', start, state.tick);
    const logout = await sdk.sendClickComponent(2458);
    if (!logout.success) throw new Error(logout.message);
}

if (import.meta.main) {
    const candidate = process.argv[2];
    if (!candidate) throw new Error('Expected candidate checkout');
    const { runScript } = await import(join(candidate, 'sdk/runner.ts')) as typeof import('../../../sdk/runner');
    const result = await runScript(({ sdk }) => requestCheckpointLogout(sdk), { printState: false });
    process.exitCode = result.success ? 0 : 1;
}
