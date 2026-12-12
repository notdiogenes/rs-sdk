import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { objTables } from '../../../../sdk/navgrid/requirements';
import type { InventoryItem } from '../../../../sdk/types';
import { mealCount } from '../../food';
import { openNearestQuestBank, questPhase, type QuestContext } from '../shared';
import { freshHeroesState } from './state';

const gloves = 1580, hands = 9;
type State = Awaited<ReturnType<typeof freshHeroesState>>;
const wearing = (s: State) => s.equipment.some(i => i.slot === hands && i.id === gloves);
const packed = (s: State) => s.inventory.find(i => i.id === gloves);
export const entranaRestricted = (id: number) => objTables().entranaBanned.has(id);
const restricted = (item: InventoryItem) => entranaRestricted(item.id);

// Never use a quest objective, ingredient, rune supply or the last eight meals for spare space.
// Monk restrictions take precedence for the black armour, shield and mining pickaxe.
const keep = new Set([995, 2309, 1577, 1579, gloves, 1581, 1582, 1583, 1584, 1585, 1586, 1588, 1590, 1591,
    2148, 2149, 97, 255, 227, 307, 313, 556, 558]);
function clutter(s: State) {
    return s.inventory.findLast(i => !keep.has(i.id) && !mealCount([i])) ??
        s.inventory.findLast(i => mealCount([i]) && mealCount(s.inventory) - i.count >= 8);
}

// The admission controller disables bank travel when resuming on the deck or the island.
export async function prepareEntranaKit(ctx: QuestContext, { allowBank = true } = {}): Promise<void> {
    const { bot, sdk } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    const source = wearing(entry) ? 'worn' : packed(entry) ? 'pack' : 'bank';
    const deposited: { id: number; count: number }[] = [];
    let withdrawn = 0;
    async function current() {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== lifeId || s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== entry.questPoints)
            throw new Error('Player or quest changed while preparing for Entrana.');
        if (countItems(s.inventory, 1583)) throw new Error('Already carrying the fire feather.');
        return s;
    }

    // Inventory, worn and bank updates can arrive in different frames. Observe before retrying any action.
    async function observed(effect: (s: State) => boolean, action: string, message: string) {
        let s = await current();
        if (!effect(s)) {
            await sdk.waitForTicks(2);
            s = await current();
        }
        if (!effect(s)) {
            auditEvent('setback', 'heroes-entrana-unconfirmed', { action, message, state: auditState(s) });
            throw new Error(`Unconfirmed Entrana ${action}: ${message}`);
        }
        return s;
    }

    async function gear(s: State, item: InventoryItem, action: 'equip' | 'unequip') {
        const { id } = item;
        const packBefore = countItems(s.inventory, id), slot = action === 'equip' ? hands : item.slot;
        const previous = s.equipment.find(i => i.slot === hands);
        const result = action === 'equip' ? await bot.equipItem(item) : await bot.unequipItem(item);
        const after = await observed(next => action === 'equip'
            ? wearing(next) && countItems(next.inventory, id) === packBefore - 1 &&
                (!previous || countItems(next.inventory, previous.id) === countItems(s.inventory, previous.id) + 1)
            : !next.equipment.some(i => i.slot === slot) && countItems(next.inventory, id) === packBefore + item.count,
        action, result.message);
        auditEvent('check', 'heroes-entrana-gear', { action, id, slot, packBefore,
            packAfter: countItems(after.inventory, id), tick: after.tick, state: auditState(after) });
    }

    const bankCount = (id: number) => sdk.getBankItems().find(i => i.id === id)?.count ?? 0;
    async function transfer(s: State, item?: InventoryItem) {
        const id = item?.id ?? gloves, direction = item ? 'deposit' : 'withdraw';
        const packBefore = countItems(s.inventory, id), bankBefore = bankCount(id);
        const count = item ? restricted(item) ? packBefore : item.count : 1;
        const delta = item ? -count : count;
        const stock = sdk.getBankItems().find(i => i.id === gloves);
        if (!item && !stock) throw new Error('Missing ice gloves for Entrana.');
        const result = item ? await bot.depositItem(item, restricted(item) ? -1 : count)
            : await bot.withdrawItem(stock!, 1, { asNote: false });
        const after = await observed(next => sdk.isBankOpen() && countItems(next.inventory, id) === packBefore + delta &&
            bankCount(id) === bankBefore - delta, direction, result.message);
        if (item) deposited.push({ id, count });
        else withdrawn++;
        auditEvent('check', 'heroes-entrana-bank', { direction, id, count, packBefore, bankBefore,
            packAfter: countItems(after.inventory, id), bankAfter: bankCount(id), tick: after.tick, state: auditState(after) });
        return after;
    }

    async function visitBank() {
        questPhase('heroes-entrana-banking', 'Banking equipment before the monk’s search');
        await openNearestQuestBank(ctx);
        try {
            let s = await current();
            const needGloves = !wearing(s) && !packed(s);
            if (needGloves && !bankCount(gloves)) throw new Error('Missing ice gloves for Entrana.');
            for (let item = s.inventory.find(restricted); item; item = s.inventory.find(restricted))
                s = await transfer(s, item);
            // A swap with an allowed hand item returns that item to the pack.
            const reserve = needGloves && s.equipment.some(i => i.slot === hands && !restricted(i)) ? 2 : 1;
            while (28 - s.inventory.length < reserve) {
                const item = clutter(s);
                if (!item) throw new Error('No safe item to bank for the fire feather.');
                s = await transfer(s, item);
            }
            if (needGloves) await transfer(s);
        } finally {
            throwIfExecutionAborted();
            if (sdk.getState()?.player?.lifeId === lifeId && sdk.isBankOpen()) {
                const result = await bot.closeBank();
                await observed(() => !sdk.isBankOpen(), 'bank close', result.message);
            }
        }
    }

    questPhase('heroes-entrana-kit', { lifeId, source, state: auditState(entry) }, 'Checking ice gloves and equipment');
    for (;;) {
        const s = await current();
        const inPack = packed(s), worn = wearing(s);
        const banned = s.equipment.find(restricted);
        const needsBank = !!banned || s.inventory.some(restricted) || s.inventory.length === 28 &&
            (worn || !inPack || s.equipment.some(i => i.slot === hands));
        if (!allowBank && (needsBank || (!worn && !inPack)))
            throw new Error('Entrana preparation requires a mainland bank.');
        if (!worn && !inPack && (source !== 'bank' || withdrawn))
            throw new Error('Lost ice gloves while preparing for Entrana.');
        if (sdk.isBankOpen() && (needsBank || (!worn && !inPack))) {
            await visitBank();
        } else if (sdk.isBankOpen() || s.modalOpen || s.modalInterface !== -1 || s.dialog.isOpen || s.dialog.isWaiting) {
            const result = sdk.isBankOpen() ? await bot.closeBank() : await bot.closeInterface();
            await observed(next => !sdk.isBankOpen() && !next.modalOpen && next.modalInterface === -1 &&
                !next.dialog.isOpen && !next.dialog.isWaiting, 'interface close', result.message);
        } else if (!worn && inPack) {
            await gear(s, inPack, 'equip');
        } else if (worn && banned && s.inventory.length < 28) {
            await gear(s, banned, 'unequip');
        } else if (needsBank || !worn) {
            await visitBank();
        } else {
            auditEvent('milestone', 'heroes-entrana-kit-ready', { source, itemId: gloves, wornSlot: hands,
                lifeId, tick: s.tick, freeSlots: 28 - s.inventory.length, withdrawn, deposited, state: auditState(s) });
            return;
        }
    }
}
