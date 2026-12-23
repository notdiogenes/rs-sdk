import { itemCount } from '../../sdk/item-requirements';
import { fishRecipes } from '../../sdk/fish-recipes';
import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { ovens } from './bread-baking';
import { onKaramja } from './bread-merchants';
import type { FoodSource } from './food';
import { buyFood } from './food-shop';
import { questFood } from './quests/quest-combat';
import { itemNamed, lootFromNpc, prepareQuestStep, travel, type QuestContext } from './quests/shared';
import { TaskUpdateAccepted } from './update-checkpoint';

// skill_cooking/configs/cooking_source/cooking_generic.dbrow, in fallback order.
const recipes = [
    { raw: 2132, cooked: 2142, burnt: 2146, level: 1, name: 'Raw beef' },
    { raw: 2138, cooked: 2140, burnt: 2144, level: 1, name: 'Raw chicken' },
    fishRecipes.salmon, fishRecipes.trout, fishRecipes.tuna, fishRecipes.swordfish,
    fishRecipes.lobster, fishRecipes.shark,
] as const;
type Recipe = typeof recipes[number];

function checkLife({ sdk }: QuestContext) {
    const life = sdk.getState()?.player?.lifeId;
    return () => {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Cooking requires fresh state from the same living player.');
        }
        return s.player;
    };
}

/** Observe the conversion independently of the action acknowledgement. */
export function cookingReceipt(before: readonly { id: number; count: number }[],
    after: readonly { id: number; count: number }[], recipe: { raw: number; cooked: number; burnt: number }) {
    const delta = (id: number) => itemCount(after, id) - itemCount(before, id);
    return { consumed: -delta(recipe.raw), acquired: delta(recipe.cooked), burned: delta(recipe.burnt) };
}

/** Try another range only while the same raw unit is still available. */
export async function cookAtRange(ctx: QuestContext, raw: number, cooked: number, burnt: number): Promise<void> {
    const { bot, sdk } = ctx;
    const player = checkLife(ctx);
    const start = player();
    const distance = ([x, z]: readonly [number, number]) =>
        Math.max(Math.abs(start.worldX - x), Math.abs(start.worldZ - z));
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const before = count(raw), meals = count(cooked), waste = count(burnt);
    if (!before) throw new Error(`Missing raw item ${raw}.`);
    for (const tile of [...ovens].sort((a, b) => distance(a) - distance(b))) {
        let reason: string | undefined;
        try {
            await travel(ctx, ...tile, 2);
            player();
            const range = (await sdk.scanNearbyLocs(8)).find(loc =>
                loc.id === 2728 && loc.level === 0 && loc.x === tile[0] && loc.z === tile[1]);
            player();
            const item = sdk.getInventory().find(i => i.id === raw);
            if (!range) throw new Error('Range unavailable.');
            if (!item || count(raw) !== before) throw new Error('Raw stock changed during travel.');
            const result = await bot.useItemOnLoc(item, range);
            player();
            if (!result.success) reason = result.message;
            if (count(raw) === before && result.success) {
                await sdk.waitForCondition(() => count(raw) < before, 8_000, { expectedTimeout: true });
            }
        } catch (error) {
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = String(error);
        }
        player();
        const consumed = before - count(raw), acquired = count(cooked) - meals, burned = count(burnt) - waste;
        const success = consumed === 1 && acquired === 1;
        auditEvent(success ? 'milestone' : 'setback', 'food-cooking', {
            raw, cooked, burnt, requested: 1, tile, consumed, acquired, burned, reason, state: auditFrame(sdk.getState()),
        });
        if (success) return;
        if (burned > 0) throw new Error(`Burned ${raw} while cooking ${cooked}.`);
        if (consumed || acquired) throw new Error(`Could not verify one ${raw} converted to ${cooked}.`);
    }
    throw new Error(`No available range cooked ${raw}.`);
}

export function cookingSources(ctx: QuestContext, keep: RegExp,
    stock?: () => ReadonlyMap<number, number> | undefined): FoodSource[] {
    const { sdk } = ctx;
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const protect = new RegExp(`${keep.source}|${questFood.source}|^(?:Coins|Bucket of wax)$`, 'i');
    let snapshot = stock?.(), observed = snapshot;
    const bank = () => {
        // A new shared bank visit supersedes our last ingredient withdrawal.
        const latest = stock?.();
        if (latest !== snapshot) observed = snapshot = latest;
        return observed;
    };
    const level = () => sdk.getSkill('Cooking')?.level ?? 0;
    function source(id: string, recipe: Recipe, unavailable: () => string | undefined,
        getRaw: (check: ReturnType<typeof checkLife>) => Promise<void>): FoodSource {
        const { raw, cooked, burnt } = recipe;
        const blocked = () => {
            if (level() < recipe.level) return `Requires Cooking ${recipe.level}.`;
            if (onKaramja(ctx)) return 'Mainland range unavailable.';
            return unavailable();
        };
        return { id, blocked, work: async () => {
            const check = checkLife(ctx);
            check();
            const reason = blocked();
            if (reason) throw new Error(reason);
            const before = count(raw);
            if (!before) await getRaw(check);
            check();
            const after = count(raw);
            auditEvent(after ? 'check' : 'setback', 'food-cooking-input', {
                source: id, raw, cooked, before, after, requested: Number(!before), acquired: after - before,
                path: [id, raw, cooked], state: auditFrame(sdk.getState()),
            });
            if (!after) throw new Error(`No ${recipe.name} obtained from ${id}.`);
            if (level() < recipe.level) throw new Error(`Requires Cooking ${recipe.level}.`);
            await cookAtRange(ctx, raw, cooked, burnt);
        } };
    }

    // One bank observation covers all recipes, even when the caller did not visit a bank.
    const stocked = recipes.map(recipe => {
        const { raw, name } = recipe;
        return source(`cook-${raw}`, recipe, () => {
            if (count(raw)) return;
            const known = bank();
            if (known && !known.get(raw)) return `No carried or banked ${name}.`;
            if (!known && recipes.some(r => level() >= r.level && count(r.raw))) return 'Other raw food already carried.';
        }, () => prepareQuestStep(ctx, {
            bank: 'nearest', keep: protect, withdraw: [{ id: raw, name, count: 1 }],
            observeBank: rows => { observed = new Map(rows.map(row => [row.id, row.count])); },
        }));
    });
    const merchant = (recipe: Recipe, local: boolean) => {
        const { raw } = recipe;
        const id = (local ? 'gerrant-' : 'wydin-') + raw;
        const npc = local ? /^Gerrant$/i : /^Wydin$/i;
        const tile = local ? [3013, 3225] as const : [3014, 3204] as const;
        return source(id, recipe, () => {
            if (count(raw)) return 'Raw ingredient already carried.';
            if (!count(995)) return 'No coins for raw food.';
            // Only check Gerrant for player-sold fish when he is already nearby.
            if (local && !sdk.getState()?.nearbyNpcs.some(n => n.id === 558 && n.reachable !== false)) {
                return 'Gerrant not nearby.';
            }
        }, () => buyFood(ctx, { id, npc, tile, itemId: raw }, () => Number(!count(raw))));
    };
    const farm = (id: 'cow' | 'chicken', recipe: Recipe, x: number, z: number) => {
        const { raw, name } = recipe;
        const unsafe = () => {
            const player = sdk.getState()?.player;
            if (!player || player.isDead || player.hp <= 4 || player.combat.inCombat) return 'Unsafe farm encounter.';
        };
        return source(id, recipe, () => count(raw) ? 'Raw ingredient already carried.' : unsafe(), async check => {
            await travel(ctx, x, z, 3);
            check();
            await lootFromNpc(ctx, itemNamed(name), itemNamed(id), x, z, 1, {
                itemId: raw,
                beforeAttack: async () => {
                    check();
                    const reason = unsafe();
                    if (reason) throw new Error(reason);
                },
            });
        });
    };
    return [
        ...stocked,
        merchant(recipes[0], false), merchant(recipes[1], false),
        ...[335, 331, 359, 377, 371].map(raw => merchant(recipes.find(r => r.raw === raw)!, true)),
        farm('cow', recipes[0], 3243, 3295), farm('chicken', recipes[1], 3228, 3298),
    ];
}
