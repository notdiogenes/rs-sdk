import { throwIfExecutionAborted, executionContext } from '../sdk/execution-context';
import { insideEssenceMine } from '../sdk/essence-mine';
import { travelCapabilities } from '../sdk/navgrid/travel-capabilities';
import { coinsForTransportRoute } from '../sdk/navgrid/requirements';
import { requestToolkitRoute } from '../sdk/navgrid/planner-client';
import { planCost } from '../sdk/travel-cost';
import { sameTravelTile, sameWalkingRegion, type TravelTile } from '../sdk/travel-route';
import { nonJewelleryTeleports, potentialTravelStock, suppliedTravelCapabilities, travelSupplies } from '../sdk/travel-supplies';
import type { BankItem, BotWorldState } from '../sdk/types';
import { fleetBanks, nearbyCommandBank, type NamedTile } from './bank-locations';

// A walk to the bank is a separate, ordinary trip using only carried gear.
// Estimate the approach before moving and always requote at the live bank.
export async function planTravelPreparation(state: BotWorldState, to: TravelTile, snapshot: BankItem[] | undefined,
    search = requestToolkitRoute) {
    const player = state.player;
    if (!player || player.isDead || !state.inGame) return;
    const from = { x: player.worldX, z: player.worldZ, level: player.level };
    if (sameTravelTile(from, to) || insideEssenceMine(from)) return;
    const liveBank = state.bank.isOpen;
    const nearby = liveBank || !!nearbyCommandBank(state);
    const available = liveBank ? state.bank.items : nearby ? undefined : snapshot;
    const signal = executionContext.getStore()?.signal;
    const route = async (caps: ReturnType<typeof travelCapabilities>) => {
        throwIfExecutionAborted();
        const reply = await search(from, to, { graph: 'v3', maxPortals: 12, maxMs: 3000, ...caps }, signal);
        throwIfExecutionAborted();
        return reply;
    };
    let stock = available ?? potentialTravelStock();
    let supplied = await route(suppliedTravelCapabilities(state, stock));
    // A cached shortage must not strand a bot after a more recent deposit.
    // Inspect unknown stock only for a plausible route, never on a timeout.
    if (!supplied.plan && !liveBank && available &&
        (!supplied.error || supplied.reason === 'insufficient_transport_funds')) {
        stock = potentialTravelStock();
        supplied = await route(suppliedTravelCapabilities(state, stock));
    }
    if (!supplied.plan?.length) return;
    const supplies = travelSupplies(state, stock, supplied.plan);
    if (!supplies || !(supplies.withdraw.length || supplies.equip.length)) return;
    const caps = travelCapabilities(state, nonJewelleryTeleports);
    const carried = await route(caps);
    if (carried.error && carried.reason !== 'insufficient_transport_funds') return;
    // The planner permits probing a nearby, possibly prepaid gate. A probe
    // alone is not a funded alternative to the same route.
    const unfundedGate = carried.plan && coinsForTransportRoute(carried.plan) > (caps.transports.coins ?? 0);
    const direct = unfundedGate ? null : carried.plan;
    const saving = planCost(direct) - planCost(supplied.plan);
    if (saving <= 0) return;

    // The SDK tries a direct walk first on short trips. Avoid pulling
    // optional shortcut supplies it would leave unused.
    const distance = (p: { x: number; z: number }) => Math.max(Math.abs(from.x - p.x), Math.abs(from.z - p.z));
    if (direct && !direct.some(leg => leg.portal || leg.teleport) &&
        sameWalkingRegion(from, to) && distance(to) < 128) return;
    let banks: NamedTile[] = [];
    if (supplies.withdraw.length && !nearby) {
        banks = fleetBanks.filter(bank => !direct ||
            (sameWalkingRegion(from, { ...bank, level: 0 }) && distance(bank) < saving))
            .sort((a, b) => distance(a) - distance(b));
        if (!banks.length) return;
        // Don't tour other banks for an optional shortcut if the nearest one fails.
        if (direct) banks = banks.slice(0, 1);
    }
    return { ...supplies, banks, required: !direct };
}
