import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { nextRequirement, type RequirementSource } from '../requirements';
import { flourShops } from './bread-baking';
import { onKaramja } from './bread-merchants';
import type { FoodSource } from './food';
import { cakeDropSources } from './food-cake-drops';
import { guildCakeTin, nearBrimhavenPirates } from './food-chef';
import { cookAtRange } from './food-cooking';
import { eggSources, milkSpawn } from './food-ingredients';
import { buyLocalFood, localFoodBlocker, type LocalFoodShop } from './food-merchants';
import { hasCakeReturn, returnForCake } from './food-remote';
import { buyFood } from './food-shop';
import { ensureVessel, VesselExchangeError } from './food-vessels';
import { collectFlour, lumbridgeMill } from './quests/flour';
import { questFood } from './quests/quest-combat';
import { prepareQuestStep, travel, useTogether, type QuestContext } from './quests/shared';
import { TaskUpdateAccepted } from './update-checkpoint';

const tin = 1887, raw = 1889, cake = 1891, burnt = 1903, bucket = 1925, milk = 1927, pot = 1931, flour = 1933, egg = 1944;
const recipe = [tin, flour, egg, milk];
const names = new Map([
    [raw, 'Uncooked cake'], [tin, 'Cake tin'], [flour, 'Pot of flour'], [egg, 'Egg'],
    [milk, 'Bucket of milk'], [bucket, 'Bucket'], [pot, 'Pot'], [1947, 'Grain'],
]);
type IngredientSource = RequirementSource<number, () => Promise<void>> & { blocked?: () => string | undefined };

/** Supply one cake. The meal planner recounts after each burn, interruption or successful bake. */
export function cakeSources(ctx: QuestContext, keep: RegExp,
    stock?: () => ReadonlyMap<number, number> | undefined, unavailable?: ReadonlyMap<string, string>): FoodSource[] {
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Cake preparation requires fresh state from the same living player.');
        }
        return s;
    }
    const count = (id: number) => countItems(state().inventory, id);
    const islandTin = () => !count(raw) && !count(tin) && count(milk) && count(egg) && count(flour) &&
        nearBrimhavenPirates(ctx);
    const blocked = () => (sdk.getSkill('Cooking')?.level ?? 0) < 40 ? 'Requires Cooking 40'
        : onKaramja(ctx) && !islandTin() && !hasCakeReturn(state()) ? 'Mainland range unavailable' : undefined;
    const protect = new RegExp(`${keep.source}|${questFood.source}|^(?:Bucket of wax|Coins|Chef's hat|${[...names.values()].join('|')})$`, 'i');
    const bank = { bank: 'nearest' as const, keep: protect };
    const reserve = async (slots: number) => {
        if (state().inventory.length + slots > 28) await prepareQuestStep(ctx, { ...bank, slots });
        state();
    };
    const shop = (id: string, itemId: number, npc: RegExp, tile: readonly [number, number]): IngredientSource => ({
        id, blocked: () => onKaramja(ctx) ? 'Off mainland' : count(995) ? undefined : 'No coins for trade',
        work: () => buyFood(ctx, { id, npc, tile, itemId }, () => Number(!count(itemId))),
    });

    // The Grand Tree grocers are on plane one. Only visit the specific nearby
    // merchant and require an actual payment and ingredient gain before mixing.
    const grocery = (key: 'heck' | 'hudo', itemId: typeof milk | typeof flour): IngredientSource => {
        const vendor = key === 'heck'
            ? { npcId: 603, npc: /^Heckel Funch$/i, tile: [2493, 3488] as const }
            : { npcId: 600, npc: /^Hudo$/i, tile: [2448, 3509] as const };
        const local: LocalFoodShop = { ...vendor, key, level: 1, itemId,
            id: (itemId === milk ? 'cake-milk-' : 'cake-flour-') + key };
        return { id: local.id, blocked: () => localFoodBlocker(ctx, local),
            work: () => buyLocalFood(ctx, local, () => Number(!count(itemId))) };
    };

    async function bake() {
        // Both a success and a burn return the cake tin in an additional slot.
        await reserve(1);
        if (!count(raw) || blocked()) throw new Error(blocked() ?? 'Need an uncooked cake.');
        const tins = count(tin);
        await cookAtRange(ctx, raw, cake, burnt);
        if (count(tin) !== tins + 1) throw new Error('Did not recover the cake tin after baking.');
    }

    async function mixAndBake() {
        if (blocked()) throw new Error(blocked());
        const buckets = 1 + Number(count(bucket) > 0 && keep.test('Bucket'));
        const pots = 1 + Number(count(pot) > 0 && keep.test('Pot'));
        const target = (id: number) => id === bucket ? buckets : id === pot ? pots : 1;
        const met = (id: number) => count(id) >= target(id);
        const missing = () => recipe.filter(id => !met(id));
        const request = (id: number) => ({ id, name: names.get(id)!, count: target(id) });
        const needed = (available: (id: number) => boolean) => {
            if (available(raw)) return [raw];
            const ids = missing().filter(available);
            if (!met(milk) && !available(milk) && !met(bucket) && available(bucket)) ids.push(bucket);
            if (!met(flour) && !available(flour)) ids.push(...[pot, 1947].filter(id => !met(id) && available(id)));
            return ids;
        };
        const snapshot = stock?.();
        const bankIds = snapshot && needed(id => (snapshot.get(id) ?? 0) > 0);
        if (!met(raw) && missing().length && unavailable?.has('cake-bank')) {
            auditEvent('decision', 'food-cake-skip', { source: 'cake-bank', itemId: raw,
                reason: unavailable.get('cake-bank'), state: auditFrame(state()) });
        } else if (!met(raw) && missing().length && !onKaramja(ctx) && (!bankIds || bankIds.length)) {
            const before = auditFrame(state());
            const planned: number[] = [];
            await prepareQuestStep(ctx, {
                ...bank, withdraw: [request(raw)], slots: bankIds?.length ?? missing().length,
                selectWithdrawals: entries => {
                    const ids = needed(id => entries.some(row => row.id === id && row.count > 0));
                    planned.push(...ids.slice(0, 28 - state().inventory.length));
                    return planned.map(request);
                },
            });
            auditEvent('check', 'food-cake-bank', { source: 'cake-bank', before, planned,
                carried: planned.map(id => ({ id, count: count(id) })), after: auditFrame(state()) });
        }
        if (met(raw)) return bake();

        const sources = new Map<number, IngredientSource[]>([
            [raw, [{ id: 'cake-mix', requires: recipe, work: async () => {
                if (blocked()) throw new Error(blocked());
                await returnForCake(ctx, flour);
                await useTogether(ctx, /^Egg$/i, /^Cake tin$/i);
                await sdk.waitForCondition(() => met(raw), 5_000, { expectedTimeout: true });
            } }]],
            [tin, [
                shop('tin-arhein', tin, /^Arhein$/i, [2803, 3430]),
                shop('tin-frenita', tin, flourShops[1].npc, flourShops[1].tile),
                { id: 'tin-guild', blocked: () => count(1949) && keep.test("Chef's hat")
                    ? 'Chef hat reserved' : undefined,
                    work: () => guildCakeTin(ctx, protect, stock?.(), unavailable) },
            ]],
            [flour, [
                ...flourShops.map(({ id, npc, tile }) => shop('cake-flour-' + id, flour, npc, tile)),
                grocery('hudo', flour),
                { id: 'cake-flour-razmire', blocked: () => {
                    const p = state().player!;
                    return p.level===0 && Math.max(Math.abs(p.worldX-3489),Math.abs(p.worldZ-3296))<=15 && hasCakeReturn(state())
                        ? undefined : 'Razmire requires local access and a mainland return';
                }, work: () => ensureVessel(ctx, flour, 1, { keep, unavailable }) },
                { id: 'cake-flour-mill', requires: [pot], work: async () => {
                    await returnForCake(ctx, pot);
                    await travel(ctx, lumbridgeMill.x, lumbridgeMill.z, 4);
                    if (!met(pot) || state().player!.level !== 0) throw new Error('No spare pot at the mill.');
                    await collectFlour(ctx, reserve);
                } },
                ...cakeDropSources(ctx, flour),
            ]],
            [pot, [{ id: 'cake-pot', work: () => ensureVessel(ctx, pot, pots, { keep, unavailable }) },
                ...cakeDropSources(ctx, pot)]],
            [egg, [...eggSources(ctx), ...cakeDropSources(ctx, egg)]],
            [bucket, [{ id: 'cake-bucket', work: () => ensureVessel(ctx, bucket, buckets, { keep, unavailable }) },
                ...cakeDropSources(ctx, bucket)]],
            [milk, [{ id: 'cake-milk', requires: [bucket], work: async () => {
                await returnForCake(ctx, bucket);
                await travel(ctx, 3255, 3288, 5);
                if (!met(bucket)) throw new Error('No spare bucket for milk.');
                const action = await bot.useItemOnNpc(/^Bucket$/i, /^Cow$/i);
                if (!action.success) throw new Error(action.message);
                await sdk.waitForCondition(() => met(milk), 5_000, { expectedTimeout: true });
            } }, grocery('heck', milk), grocery('hudo', milk), milkSpawn(ctx)]],
        ]);
        const failed = new Map<string, string>();
        while (!met(raw)) {
            const step = nextRequirement<number, IngredientSource>(raw, {
                key: String, met, sources: id => sources.get(id) ?? [],
                unavailable: (_, source) => !!unavailable?.has(source.id) || failed.has(source.id) || !!source.blocked?.(),
                onSkip: (path, reason) => {
                    const last = path.at(-1)!;
                    const source = sources.get(last.goal)?.find(s => s.id === last.source);
                    auditEvent('decision', 'food-cake-skip', { path, source: last.source, itemId: last.goal,
                        reason: unavailable?.get(last.source ?? '') ?? failed.get(last.source ?? '') ??
                            source?.blocked?.() ?? reason, state: auditFrame(state()) });
                },
            });
            if (!step) throw new Error('Missing cake ingredients: ' + missing().map(id => names.get(id)).join(', '));
            const { source, goal, path } = step;
            if (goal !== raw && source.id !== 'cake-milk') await reserve(1);
            if (met(goal)) continue;
            const before = count(goal), coins = count(995), start = auditFrame(state());
            let reason;
            try {
                await source.work();
            } catch (error) {
                state();
                if (error instanceof TaskUpdateAccepted || error instanceof VesselExchangeError || state().player?.level !== 0 ||
                    (source.id === 'tin-guild' && count(tin)) || ((goal === egg || goal === milk) && met(goal))) throw error;
                reason = String(error);
            }
            const after = count(goal);
            if (!met(goal)) {
                reason ??= 'No observed ingredient gain';
                failed.set(source.id, reason);
            }
            auditEvent(met(goal) ? 'milestone' : 'setback', 'food-cake-source', {
                source: source.id, itemId: goal, path, before, after, requested: target(goal) - before,
                acquired: after - before, remaining: Math.max(0, target(goal) - after), reason,
                coinsSpent: coins - count(995), state: start, resultState: auditFrame(state()),
            });
        }
        await bake();
    }

    return [
        { id: 'cake-oven', blocked: () => onKaramja(ctx) ? 'Mainland range unavailable' : blocked() ?? (count(raw) ? undefined : 'No carried uncooked cake'), work: bake },
        { id: 'cake-mix', blocked: () => blocked() ?? (count(raw) ? 'Already carrying an uncooked cake' : undefined), work: mixAndBake },
    ];
}
