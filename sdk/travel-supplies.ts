import type { Leg } from './navgrid/levels';
import { canSlash, coinsForTransportRoute, KNIFE, objTables, type TransportReq } from './navgrid/requirements';
import { freeRunes, STAFF_RUNES, TELEPORTS, teleportById } from './navgrid/teleports';
import { travelCapabilities } from './navgrid/travel-capabilities';
import transports from './navgrid/transports.json';
import { countInventoryById } from './trade-helpers';
import type { BankItem, BotWorldState } from './types';

// Only explicitly approved item teleports may draw from the bank or backpack.
// A new charge-based teleport must not silently start spending jewellery.
const permitted = TELEPORTS.filter(t => t.kind === 'spell' || t.id === 'lyre-rellekka');
export const nonJewelleryTeleports: readonly string[] = permitted.map(t => t.id);

const requirements = transports.flatMap(row => row.req ? [row.req as TransportReq] : []);
const wearable = new Set(requirements.flatMap(req => req.worn ?? []));
const travelItems = new Set([995, KNIFE, ...wearable,
    ...requirements.flatMap(req => [...req.items ?? [], ...req.anyItems ?? []]),
    ...permitted.flatMap(t => [...t.items ?? [], ...t.runes?.map(r => r.obj) ?? []])]);
const axe = (item: Stock) => /\baxe$/i.test(item.name) && !/pickaxe$/i.test(item.name);
type Stock = Pick<BankItem, 'id' | 'name' | 'count'>;
export type TravelSupplies = {
    withdraw: { id: number; name: string; quantity: number }[];
    equip: { id: number; name: string }[];
};

// Used to decide whether an unobserved bank is worth inspecting. Never passed
// to the withdrawal routine. Skill, quest and wilderness gates remain unchanged.
export function potentialTravelStock(): Stock[] {
    return [...travelItems].map(id => ({ id, name: String(id), count: id === 995 ? 100_000 : 10 }))
        .concat({ id: 1351, name: 'Bronze axe', count: 1 });
}

export function suppliedTravelCapabilities(state: BotWorldState, bank: Stock[]) {
    // Putting everything in the bank in the hypothetical backpack would
    // incorrectly block Entrana and treat banked gear as already worn.
    const caps = travelCapabilities(state, nonJewelleryTeleports);
    const pack = caps.teleports.inv as Record<number, number>;
    const items = new Set(caps.transports.items);
    for (const entry of bank) {
        if (entry.count <= 0) continue;
        if (axe(entry)) caps.transports.hasAxe = true;
        if (!travelItems.has(entry.id)) continue;
        pack[entry.id] = (pack[entry.id] ?? 0) + entry.count;
        if (!objTables().entranaBanned.has(entry.id)) items.add(entry.id);
    }
    caps.transports.items = [...items];
    caps.transports.coins = pack[995] ?? 0;
    // Only route-required equipment is projected. Banked elemental staves
    // must never give free spell runes just by appearing in a bank snapshot.
    caps.transports.worn = [...new Set([...caps.transports.worn ?? [],
        ...[...wearable].filter(id => pack[id])])];
    if (pack[KNIFE]) caps.transports.canSlash = true;
    return caps;
}

/** Resolve one specific plan to a complete set of unnoted withdrawals.
 * Never withdraw one ingredient of a recipe the bot cannot finish. */
export function travelSupplies(state: BotWorldState, bank: Stock[], plan: Leg[]): TravelSupplies | undefined {
    const caps = travelCapabilities(state).transports;
    const pack = countInventoryById(state.inventory);
    const available = countInventoryById(bank);
    const worn = new Set(caps.worn);
    const quantities = new Map<number, number>();
    const equip = new Set<number>();
    const need = (id: number, count = 1) => quantities.set(id, Math.max(quantities.get(id) ?? 0, count));
    const choose = (ids: number[]) => ids.find(id => pack.has(id)) ?? ids.find(id => available.has(id));
    need(995, coinsForTransportRoute(plan));
    for (const { portal } of plan) {
        const req = portal?.req;
        if (!req) continue;
        for (const id of req.items ?? []) if (!worn.has(id)) need(id);
        for (const id of req.worn ?? []) if (!worn.has(id)) {
            need(id);
            equip.add(id);
        }
        if (req.anyItems && !req.anyItems.some(id => worn.has(id))) {
            const id = choose(req.anyItems);
            if (!id) return;
            need(id);
        }
        if (req.axe && !caps.hasAxe) {
            const tool = bank.find(axe);
            if (!tool) return;
            need(tool.id);
        }
        if (req.slash && !canSlash(caps)) need(KNIFE);
    }

    // Wielding the Dramen staff replaces the current right-hand staff.
    const free = freeRunes([...worn].filter(id => !equip.has(772) || !STAFF_RUNES.has(id)));
    for (const { teleport } of plan) {
        if (!teleport) continue;
        const spell = teleportById(teleport.id);
        if (!spell || !nonJewelleryTeleports.includes(spell.id)) return;
        if (spell.kind === 'item') {
            const id = choose(spell.items ?? []);
            if (!id) return;
            need(id);
        }
        for (const { obj, count } of spell.runes ?? []) {
            if (!free.has(obj)) quantities.set(obj, (quantities.get(obj) ?? 0) + count);
        }
    }
    const withdraw: TravelSupplies['withdraw'] = [];
    for (const [id, total] of quantities) {
        const quantity = total - (pack.get(id)?.count ?? 0);
        if (quantity <= 0) continue;
        const entry = available.get(id);
        if (!entry || entry.count < quantity) return;
        withdraw.push({ id, name: entry.name, quantity });
    }
    return { withdraw, equip: [...equip].map(id => ({ id, name: (pack.get(id) ?? available.get(id))!.name })) };
}
