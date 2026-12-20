import { auditEnabled, auditEvent, auditState } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { runScript, type ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { bankLocations, place, type NamedTile } from '../bank-locations';
import { reportTaskActivity } from '../dashboard-task-activity';
import { reportBankStockTarget } from './bank-stock';
import { advanceBankedRequirement } from './resolve-activity';
import { planFaladorBatch, productionIronReserve, productionRequirements, productionLevels } from './falador-steel-plan';
import { ensureFaladorSupplies } from './falador-supplies';
import { eligibleMiningPickaxes } from './supply-requirements';
import { resolveItemSupply } from './supply-sources';
import { TaskUpdateAccepted, withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const bank = bankLocations.falador;
const furnace = { ...place('Falador furnace', 2975, 3368), id: 2781 };
const iron = 440, coal = 453, steel = 2353, mould = 4, notes = 3, balls = 2;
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

function handoff(ctx: ScriptContext, life: number, step: 'load' | Action | 'deposit' | 'finish',
    bankCounts?: Stock) {
    const state = live(ctx, life);
    const { worldX, worldZ, level } = state.player;
    auditEvent('milestone', 'falador-handoff', {
        step, tick: state.tick, lifeId: life, tile: [worldX, worldZ, level],
        bag: stock(state.inventory), bank: bankCounts, state: auditEnabled && auditState(state),
    });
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

async function clearInheritedUI(ctx: ScriptContext, life: number) {
    // Never answer a previous activity's production menu. A single available
    // recipe is still a recipe, even if the generic UI helper sees one option.
    const dialog = live(ctx, life).dialog;
    if (dialog?.isOpen && dialog.options.some(option => !/click here to continue/i.test(option.text))) {
        await requireAction(ctx.sdk.sendCloseModal());
        await ctx.sdk.waitForCondition(state => !state.dialog.isOpen || state.player?.lifeId !== life,
            5_000, { expectedTimeout: true });
    }
    live(ctx, life);
    await ctx.bot.dismissBlockingUI();
}

// One verified conversion. Coal selects steel explicitly, even when an iron
// ore click could fall back to producing iron. Never infer output from XP.
export async function doFaladorFurnaceAction(ctx: ScriptContext, action: Action, life = live(ctx).player.lifeId) {
    const { sdk } = ctx;
    const cast = action === 'cast';
    const input = cast ? steel : coal;
    const output = cast ? balls : steel;
    const delta: Stock = cast ? { [steel]: -1, [balls]: 4, [mould]: 0 } : { [iron]: -1, [coal]: -2, [steel]: 1 };
    await reach(ctx, furnace, 2, life);
    await clearInheritedUI(ctx, life);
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
    auditEvent('intent', 'falador-furnace', {
        action, tick: startTick, lifeId: life, input, slot: item.slot, furnace, before,
    });
    // A dropped dispatch reply can follow a committed conversion. Observe the
    // inventory before issuing anything else, even on a reported timeout.
    try {
        const result = await sdk.sendUseItemOnLoc(item.slot, loc.x, loc.z, loc.id);
        if (!result.success && result.reason !== 'timeout' && !/timed out|timeout/i.test(result.message)) {
            throw new Reconcile(result.message);
        }
        if (!result.success) auditEvent('setback', 'falador-late-reply', { action, startTick, lifeId: life });
    } catch (error) {
        throwIfExecutionAborted();
        if (!(error instanceof Error) || !/timed out|timeout/i.test(error.message)) throw error;
        auditEvent('setback', 'falador-late-reply', { action, startTick, lifeId: life });
    }
    await sdk.waitForCondition(s => s.player?.lifeId !== life || s.player.isDead ||
        (stock(s.inventory)[output] ?? 0) > (before[output] ?? 0) || (cast && !!rejected(s, startTick)),
        12_000, { expectedTimeout: true }).catch(async error => {
        throwIfExecutionAborted();
        if (error?.message !== 'waitForCondition timed out') throw error;
        // The next frame may carry the completed recipe. Check it against this
        // dispatch before replanning from a bag that already contains output.
        const tick = sdk.getState()?.tick;
        await sdk.waitForCondition(s => s.player?.lifeId !== life || s.player.isDead ||
            (s.tick !== tick && sdk.getStateAge() <= 10_000), Infinity);
    });
    const end = live(ctx, life);
    const message = cast && rejected(end, startTick);
    if (message) throw new Error(message);
    const after = stock(end.inventory);
    if (Object.keys(delta).map(Number).some(id => (after[id] ?? 0) - (before[id] ?? 0) !== delta[id])) {
        throw new Reconcile('Furnace inventory changed unexpectedly');
    }
    auditEvent('milestone', 'falador-' + action, { tick: end.tick, lifeId: life, startTick, before, after });
    handoff(ctx, life, action);
}

async function openBank(ctx: ScriptContext, life: number) {
    const { bot } = ctx;
    const here = live(ctx, life);
    if (here.bank.isOpen && near(here, bank, 4)) return;
    if (here.bank.isOpen) await requireAction(bot.closeBank());
    if (live(ctx, life).shop.isOpen) await requireAction(bot.closeShop());
    if (live(ctx, life).interface.isOpen) await requireAction(bot.closeInterface());
    await clearInheritedUI(ctx, life);
    await reach(ctx, bank, 3, life);
    reportTaskActivity('Opening ' + bank.name);
    await requireAction(bot.openBank());
}

function atBank(ctx: ScriptContext, life: number) {
    const state = live(ctx, life);
    if (!state.bank.isOpen || !near(state, bank, 4)) throw new Reconcile('Reopen Falador East Bank');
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
        const material = [iron, coal, steel, balls, mould].includes(id);
        if (material) {
            await ctx.sdk.waitForCondition(s => !s.bank.isOpen || s.player?.lifeId !== life ||
                s.bank.items.some(i => i.id === id && i.count === expected), 3_000, { expectedTimeout: true });
        }
        const after = atBank(ctx, life);
        if ((after.inventory[id] ?? 0) !== (before.inventory[id] ?? 0) - amount ||
            (material && after.bank[id] !== expected)) throw new Reconcile('Recheck deposit');
        auditEvent('milestone', 'falador-deposit', { id, amount, banked: after.bank[id], tick: live(ctx, life).tick });
    }
}

async function loadBatch(ctx: ScriptContext, life: number, load: Stock) {
    for (const id of Object.keys(load).map(Number)) {
        const before = atBank(ctx, life);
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
        const held = before.inventory[id] ?? 0;
        const withdrawn = result.count - held;
        const after = atBank(ctx, life);
        if (result.shortage || (before.bank[id] ?? 0) - (after.bank[id] ?? 0) !== withdrawn) {
            throw new Reconcile('Recheck withdrawal of ' + name);
        }
        auditEvent('milestone', 'falador-source', {
            tick: live(ctx, life).tick, lifeId: life, id, itemId: id, source: withdrawn ? 'bank' : 'carried',
            held, withdrawn, count: result.count, bankBefore: before.bank[id] ?? 0, bankAfter: after.bank[id] ?? 0,
        });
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
    const stopCount = Number(process.env.RS_BENCH_STOP_COUNT ?? 1);
    if (stopCount !== 1 && stopCount !== 2) throw new Error('Expected one or two furnace steps.');
    let steelSteps = 0, castSteps = 0;
    // Without a numeric target, only output actually seen in the bank can
    // establish completion. Converted items can be lost en route.
    let delivered = false;
    let pendingDeposit: number | undefined;
    for (;;) {
        throwIfExecutionAborted();
        let life: number | undefined;
        try {
            const entry = live(ctx);
            life = entry.player.lifeId;
            const resume = target === undefined && near(entry, furnace, 2) && !entry.bank.isOpen;
            const carried = resume ? planFaladorBatch({ product, inventory: stock(entry.inventory), bank: {} }) : undefined;
            auditEvent('decision', 'falador-resume', {
                product, target, lifeId: life, state: auditEnabled && auditState(entry),
                step: carried?.count ? (carried.kind === 'cast' ? 'cast' : 'steel') : 'bank',
            });
            // A stock target needs a fresh bank count even when starting at the furnace.
            // Without a target we can use a carried recipe before returning to the bank.
            let batch = carried;
            if (!batch?.count) {
                await openBank(ctx, life);
                const initial = atBank(ctx, life);
                // A transaction can commit before the SDK loses its reply. Keep
                // that confirmed output until the rest of the deposit is clean.
                if (pendingDeposit !== undefined && (initial.bank[output] !== pendingDeposit || initial.inventory[output])) {
                    pendingDeposit = undefined;
                }
                batch = planFaladorBatch({ product, target, ...initial });
                // Preserve tools the next source actually needs. A successful replan
                // deposits them again before loading a full batch.
                if (target !== undefined && batch.reason) {
                    const state = live(ctx, life);
                    const keep = batch.reason === 'missing-mould' ? notes :
                        eligibleMiningPickaxes(state).find(pick => initial.inventory[pick.id])?.id;
                    if (keep !== undefined && batch.deposit[keep]) {
                        if (batch.deposit[keep] === 1) delete batch.deposit[keep];
                        else batch.deposit[keep]--;
                    }
                }
                auditEvent('decision', 'falador-batch', { product, target, batch });
                const deposited = batch.deposit[output] ?? 0;
                if (deposited) pendingDeposit = (initial.bank[output] ?? 0) + deposited;
                await deposit(ctx, life, batch.deposit);
                const confirmed = atBank(ctx, life).bank;
                const creditedDeposit = pendingDeposit !== undefined;
                if (creditedDeposit) {
                    if (confirmed[output] !== pendingDeposit) throw new Reconcile('Recheck output stock');
                    delivered = true;
                    pendingDeposit = undefined;
                    handoff(ctx, life, 'deposit', confirmed);
                    if (process.env.RS_BENCH_STOP === 'deposit') return;
                }
                const banked = confirmed[output] ?? 0;
                const complete = target !== undefined && banked >= target;
                const exhausted = batch.kind === 'blocked' && batch.reason === 'exhausted';
                if (!complete && target !== undefined && await advanceBankedRequirement(ctx,
                    productionRequirements(product, target, live(ctx, life)), bank, checkpoint,
                    productionIronReserve(product, target, live(ctx, life)))) {
                    live(ctx, life);
                    continue;
                }
                if (!complete && target !== undefined && batch.reason) {
                    requireSmithing(ctx, productionLevels[product]);
                    if (await ensureFaladorSupplies(ctx, { product, target, reason: batch.reason, checkpoint })) {
                        live(ctx, life);
                        continue;
                    }
                }
                if (complete || batch.kind === 'blocked' || batch.kind === 'finish') {
                    if (complete && !creditedDeposit && !(entry.bank.isOpen && near(entry, bank, 4))) {
                        handoff(ctx, life, 'load', confirmed);
                        if (process.env.RS_BENCH_STOP === 'load') return;
                    }
                    if (live(ctx, life).bank.isOpen) await requireAction(bot.closeBank());
                    live(ctx, life);
                    if (!complete && !(target === undefined && exhausted && delivered && banked > 0)) {
                        if (batch.reason === 'missing-mould') throw new Error('Cannonball casting requires an ammo mould.');
                        if (batch.kind === 'finish') throw new Reconcile('Verify bank stock again');
                        throw new Error('Insufficient supplies for ' + product + ' with ' + banked + ' banked.');
                    }
                    auditEvent('milestone', 'falador-finish', { product, target, banked });
                    handoff(ctx, life, 'finish', confirmed);
                    if (target !== undefined) reportBankStockTarget(banked, target, { item: output });
                    return;
                }
                requireSmithing(ctx, productionLevels[product]);
                await loadBatch(ctx, life, batch.load);
                const remaining = atBank(ctx, life).bank;
                await requireAction(bot.closeBank());
                handoff(ctx, life, 'load', remaining);
                if (process.env.RS_BENCH_STOP === 'load') return;
                await checkpoint?.();
            } else {
                requireSmithing(ctx, productionLevels[product]);
            }
            if (batch.kind !== 'cast') {
                for (let i = 0; i < batch.count; i++) {
                    await doFaladorFurnaceAction(ctx, 'steel', life);
                    if (++steelSteps >= stopCount) {
                        if (process.env.RS_BENCH_STOP === 'steel') return;
                    }
                }
            }
            if (product === 'cannonballs') {
                for (let i = 0; i < batch.count; i++) {
                    await doFaladorFurnaceAction(ctx, 'cast', life);
                    if (++castSteps >= stopCount) {
                        if (process.env.RS_BENCH_STOP === 'cast') return;
                    }
                }
            }
            await checkpoint?.();
        } catch (error) {
            throwIfExecutionAborted();
            if (error instanceof TaskUpdateAccepted) throw error;
            const state = sdk.getState();
            const changed = !state?.inGame || !state.player || state.player.isDead ||
                state.player.lifeId !== life || sdk.getStateAge() > 10_000;
            const message = error instanceof Error ? error.message : String(error);
            const tick = state?.tick;
            const evidence = { life, message, tick, lifeId: state?.player?.lifeId, state: state && auditState(state) };
            if (!changed && !(error instanceof Reconcile) && !/timed out|timeout/i.test(message)) {
                auditEvent('failure', 'falador-blocked', evidence);
                throw error;
            }
            auditEvent('setback', 'falador-reconcile', evidence);
            reportTaskActivity('Rechecking supplies and Falador progress');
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
