import { executionContext, throwIfExecutionAborted } from './execution-context';
import { requestToolkitRoute } from './navgrid/planner-client';
import { travelCapabilities } from './navgrid/travel-capabilities';
import { planCost } from './travel-cost';
import type { BotWorldState } from './types';

/** Quote a round trip back to the open bank. Shop cash is protected and
 * consumable teleports cannot be promised for both directions. */
export async function miningDetour(state: BotWorldState, vendor: readonly [number, number],
    route = requestToolkitRoute) {
    const p = state.player!;
    const bank = {x:p.worldX, z:p.worldZ, level:p.level};
    const shop = {x:vendor[0], z:vendor[1], level:0};
    const caps = travelCapabilities(state, []);
    caps.transports.coins = 0;
    const options = {graph:'v3' as const, maxPortals:6, maxMs:3500, ...caps};
    const signal = executionContext.getStore()?.signal;
    const distance = async (from: typeof bank, to: typeof bank) => {
        const {plan} = await route(from, to, options, signal);
        throwIfExecutionAborted();
        return plan?.length ? planCost(plan) : Infinity;
    };
    const outbound = await distance(bank, shop);
    if (!Number.isFinite(outbound)) return;
    const inbound = await distance(shop, bank);
    if (Number.isFinite(inbound)) return {outbound, inbound, travel:outbound + inbound};
}
