import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { runScript, type ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { bankLocations, place, type NamedTile } from '../bank-locations';
import { reportTaskActivity } from '../dashboard-task-activity';
import { reportBankStockTarget } from './bank-stock';
import { planFaladorBatch } from './falador-steel-plan';
import { resolveItemSupply } from './supply-sources';
import { TaskUpdateAccepted, withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const bank = bankLocations.falador;
const furnace = { ...place('Falador furnace', 2975, 3368), id: 2781 };
const iron = 440, coal = 453, steel = 2353, mould = 4, balls = 2;
type Stock = Record<number, number>;
type Product = 'steel' | 'cannonballs';
type Action = 'steel' | 'cast';

function stock(items: readonly { id: number; count: number }[]): Stock {
    const totals: Stock = {};
    for (const { id, count } of items) totals[id] = (totals[id] ?? 0) + count;
    return totals;
}

class Reconcile extends Error {}

function live(ctx: ScriptContext, life?: number) {
    throwIfExecutionAborted();
    const state = ctx.sdk.getState();
    if (!state?.inGame || !state.player || state.player.isDead || ctx.sdk.getStateAge() > 10_000 ||
        (life !== undefined && state.player.lifeId !== life)) throw new Reconcile('Waiting for a fresh living player');
    return { ...state, player: state.player };
}

function near(state: BotWorldState, tile: NamedTile, tolerance: number) {
    const p = state.player;
    return p?.level === 0 && Math.max(Math.abs(p.worldX - tile.x), Math.abs(p.worldZ - tile.z)) <= tolerance;
}

async function requireAction(action: Promise<{ success: boolean; message: string }>) {
    const result = await action;
    if (!result.success) throw new Reconcile(result.message);
}

async function reach(ctx: ScriptContext, tile: NamedTile, tolerance: number, life: number) {
    if (near(live(ctx, life), tile, tolerance)) return;
    reportTaskActivity('Travelling to ' + tile.name);
    await requireAction(ctx.bot.travelTo({ x: tile.x, z: tile.z, level: 0 }, { tolerance }));
    if (!near(live(ctx, life), tile, tolerance)) throw new Reconcile('Recheck arrival at ' + tile.name);
}

function requireSmithing(ctx: ScriptContext, level: number) {
    const skill = ctx.sdk.getSkill('Smithing');
    if (!skill) throw new Reconcile('Waiting for Smithing data');
    if (skill.level < level) throw new Error('Requires Smithing ' + level + '.');
}

function rejected(state: BotWorldState, tick: number) {
    return state.gameMessages.find(m => m.type === 0 && m.tick > tick &&
        /you need .*to make cannonballs/i.test(m.text))?.text;
}

// One verified conversion. Coal selects steel explicitly, even when an iron
// ore click could fall back to producing iron. Never infer output from XP.
export async function doFaladorFurnaceAction(ctx: ScriptContext, action: Action, life = live(ctx).player.lifeId) {
    const { sdk, bot } = ctx;
    const cast = action === 'cast';
    const input = cast ? steel : coal;
    const output = cast ? balls : steel;
    const delta: Stock = cast ? { [steel]: -1, [balls]: 4, [mould]: 0 } : { [iron]: -1, [coal]: -2, [steel]: 1 };
    await reach(ctx, furnace, 2, life);
    await bot.dismissBlockingUI();
    const loc = (await sdk.scanNearbyLocs(8)).find(l => l.id === furnace.id && l.x === furnace.x && l.z === furnace.z);
    if (!loc) throw new Reconcile('Falador furnace not visible');
    const start = live(ctx, life);
    const startTick = start.tick;
    requireSmithing(ctx, cast ? 35 : 30);
    const before = stock(start.inventory);
    const item = start.inventory.find(i => i.id === input);
    if (!item || (cast ? !before[mould] : !before[iron] || (before[coal] ?? 0) < 2)) {
        throw new Reconcile('Recheck furnace supplies');
    }
    reportTaskActivity(cast ? 'Casting cannonballs in Falador' : 'Smelting steel in Falador');
    await requireAction(sdk.sendUseItemOnLoc(item.slot, loc.x, loc.z, loc.id));
    await sdk.waitForCondition(s => s.player?.lifeId !== life || s.player.isDead ||
        (stock(s.inventory)[output] ?? 0) > (before[output] ?? 0) || (cast && !!rejected(s, startTick)),
        12_000, { expectedTimeout: true });
    const end = live(ctx, life);
    const message = cast && rejected(end, startTick);
    if (message) throw new Error(message);
    const after = stock(end.inventory);
    if (Object.keys(delta).map(Number).some(id => (after[id] ?? 0) - (before[id] ?? 0) !== delta[id])) {
        throw new Reconcile('Furnace inventory changed unexpectedly');
    }
    auditEvent('milestone', 'falador-' + action, { tick: end.tick, before, after });
}

async function openBank(ctx: ScriptContext, life: number) {
    const { bot } = ctx;
    const here = live(ctx, life);
    if (here.bank.isOpen && near(here, bank, 4)) return;
    if (here.bank.isOpen) await requireAction(bot.closeBank());
    if (live(ctx, life).shop.isOpen) await requireAction(bot.closeShop());
    if (live(ctx, life).interface.isOpen) await requireAction(bot.closeInterface());
    await bot.dismissBlockingUI();
    await reach(ctx, bank, 3, life);
    reportTaskActivity('Opening ' + bank.name);
    await requireAction(bot.openBank());
}

function atBank(ctx: ScriptContext, life: number) {
    const state = live(ctx, life);
    if (!state.bank.isOpen) throw new Reconcile('Reopen Falador East Bank');
    return { bank: stock(state.bank.items), inventory: stock(state.inventory) };
}

async function deposit(ctx: ScriptContext, life: number, items: Stock) {
    for (const id of Object.keys(items).map(Number)) {
        const before = atBank(ctx, life);
        const item = live(ctx, life).inventory.find(i => i.id === id);
        if (!item) throw new Reconcile('Recheck carried items');
        const amount = items[id]!;
        const expected = (before.bank[id] ?? 0) + amount;
        await requireAction(ctx.bot.depositItem(item, amount === before.inventory[id] ? -1 : amount));
        // Noted items can change ID on deposit. Verify both sides for our own materials.
        if ([iron, coal, steel, balls, mould].includes(id)) {
            await ctx.sdk.waitForCondition(s => !s.bank.isOpen || s.player?.lifeId !== life ||
                s.bank.items.some(i => i.id === id && i.count === expected), 3_000, { expectedTimeout: true });
        }
        const after = atBank(ctx, life);
        if ((after.inventory[id] ?? 0) !== (before.inventory[id] ?? 0) - amount) throw new Reconcile('Recheck deposit');
        auditEvent('milestone', 'falador-deposit', { id, amount, banked: after.bank[id], tick: live(ctx, life).tick });
    }
}

async function loadBatch(ctx: ScriptContext, life: number, load: Stock) {
    for (const id of Object.keys(load).map(Number)) {
        const name = live(ctx, life).bank.items.find(i => i.id === id)?.name ?? String(id);
        const result = await resolveItemSupply(ctx, {
            name, itemId: id, target: load[id], count: () => atBank(ctx, life).inventory[id] ?? 0,
            sources: [{
                id: 'bank',
                acquire: async missing => {
                    const item = live(ctx, life).bank.items.find(i => i.id === id);
                    if (!item || item.count < missing) throw new Reconcile('Bank stock changed');
                    await requireAction(ctx.bot.withdrawItem(item, missing));
                },
            }],
        });
        if (result.shortage) throw new Reconcile('Recheck withdrawal of ' + name);
    }
    const bag = atBank(ctx, life).inventory;
    if (Object.keys(bag).length !== Object.keys(load).length ||
        Object.keys(load).map(Number).some(id => bag[id] !== load[id])) throw new Reconcile('Recheck furnace load');
    auditEvent('milestone', 'falador-load', { bag, tick: live(ctx, life).tick });
}

export async function faladorSteelCannonballs(ctx: ScriptContext, checkpoint?: TaskCheckpoint,
    product: Product = 'steel',
    target = process.env.RS_ACTIVITY_BANK_TARGET ? Number(process.env.RS_ACTIVITY_BANK_TARGET) : undefined) {
    if (product !== 'steel' && product !== 'cannonballs') throw new Error('Choose steel or cannonballs.');
    if (target !== undefined && (!Number.isSafeInteger(target) || target < 1 || target > 100_000)) {
        throw new Error('Choose a bank target between 1 and 100,000.');
    }
    const { sdk, bot } = ctx;
    const output = product === 'steel' ? steel : balls;
    let produced = false;
    for (;;) {
        throwIfExecutionAborted();
        let life: number | undefined;
        try {
            life = live(ctx).player.lifeId;
            await openBank(ctx, life);
            const initial = atBank(ctx, life);
            const batch = planFaladorBatch({ product, target, ...initial });
            auditEvent('decision', 'falador-batch', { product, target, batch });
            await deposit(ctx, life, batch.deposit);
            const banked = atBank(ctx, life).bank[output] ?? 0;
            const complete = target !== undefined && banked >= target;
            const exhausted = batch.kind === 'blocked' && batch.reason === 'exhausted';
            if (complete || batch.kind === 'blocked' || batch.kind === 'finish') {
                await requireAction(bot.closeBank());
                live(ctx, life);
                if (!complete && !(target === undefined && exhausted && (produced || initial.inventory[output]))) {
                    if (batch.reason === 'missing-mould') throw new Error('Cannonball casting requires an ammo mould.');
                    if (batch.kind === 'finish') throw new Reconcile('Verify bank stock again');
                    throw new Error('Insufficient supplies for ' + product + ' with ' + banked + ' banked.');
                }
                auditEvent('milestone', 'falador-finish', { product, target, banked });
                if (target !== undefined) reportBankStockTarget(banked, target, { item: output });
                return;
            }
            requireSmithing(ctx, product === 'steel' ? 30 : 35);
            await loadBatch(ctx, life, batch.load);
            await requireAction(bot.closeBank());
            await checkpoint?.();
            if (batch.kind !== 'cast') {
                for (let i = 0; i < batch.count; i++) await doFaladorFurnaceAction(ctx, 'steel', life);
            }
            if (product === 'cannonballs') {
                for (let i = 0; i < batch.count; i++) await doFaladorFurnaceAction(ctx, 'cast', life);
            }
            produced = true;
            await checkpoint?.();
        } catch (error) {
            throwIfExecutionAborted();
            if (error instanceof TaskUpdateAccepted) throw error;
            const state = sdk.getState();
            const changed = !state?.inGame || !state.player || state.player.isDead ||
                state.player.lifeId !== life || sdk.getStateAge() > 10_000;
            const message = error instanceof Error ? error.message : String(error);
            if (!changed && !(error instanceof Reconcile) && !/timed out|timeout/i.test(message)) throw error;
            const tick = state?.tick;
            auditEvent('setback', 'falador-reconcile', { life, message, tick });
            reportTaskActivity('Rechecking supplies and progress at Falador East Bank');
            await sdk.waitForCondition(s => !!s.inGame && !!s.player && !s.player.isDead &&
                s.tick !== tick && sdk.getStateAge() <= 10_000, 10_000, { expectedTimeout: true })
                .catch(e => { if (e.message !== 'waitForCondition timed out') throw e; });
        }
    }
}

if (import.meta.main) {
    const product = process.env.RS_FALADOR_PRODUCT ?? 'steel';
    if (product !== 'steel' && product !== 'cannonballs') throw new Error('Choose steel or cannonballs.');
    await runScript(withTaskUpdateCheckpoints((ctx, checkpoint) => faladorSteelCannonballs(ctx, checkpoint, product)));
}
