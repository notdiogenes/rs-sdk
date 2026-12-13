import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { createCombatAudit } from '../../../../sdk/combat-audit';
import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { mealCount } from '../../food';
import { buyShopSupply, ShopSupplyError, type ShopSupply } from '../../shop-supply';
import { ensureCoins, resolveItemSupply, type ItemSupplySource } from '../../supply-requirements';
import { availableQuestTarget } from '../quest-combat';
import { continueDialog, itemNamed, questPhase, travel, type QuestContext } from '../shared';
import { canUseCanifisOil, prepareHeroesEelKit, resolveEelBank } from './eel-kit';
import { continueHeroesSarimReturn, sarimReturnPosition } from './sarim-return';
import { freshHeroesState } from './state';

type State = Awaited<ReturnType<typeof freshHeroesState>>;
type Read = () => Promise<State>;
export const eelCount = (s: Pick<State, 'inventory'>, id: number) => countItems(s.inventory, id);
const herbLevel = (s: State) => s.skills.find(v => v.name === 'Herblore')?.level ?? 0;
const busy = (s: State) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen || s.modalInterface !== -1;
export const eelTick = (ctx: QuestContext, tick: number) => executionWait<void>(resolve =>
    ctx.sdk.onStateUpdate(s => { if (!s.inGame || s.player?.isDead || s.tick > tick) resolve(); }));

// Herblore may display a level-up dialogue on the same tick as the
// inventory delta. closeInterface only acts on a main interface.
export async function clearEelInterface(ctx: QuestContext, s: State) {
    throwIfExecutionAborted();
    if (s.dialog.isOpen || s.dialog.isWaiting) await continueDialog(ctx);
    else await ctx.bot.closeInterface();
}

export async function eelReader(ctx: QuestContext) {
    const entry = await freshHeroesState(ctx);
    const saved = [1579, 1583, 1584, 2148, 2149].map(id => [id, eelCount(entry, id)] as const);
    return async () => {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== entry.player.lifeId || s.questPoints !== entry.questPoints ||
            s.questJournal?.[7363] !== 'in-progress') throw new Error('Life or quest changed during lava eel preparation.');
        for (const [id, amount] of saved) if (eelCount(s, id) < amount)
            throw new Error('Lost protected Heroes’ Quest item ' + id);
        return s;
    };
}

export function eelHandoff(s: State, itemId: number, source: string) {
    const { player: p } = s;
    return { itemId, count: eelCount(s, itemId), source, lifeId: p.lifeId, tick: s.tick,
        questPoints: s.questPoints, position: { x: p.worldX, z: p.worldZ, level: p.level } };
}

// Every recipe operates on one unit in each exact slot. Do not resend a
// partially observed conversion, including a rod without its empty vial.
export async function eelRecipe(ctx: QuestContext, current: Read, source: string, inputs: number[],
    outputs: number[], level = 0) {
    const { sdk } = ctx;
    for (;;) {
        const s = await current();
        if (eelCount(s, outputs[0]!)) return true;
        if (inputs.some(id => !eelCount(s, id))) return false;
        if (level > 0 && herbLevel(s) < level) throw new Error('Need Herblore ' + level + ' for ' + source);
        if (busy(s)) {
            await clearEelInterface(ctx, s);
            if (busy(await current())) await eelTick(ctx, s.tick);
            continue;
        }
        const slot = (id: number) => s.inventory.find(i => i.id === id)!.slot;
        const ids = [...inputs, ...outputs];
        const counts = (state: State) => ids.map(id => eelCount(state, id));
        const before = counts(s);
        const expected = before.map((n, i) => n + (i < inputs.length ? -1 : 1));
        const first = slot(inputs[0]!);
        const sent = source === 'fill' ? await sdk.sendUseItemOnLoc(first, 3221, 3226, 879) :
            inputs.length === 1 ? await sdk.sendUseItem(first, 1) :
            await sdk.sendUseItemOnItem(first, slot(inputs[1]!));
        for (;;) {
            const now = await current();
            const after = counts(now);
            const done = expected.every((n, i) => n === after[i]);
            const changed = before.some((n, i) => n !== after[i]);
            if (done || now.tick >= s.tick + 6) {
                auditEvent(done ? 'milestone' : 'setback', 'heroes-eel-recipe', { source, ids, before, after,
                    tick: now.tick, previous: s.tick, lifeId: now.player.lifeId, success: sent.success, done });
                if (done) return true;
                if (changed) throw new Error('Unexpected inventory change during ' + source);
                break;
            }
            await eelTick(ctx, now.tick);
        }
    }
}

export function eelShop(ctx: QuestContext, current: Read, shop: ShopSupply): ItemSupplySource {
    return { id: shop.id, recover: error => error instanceof ShopSupplyError, async acquire() {
        const held = () => countItems(ctx.sdk.getInventory(), shop.itemId);
        const purchase = () => buyShopSupply(ctx, shop, () => Number(!held()), { fund: async target => {
            const s = await current();
            const keep = new RegExp(s.inventory.map(i => itemNamed(i.name).source).join('|'), 'i');
            await ensureCoins(ctx, target, { slots: 1 + Number(!eelCount(s, 995)), keep });
            await current();
        } });
        const before = await current();
        try {
            await purchase();
        } catch (error) {
            if (!(error instanceof ShopSupplyError) || error.reason !== 'no-effect') throw error;
            // Reopen once for a fresh quote. Never repeat a debited order or
            // a delayed receipt that arrived while closing the first shop.
            await eelTick(ctx, (await current()).tick);
            const now = await current();
            if (eelCount(now, shop.itemId)) return;
            if (eelCount(now, 995) !== eelCount(before, 995)) throw error;
            await purchase();
        }
        await current();
    } };
}

export function eelSpawn(ctx: QuestContext, current: Read, id: string, item: number, x: number, z: number): ItemSupplySource {
    return { id, async acquire() {
        await travel(ctx, x, z, 2);
        for (let attempt = 1; attempt <= 2; attempt++) {
            const pile = (await ctx.sdk.scanGroundItems(8)).find(g => g.id === item && g.x === x && g.z === z &&
                g.count > 0 && g.reachable === true);
            const s = await current();
            if (!pile || s.player.level !== 0 || eelCount(s, item) || s.inventory.length >= 28) return;
            const sent = await ctx.bot.pickupItem(pile);
            const now = await current();
            const acquired = eelCount(now, item);
            auditEvent(acquired ? 'check' : 'setback', 'heroes-eel-pile', { source: id, itemId: item, x, z,
                count: pile.count, reachable: pile.reachable, attempt, previous: s.tick, tick: now.tick,
                lifeId: now.player.lifeId, success: sent.success, acquired, state: auditState(now) });
            if (acquired || sent.success || attempt === 2) return;
            await eelTick(ctx, now.tick);
        }
    } };
}

const airRune = 556, lawRune = 563, telekineticGrab = 1168;

function vialSpellUnavailable(state: Pick<State, 'skills' | 'inventory'> | null): string | undefined {
    if (!state || (state.skills.find(skill => skill.name === 'Magic')?.level ?? 0) < 33) return 'Need Magic 33';
    if (!eelCount(state, airRune) || !eelCount(state, lawRune)) return 'Need air and law runes';
}

function entranaVial(ctx: QuestContext, current: Read, id: string, x: number, z: number): ItemSupplySource {
    return {
        id,
        unavailable: () => vialSpellUnavailable(ctx.sdk.getState()),
        async acquire() {
            // The vials are visible from the floor; the client cannot walk onto either spawn.
            await travel(ctx, x, z, 2);
            for (let attempt = 1; attempt <= 2; attempt++) {
                const pile = (await ctx.sdk.scanGroundItems(8)).find(g => g.id === 229 && g.x === x && g.z === z && g.count > 0);
                const before = await current();
                if (!pile || before.player.level !== 0 || vialSpellUnavailable(before) ||
                    eelCount(before, 229) || before.inventory.length >= 28) return;
                const sent = await ctx.sdk.sendSpellOnGroundItem(x, z, 229, telekineticGrab);
                let after = await current();
                while (sent.success && !eelCount(after, 229) && after.tick < before.tick + 8) {
                    await eelTick(ctx, after.tick);
                    after = await current();
                }
                const acquired = eelCount(after, 229);
                auditEvent(acquired ? 'check' : 'setback', 'heroes-eel-pile', {
                    source: id, itemId: 229, x, z, count: pile.count, reachable: pile.reachable, attempt,
                    method: 'telekinetic-grab', previous: before.tick, tick: after.tick, lifeId: after.player.lifeId,
                    success: sent.success, acquired, state: auditState(after),
                });
                if (acquired || sent.success) return;
                await eelTick(ctx, after.tick);
            }
        },
    };
}

// Require our own drop tile. An unrelated ground pile must not earn source credit.
export async function eelDrop(ctx: QuestContext, current: Read, id: number, types: number[]) {
    const { sdk, bot } = ctx;
    const initial = await current();
    if (id === 1582 && !canUseCanifisOil(initial)) return;
    if (initial.player.hp <= initial.player.maxHp * 0.7) {
        const food = initial.inventory.find(i => i.id !== 2149 && mealCount([i]));
        if (!food) throw new Error('Need food before gathering lava eel ingredients.');
        await bot.eatFood(food);
        await eelTick(ctx, initial.tick);
        return;
    }
    const old = (await sdk.scanGroundItems(12)).filter(i => i.id === id);
    const start = await current();
    const npc = types.map(t => availableQuestTarget(start, t)).find(n => n?.reachable && n.distance <= 10 &&
        n.optionsWithIndex.some(op => op.opIndex === 2 && /^attack$/i.test(op.text)));
    if (!npc || eelCount(start, id) || start.inventory.length >= 28 || start.player.level !== 0 ||
        (id === 1582 && !canUseCanifisOil(start))) return;
    type Kill = { targetType: string; targetId: number; targetIndex: number; x: number; z: number;
        tick: number; damage: number; level: number };
    let kill: Kill | undefined;
    const update = createCombatAudit((name, data) => {
        const k = data as Kill;
        if (name === 'combat-kill' && k.targetType === 'npc' && k.targetId === npc.id && k.targetIndex === npc.index &&
            k.tick >= start.tick && k.level === 0 && k.damage > 0) kill = k;
    });
    update(start);
    const off = sdk.onStateUpdate(update);
    try {
        await sdk.sendInteractNpc(npc.index, 2);
        for (;;) {
            const now = await current();
            update(now);
            if (kill) break;
            if (now.player.hp <= now.player.maxHp * 0.7 ||
                (now.tick >= start.tick + 6 && !now.player.combat.inCombat)) return;
            await eelTick(ctx, now.tick);
        }
    } finally { off(); }
    const { x, z, tick } = kill;
    if (old.some(g => g.x === x && g.z === z)) return;
    for (;;) {
        const drop = (await sdk.scanGroundItems(12)).find(g => g.id === id && g.x === x && g.z === z && g.reachable === true);
        const now = await current();
        if (eelCount(now, id)) return;
        if (drop) {
            await bot.pickupItem(drop);
            const after = await current();
            auditEvent('check', 'heroes-eel-drop', { npc: npc.id, index: npc.index, itemId: id, x, z,
                killTick: tick, tick: after.tick, lifeId: after.player.lifeId, acquired: eelCount(after, id) });
            return;
        }
        if (now.tick >= tick + 5) return;
        await eelTick(ctx, now.tick);
    }
}

export async function eelSupply(ctx: QuestContext, current: Read, id: number, sources: ItemSupplySource[]) {
    if ((await current()).inventory.length >= 28) await resolveEelBank(ctx, [], 1);
    await current();
    const result = await resolveItemSupply(ctx, { name: 'Heroes lava eel ' + id, itemId: id,
        count: () => countItems(ctx.sdk.getInventory(), id), sources });
    const s = await current();
    if (!eelCount(s, id)) await eelTick(ctx, s.tick);
    return result.source;
}

async function returnForVialSupplies(ctx: QuestContext, current: Read) {
    const location = sarimReturnPosition((await current()).player);
    if (location === 'entrana' || location === 'aboard') await continueHeroesSarimReturn(ctx);
}

async function water(ctx: QuestContext, current: Read) {
    if (eelCount(await current(), 227)) return;
    await resolveEelBank(ctx, [227, 229]);
    if (eelCount(await current(), 227)) return;
    if (!eelCount(await current(), 229)) {
        const shop = eelShop(ctx, current, {
            id: 'shop-herbloreshop', itemId: 229, npcId: 587, npc: /^Jatix$/i, tile: [2899, 3427],
        });
        await eelSupply(ctx, current, 229, [
            entranaVial(ctx, current, 'spawn-m43-52-0-56-15', 2808, 3343),
            entranaVial(ctx, current, 'spawn-m43-52-0-57-14', 2809, 3342),
            { ...shop, async acquire(missing) {
                await returnForVialSupplies(ctx, current);
                await shop.acquire(missing);
            } },
        ]);
    }
    await returnForVialSupplies(ctx, current);
    await eelSupply(ctx, current, 227, [
        { id: 'fill', unavailable: () => countItems(ctx.sdk.getInventory(), 229) ? undefined : 'No empty vial',
            async acquire() {
                await travel(ctx, 3221, 3226, 2);
                const loc = (await ctx.sdk.scanNearbyLocs(6)).find(l => l.id === 879 && l.x === 3221 && l.z === 3226);
                if (loc && (await current()).player.level === 0) await eelRecipe(ctx, current, 'fill', [229], [227]);
            } },
        eelShop(ctx, current, { id: 'shop-adventurershop', itemId: 227, npc: /^(Aemad|Kortan)$/i, tile: [2613, 3295] }),
    ]);
}

async function brew(ctx: QuestContext, current: Read) {
    if (!eelCount(await current(), 97)) {
        await resolveEelBank(ctx, [97, 255, 205]);
        let s = await current();
        if (!eelCount(s, 97) && !eelCount(s, 255)) {
            if (!eelCount(s, 205)) await eelSupply(ctx, current, 205, [
                { id: 'drop-druid', async acquire() {
                    await travel(ctx, 2897, 3429);
                    await eelDrop(ctx, current, 205, [14]);
                } },
                { id: 'drop-man', async acquire() {
                    await travel(ctx, 3221, 3219);
                    await eelDrop(ctx, current, 205, [1, 2, 3]);
                } },
            ]);
            if (!await eelRecipe(ctx, current, 'identify', [205], [255], 20)) return;
        }
        s = await current();
        if (!eelCount(s, 97)) {
            await water(ctx, current);
            if (!await eelRecipe(ctx, current, 'mix', [255, 227], [97], 22)) return;
        }
    }
    await eelRecipe(ctx, current, 'brew', [1581, 97], [1582], 25);
}

export async function prepareHeroesEelOil(ctx: QuestContext) {
    const current = await eelReader(ctx);
    const entry = await current();
    questPhase('heroes-eel-oil', { state: auditState(entry) }, 'Preparing blamish oil for the lava eel');
    if (!eelCount(entry, 1583)) throw new Error('Need the fire feather before preparing blamish oil.');
    let source = 'held';
    for (;;) {
        const s = await current();
        if (eelCount(s, 2149) || eelCount(s, 2148)) return prepareHeroesEelKit(ctx);
        if (eelCount(s, 1585) || eelCount(s, 1582)) {
            if (busy(s)) {
                await clearEelInterface(ctx, s);
                if (busy(await current())) await eelTick(ctx, s.tick);
                continue;
            }
            const item = eelCount(s, 1585) ? 1585 : 1582;
            const result = { ...eelHandoff(s, item, source), next: 'eel-rod' as const };
            auditEvent('milestone', 'heroes-eel-oil-ready', { ...result, state: auditState(s) });
            return result;
        }
        if (canUseCanifisOil(s) && (!eelCount(s, 1581) || herbLevel(s) < 25)) {
            source = 'canifis';
            await eelSupply(ctx, current, 1582, [
                { id: source, acquire: () => eelDrop(ctx, current, 1582, [1024, 1025, 1026, 1027, 1028, 1029]) },
            ]);
            continue;
        }
        if (!eelCount(s, 1581) || herbLevel(s) < 25) {
            const kit = await prepareHeroesEelKit(ctx, { reissue: !!eelCount(entry, 1581) });
            if (kit.source === 'canifis') continue;
            if (kit.next !== 'eel-oil') return kit;
            if (herbLevel(await current()) < 25) throw new Error('Need Herblore 25 or the Canifis oil route.');
        }
        source = 'brew';
        await brew(ctx, current);
    }
}
