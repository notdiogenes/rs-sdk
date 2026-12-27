import { auditEvent } from '../../sdk/audit-trace';
import { countItems } from '../../sdk/action-quantity';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { meleeWeaponScore } from '../melee-equipment';
import { questFood, questSkill } from './quests/quest-combat';
import { questPhase, travel, type QuestContext } from './quests/shared';
import { ensureQuestMeals } from './quest-meals';
import { resolveItemSupply } from './supply-sources';
import type { TaskCheckpoint } from './update-checkpoint';

const root = 225;
const axeIds = [6739, 1359, 1357, 1355, 1361, 1353, 1349, 1351];
const rangedGear = [857, 855, 861, 859, 863, 871, 864, 870];
export const rootSites = [[2908, 3291], [2445, 3359]] as const;
const hobgoblins = [122, 123];

export function betterRootWeapon<T extends { name: string }>(ctx: QuestContext, items: readonly T[]) {
    const worn = ctx.sdk.getEquipment().find(item => item.slot === 3);
    const attack = questSkill(ctx, 'Attack');
    const current = worn && !rangedGear.includes(worn.id)
        ? meleeWeaponScore(worn.name, attack) ?? (axeIds.includes(worn.id) ? 0 : Infinity) : 0;
    return items.flatMap(item => {
        const score = meleeWeaponScore(item.name, attack);
        return score !== undefined && score > current ? [{ item, score }] : [];
    }).sort((a, b) => b.score - a.score)[0]?.item;
}

async function equipRootWeapon(ctx: QuestContext) {
    const upgrade = betterRootWeapon(ctx, ctx.sdk.getInventory());
    if (upgrade) {
        const previous = ctx.sdk.getEquipment().find(item => item.slot === 3)?.name;
        const result = await ctx.bot.equipItem(upgrade);
        const equipped = ctx.sdk.getEquipment().some(item => item.slot === 3 && item.id === upgrade.id);
        auditEvent(equipped ? 'check' : 'setback', 'limpwurt-weapon', { item: upgrade.name, previous, equipped, result });
    }
}

// Bank transfers are handled by the item planner. A nearby drop can also
// be collected immediately when resuming at a camp with a partial load.
export async function acquireLimpwurtRoots(ctx: QuestContext, target: number, checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = ctx;
    const free = () => 28 - sdk.getInventory().length;
    const held = () => countItems(sdk.getInventory(), root);
    if (!Number.isSafeInteger(target) || target < 1 || target > 28) throw new Error('Invalid limpwurt root target.');
    if (held() >= target) return { count: held(), source: 'inventory' };
    if (sdk.isBankOpen()) {
        const result = await bot.closeBank();
        if (sdk.isBankOpen()) throw new Error(result.message);
    }
    const ranged = sdk.getEquipment().find(item => item.slot === 3 && rangedGear.includes(item.id));
    if (ranged) {
        const result = await bot.unequipItem(ranged);
        if (sdk.getEquipment().some(item => item.id === ranged.id)) throw new Error(result.message);
    }
    await equipRootWeapon(ctx);
    if (!sdk.getEquipment().some(item => item.slot === 3)) {
        const axe = sdk.getInventory().find(item => axeIds.includes(item.id));
        if (axe) await bot.equipItem(axe);
    }
    if (!free()) throw new Error('No free slot for a limpwurt root.');
    const resupply = async () => {
        await ensureQuestMeals(ctx, 4, { keep: /.*/, freeSlots: 1, checkpoint });
        const player = sdk.getState()?.player;
        if (!player || player.isDead) throw new Error('No living player at the root meal checkpoint.');
        for (const meal of sdk.getInventory().filter(item => questFood.test(item.name))) {
            if ((sdk.getState()?.player?.hp ?? 0) >= Math.ceil(player.maxHp * 0.5)) break;
            await bot.eatFood(meal);
            await sdk.waitForTicks(3);
        }
        if ((sdk.getState()?.player?.hp ?? 0) < Math.ceil(player.maxHp * 0.5))
            throw new Error('Unable to restore health for limpwurt collection.');
    };
    async function waitForCombatUpdate() {
        const tick = sdk.getState()!.tick;
        await sdk.waitForCondition(next => next.tick >= tick + 3);
    }
    async function collect(site: typeof rootSites[number]) {
        questPhase('limpwurt-roots', { site, target }, 'Collect limpwurt root drops from hobgoblins');
        await travel(ctx, site[0], site[1], 3);
        const life = sdk.getState()?.player?.lifeId;
        let idle = 0;
        let engagementsWithoutRoot = 0;
        while (held() < target && idle < 18) {
            throwIfExecutionAborted();
            await checkpoint?.();
            const p = sdk.getState()?.player;
            if (!p || p.isDead || p.lifeId !== life || sdk.getStateAge() > 10_000) throw new Error('Lost the character while collecting limpwurt roots.');
            if (p.hp < Math.ceil(p.maxHp * 0.6)) {
                const meal = sdk.getInventory().find(item => questFood.test(item.name));
                if (meal) await bot.eatFood(meal);
                else if (p.hp <= Math.max(12, Math.ceil(p.maxHp * 0.2))) {
                    auditEvent('setback', 'limpwurt-retreat', { site, hp: p.hp, roots: held() });
                    await resupply();
                    await travel(ctx, site[0], site[1], 3);
                    idle = 0;
                    continue;
                }
            }
            if (!free()) return;
            const state = sdk.getState();
            const combat = state?.player?.combat;
            const engaged = combat?.inCombat && combat.targetType === 'npc' &&
                state?.nearbyNpcs.some(npc => hobgoblins.includes(npc.id) && npc.index === combat.targetIndex && npc.hp !== 0);
            if (engaged) {
                await waitForCombatUpdate();
                continue;
            }
            const drops = (await sdk.scanGroundItems(12)).filter(item => item.reachable !== false);
            const drop = drops.find(item => item.id === root);
            if (drop) {
                const before = held();
                const pickup = await bot.pickupItem(drop);
                const after = held();
                auditEvent('check', 'ikov-limpwurt-drop', { itemId: drop.id, tile: [drop.x, drop.z], before, after, target, pickup });
                if (after > before) {
                    idle = 0;
                    engagementsWithoutRoot = 0;
                    continue;
                }
            }
            if (engagementsWithoutRoot >= 145) break;
            const weapon = free() > target - held() ? betterRootWeapon(ctx, drops) : undefined;
            if (weapon) {
                const pickup = await bot.pickupItem(weapon);
                if (pickup.success) await equipRootWeapon(ctx);
            }
            const cash = drops.find(item => item.id === 995);
            if (cash && (countItems(sdk.getInventory(), 995) || free() > target - held())) await bot.pickupItem(cash);
            const nearby = sdk.getNearbyNpcs();
            const targetNpc = nearby.filter(npc => hobgoblins.includes(npc.id) && npc.reachable !== false && !npc.inCombat && npc.hp !== 0)
                .sort((a, b) => a.id - b.id || a.distance - b.distance)[0];
            if (targetNpc) {
                engagementsWithoutRoot++;
                const action = await bot.attack(targetNpc, 3_000);
                auditEvent(action.success ? 'check' : 'setback', 'limpwurt-attack', {
                    site, index: targetNpc.index, weapon: sdk.getEquipment().find(item => item.slot === 3)?.name,
                    roots: held(), target, action,
                });
                idle = action.success ? 0 : idle + 1;
            } else idle++;
            await waitForCombatUpdate();
        }
    }
    const result = await resolveItemSupply(ctx, {
        name: 'Limpwurt root', itemId: root, target, count: held, checkpoint,
        sources: rootSites.map(([x, z], i) => ({
            id: 'hobgoblins-' + x + '-' + z,
            unavailable: () => !free() ? 'No free backpack slot' : undefined,
            acquire: () => collect(rootSites[i]!),
            recover: () => { throwIfExecutionAborted(); return sdk.getState()?.player?.isDead === false; },
        })),
    });
    if (result.shortage && free()) throw new Error('Missing limpwurt roots: ' + result.blocker);
    return result;
}
