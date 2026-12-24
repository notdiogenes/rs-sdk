import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import type { InventoryItem } from '../../sdk/types';

/** Quantities are inventory units, not slots. Infinity is reserved for
 * explicitly protected stacks (e.g. a quest's unique ammo). */
export type RetainedQuantity = (id: number) => number;
export type Loadout = {
    retain: RetainedQuantity;
    keepEquipment: (item: InventoryItem) => boolean;
    freeSlots: number;
};

export function inventorySurplus(items: readonly InventoryItem[], retain: RetainedQuantity) {
    const quantities = new Map<number, number>();
    for (const item of items) quantities.set(item.id, (quantities.get(item.id) ?? 0) + item.count);
    return [...quantities].flatMap(([id, held]) => {
        const required = retain(id);
        if (required !== Infinity && (!Number.isSafeInteger(required) || required < 0))
            throw new Error(`Invalid loadout quantity for item ${id}: ${required}`);
        return held > required ? [{ id, quantity: held - required }] : [];
    });
}

export function assessLoadout(inventory: readonly InventoryItem[], equipment: readonly InventoryItem[], loadout: Loadout) {
    if (!Number.isInteger(loadout.freeSlots) || loadout.freeSlots < 0 || loadout.freeSlots > 28)
        throw new Error('Invalid loadout working space.');
    const deposits = inventorySurplus(inventory, loadout.retain);
    const unequip = equipment.filter(item => !loadout.keepEquipment(item));
    const freeSlots = 28 - inventory.length;
    return { deposits, unequip, freeSlots, ready: !deposits.length && !unequip.length && freeSlots >= loadout.freeSlots };
}

/** Shared deposit executor. Re-read slots on each transfer and credit actual
 * progress, including verified partial fills. Never drop or destroy items. */
export async function depositLoadoutSurplus({ sdk, bot }: ScriptContext, retain: RetainedQuantity,
    guard: () => void = throwIfExecutionAborted, inventory = () => sdk.getInventory()) {
    for (;;) {
        guard();
        const transfer = inventorySurplus(inventory(), retain)[0];
        if (!transfer) return;
        const item = inventory().find(entry => entry.id === transfer.id)!;
        const before = countItems(inventory(), item.id);
        const result = await bot.depositItem(item, transfer.quantity === before ? -1 : transfer.quantity);
        guard();
        const after = countItems(inventory(), item.id);
        if (after >= before || after < before - transfer.quantity)
            throw new Error(`Could not reconcile ${item.name}: ${result.message}`);
        auditEvent('check', 'loadout-deposit', { itemId: item.id, item: item.name, quantity: before - after, remaining: after });
    }
}

/** Run only at a legal checkpoint owned by the calling activity. The caller
 * controls travel and acquisition; this executor owns the transfer delta. */
export async function reconcileBankLoadout(ctx: ScriptContext, loadout: Loadout, open: () => Promise<void>) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const guard = () => {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life ||
            state.player.combat?.inCombat || sdk.getStateAge() > 10_000)
            throw new Error('Loadout preparation requires a fresh, safe player in the same life.');
    };
    const inspect = () => assessLoadout(sdk.getInventory(), sdk.getEquipment(), loadout);
    guard();
    const initial = inspect();
    auditEvent('decision', 'activity-loadout', {
        title: 'Prepare activity loadout',
        explanation: { quantity: `${loadout.freeSlots} free slots required; ${initial.freeSlots} available.` },
        deposits: initial.deposits, unequip: initial.unequip.map(({id, slot, name}) => ({id, slot, name})),
    });
    if (initial.ready) {
        auditEvent('check', 'activity-loadout-ready', { outcome: 'already-ready', freeSlots: initial.freeSlots });
        return;
    }
    const ensureBank = async () => {
        if (!sdk.isBankOpen()) await open();
        guard();
        if (!sdk.isBankOpen()) throw new Error('Loadout bank opening was not confirmed.');
    };
    const close = async () => {
        if (sdk.isBankOpen()) await bot.closeBank();
        guard();
        if (sdk.isBankOpen()) throw new Error('Loadout bank closing was not confirmed.');
    };
    reportTaskActivity('Prepare activity loadout', {
        quantity: `${initial.deposits.length} surplus item types, ${initial.unequip.length} equipment slots to clear; ${loadout.freeSlots} working slots required.`,
    });
    await ensureBank();
    await depositLoadoutSurplus(ctx, loadout.retain, guard);
    for (;;) {
        guard();
        const worn = inspect().unequip;
        if (!worn.length) break;
        const room = 28 - sdk.getInventory().length;
        if (!room) throw new Error(`No backpack slot available to remove ${worn[0]!.name}; retained items fill the backpack.`);
        await close();
        for (const item of worn.slice(0, room)) {
            guard();
            const before = countItems(sdk.getInventory(), item.id);
            const result = await bot.unequipItem(item);
            guard();
            const after = countItems(sdk.getInventory(), item.id);
            if (sdk.getEquipment().some(entry => entry.slot === item.slot && entry.id === item.id) || after < before + item.count)
                throw new Error(`Could not verify removal of ${item.name}: ${result.message}`);
            auditEvent('check', 'loadout-unequip', { itemId: item.id, item: item.name, quantity: after - before, slot: item.slot });
        }
        await ensureBank();
        await depositLoadoutSurplus(ctx, loadout.retain, guard);
    }
    const final = inspect();
    if (!final.ready)
        throw new Error(`Need ${loadout.freeSlots} free inventory slots; ${final.freeSlots} available with retained items ${sdk.getInventory().map(i => i.name).join(', ')}`);
    reportTaskActivity('Activity loadout ready', { outcome: `Verified ${final.freeSlots} free backpack slots and required equipment retained.` });
    auditEvent('milestone', 'activity-loadout-ready', { freeSlots: final.freeSlots, retained: sdk.getInventory().map(({id,count})=>({id,count})) });
}
