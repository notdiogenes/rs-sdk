import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { onKaramja } from './bread-merchants';
import { fishingSites, guildToolSpawns } from './fish-sharks';
import type { FoodOptions, FoodSource } from './food';
import { cookAtRange, cookingRecipes } from './food-cooking';
import { buyLocalFood, leaveFishMarket, localFoodBlocker, rawFoodShops, type LocalFoodShop } from './food-merchants';
import { lootFromNpc, prepareQuestStep, readQuest, travel, type QuestContext } from './quests/shared';
import { resolveItemSupply } from './supply-sources';

// These are ordinary fishing supplies. A fire feather is never bait.
const names = { 309: 'Fly fishing rod', 314: 'Feather', 311: 'Harpoon', 301: 'Lobster pot' };
type Gear = keyof typeof names;
const northern = ['rellekka', 'misc', 'etc'];
const providers: Record<Gear, string[]> = {
    309: ['bank', 'gerrant', 'shilo', ...northern],
    314: ['bank', 'gerrant', 'shilo', 'shantay', 'guild', 'drop-chicken', ...northern],
    311: ['bank', 'gerrant', 'catherby', ...northern, 'spawn-2605-3396'],
    301: ['bank', 'gerrant', 'catherby', ...northern, 'spawn-2608-3397'],
};
const catchesByMethod = [
    { raw: 331, fishing: 30, tool: 309, option: 'Lure', catches: [331, 335] },
    { raw: 335, fishing: 20, tool: 309, option: 'Lure', catches: [331, 335] },
    { raw: 359, fishing: 35, tool: 311, option: 'Harpoon', catches: [359, 371] },
    { raw: 371, fishing: 50, tool: 311, option: 'Harpoon', catches: [359, 371] },
    { raw: 377, fishing: 40, tool: 301, option: 'Cage', catches: [377] },
    { raw: 383, fishing: 76, tool: 311, option: 'Harpoon', catches: [383] },
] as const;

function merchant(key: string, itemId: Gear, id: string): LocalFoodShop | undefined {
    const vendor = key === 'gerrant' ? { key, npcId: 558, npc: /^Gerrant$/i, tile: [3013, 3225] as const }
        : key === 'shantay' ? { key, npcId: 836, npc: /^Shantay$/i, tile: [3304, 3123] as const }
        : rawFoodShops.find(shop => shop.key === key);
    if (vendor) return { ...vendor, itemId, id, stackable: itemId === 314 };
}

export function fishingMealSources(ctx: QuestContext, keep: RegExp,
    stock: () => ReadonlyMap<number, number> | undefined, options: FoodOptions = {},
    observeBank = options.observeBank): FoodSource[] {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 ||
            s.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Fishing requires fresh state from the same living player.');
        return s;
    }
    const count = (id: number) => countItems(state().inventory, id);
    const fishing = () => sdk.getSkill('Fishing')?.level ?? 0;
    const cooking = () => sdk.getSkill('Cooking')?.level ?? 0;
    const bank = { bank: options.bank ?? 'nearest', observeBank, beforeBank: options.beforeBank,
        keep: new RegExp(keep.source + '|^(?:Fly fishing rod|Feather|Harpoon|Lobster pot|Coins)$', 'i') };
    function guild() {
        const p = state().player!;
        return p.level === 0 && p.worldX >= 2584 && p.worldX <= 2619 && p.worldZ >= 3394 &&
            p.worldZ <= 3426 && fishing() >= 68;
    }
    function farmBlocker() {
        const p = state().player!;
        if (p.level !== 0 || p.combat.inCombat || p.hp <= 4 || onKaramja(ctx)) return 'Unsafe chicken encounter';
    }
    async function tackle(itemId: Gear) {
        const before = count(itemId);
        const sources = providers[itemId].map(key => {
            const id = 'tackle-' + itemId + '-' + key;
            const shop = merchant(key, itemId, id);
            const visit = key === 'gerrant' || key === 'shantay' || key === 'catherby';
            function blocked() {
                if (key === 'bank') {
                    const known = stock();
                    if (known && !known.get(itemId)) return 'No banked ' + names[itemId];
                } else if (key === 'drop-chicken') return farmBlocker();
                else if (!shop) return guild() ? undefined : 'Requires Fishing Guild access';
                else if (!visit) return localFoodBlocker(ctx, shop);
                else if (onKaramja(ctx) || !count(995)) return 'Requires mainland coins';
            }
            return { id, unavailable() {
                const reason = options.unavailable?.get(id) ?? blocked();
                if (reason) auditEvent('decision', 'food-tackle-skip', {
                    source: id, itemId, reason, state: auditFrame(state()),
                });
                return reason;
            }, recover: () => !count(itemId), async acquire() {
                if (key === 'bank') {
                    await prepareQuestStep(ctx, { ...bank, withdraw: [{ id: itemId, name: names[itemId], count: 1 }] });
                } else if (key === 'drop-chicken') {
                    await travel(ctx, 3228, 3298, 3);
                    state();
                    await lootFromNpc(ctx, /^Feather$/i, /^Chicken$/i, 3228, 3298, 1, {
                        itemId, beforeAttack: async () => {
                            const reason = farmBlocker();
                            if (reason) throw new Error(reason);
                        },
                    });
                } else if (shop) {
                    if (visit) await travel(ctx, ...shop.tile, 3);
                    state();
                    await buyLocalFood(ctx, shop, () => Number(!count(itemId)));
                    if (count(itemId)) await leaveFishMarket(ctx, shop);
                } else {
                    const spawn = guildToolSpawns[itemId]!;
                    await travel(ctx, spawn.approachX ?? spawn.x, spawn.z, 1);
                    const item = (await sdk.scanGroundItems(5)).find(drop => drop.id === itemId &&
                        drop.x === spawn.x && drop.z === spawn.z && drop.reachable !== false);
                    if (!guild() || !item) throw new Error('Guild tool unavailable at ' + key);
                    const result = await bot.pickupItem(item);
                    auditEvent('check', 'food-tackle-pickup', { source: id, itemId, x: item.x, z: item.z,
                        result, state: auditFrame(state()) });
                    if (!result.success) throw new Error(result.message);
                }
            } };
        });
        const result = await resolveItemSupply(ctx, { name: 'fishing gear', itemId, count: () => count(itemId),
            sources, checkpoint: options.checkpoint });
        const after = count(itemId);
        if (!after || !before && !result.source) throw new Error('Missing ' + names[itemId]);
        auditEvent('check', 'food-tackle', { source: before ? 'held' : result.source,
            itemId, before, after, acquired: after - before, state: auditFrame(state()) });
    }

    // A spot may move during the approach. Never use the label alone to
    // distinguish tuna from shark, or give credit for just dispatching a cast.
    async function fish(spec: typeof catchesByMethod[number], source: string) {
        const { tool, raw, catches, option } = spec;
        const lure = tool === 309, shilo = onKaramja(ctx);
        const site = guild() ? fishingSites.guild : fishingSites.catherby;
        const npcId = lure ? (shilo ? 317 : 315) : site === fishingSites.guild ?
            (raw === 383 ? 313 : 312) : (raw === 383 ? 322 : 321);
        const points = lure ? [shilo ? { x: 2855, z: 2973 } : { x: 2716, z: 3531 }] : site.search;
        const find = () => state().nearbyNpcs.filter(n => n.id === npcId && n.reachable !== false &&
            n.optionsWithIndex.some(o => o.text.toLowerCase() === option.toLowerCase())).sort((a, b) => a.distance - b.distance)[0];
        const ids: readonly number[] = catches;
        let misses = 0;
        while (misses < Math.max(3, points.length)) {
            const point = points[misses % points.length]!;
            if (!find()) await travel(ctx, point.x, point.z, 2);
            if (!find()) await sdk.waitForTicks(3);
            const spot = find();
            if (!spot) { misses++; continue; }
            const op = spot.optionsWithIndex.find(o => o.text.toLowerCase() === option.toLowerCase())!;
            const start = state(), before = auditFrame(start);
            const baitBefore = count(314);
            if (!count(tool) || lure && !baitBefore || start.inventory.length >= 28 ||
                start.player!.level !== 0 || start.player!.combat.inCombat || fishing() < spec.fishing)
                throw new Error('Fishing requirements changed.');
            const initial = new Map(ids.map(item => [item, count(item)]));
            const delta = (item: number) => count(item) - initial.get(item)!;
            const action = await sdk.sendInteractNpc(spot.index, op.opIndex);
            if (!action.success) throw new Error(action.message);
            await sdk.waitForCondition(next => !next.inGame || !next.player || next.player.isDead ||
                next.player.lifeId !== life || next.player.combat.inCombat || ids.some(id => delta(id) > 0) ||
                !next.nearbyNpcs.some(n => n.index === spot.index && n.id === spot.id &&
                    (n.tileX ?? n.x) === (spot.tileX ?? spot.x) && (n.tileZ ?? n.z) === (spot.tileZ ?? spot.z)),
            35_000, { expectedTimeout: true }).catch(error => {
                if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            });
            const p = state().player!;
            if (p.combat.inCombat) throw new Error('Fishing interrupted by combat.');
            // End auto-fishing before committing a raw unit to the range.
            const stop = await sdk.sendWalk(p.worldX, p.worldZ, false);
            if (!stop.success) throw new Error(stop.message);
            await sdk.waitForTicks(1);
            const caught = ids.find(id => delta(id) > 0), baitAfter = count(314);
            if (!caught && baitBefore === baitAfter) { misses++; continue; }
            if (!caught || !count(tool) || baitBefore - baitAfter !== Number(lure) ||
                ids.some(id => delta(id) !== Number(id === caught)))
                throw new Error('Unverified catch or bait quantity.');
            auditEvent('check', 'food-fishing-catch', { source, raw, caught, tool, option, opIndex: op.opIndex,
                npcId, npcIndex: spot.index, baitBefore, baitAfter, before, after: auditFrame(state()) });
            if (caught === raw) return raw;
            // Preserve bycatch. When the last feather produced a different
            // cookable fish, use its own recipe and report that exact input.
            if (lure && !baitAfter) return caught;
            misses = 0;
        }
        throw new Error('No catch observed from ' + npcId);
    }

    return catchesByMethod.map(spec => {
        const { raw, tool } = spec;
        const id = 'fish-' + raw;
        const recipe = cookingRecipes.find(r => r.raw === raw)!;
        function blocked() {
            if (fishing() < spec.fishing) return 'Requires Fishing ' + spec.fishing;
            if (cooking() < recipe.level) return 'Requires Cooking ' + recipe.level;
            if (count(raw)) return 'Raw fish already carried';
            const p = state().player!;
            if (p.level !== 0 || p.combat.inCombat) return 'Unavailable fishing location';
            if (onKaramja(ctx) && (tool !== 309 || readQuest(ctx, 7376) !== 'complete' || count(995) < 40))
                return 'Requires Shilo Village access and return fare';
            if (tool === 309 && count(314) && keep.test(names[314])) return 'Feathers reserved';
        }
        return { id, blocked, async work() {
            const reason = blocked();
            if (reason) throw new Error(reason);
            const gear: Gear[] = tool === 309 ? [tool, 314] : [tool];
            const slots = 1 + gear.filter(item => !count(item)).length;
            if (state().inventory.length + slots > 28) await prepareQuestStep(ctx, { ...bank, slots });
            for (const item of gear) await tackle(item);
            const caught = await fish(spec, id);
            const actual = cookingRecipes.find(r => r.raw === caught)!;
            const after = count(caught);
            if (after !== 1 || cooking() < actual.level) throw new Error('No single cookable catch.');
            auditEvent('check', 'food-cooking-input', { source: id, raw: caught, cooked: actual.cooked,
                before: 0, after, requested: 1, acquired: 1, path: [id, caught, actual.cooked], state: auditFrame(state()) });
            await cookAtRange(ctx, caught, actual.cooked, actual.burnt);
        } };
    });
}
