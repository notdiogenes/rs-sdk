import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { pickUpCombatProjectile, scanCombatProjectiles } from '../../combat-projectiles';
import { resolveItemSupply } from '../supply-sources';
import { smithThrowingKnives, throwingKnifeIds as knives, throwingKnivesHeld, withdrawThrowingKnives } from '../throwing-knives';
import { availableQuestTarget, questSkill } from './quest-combat';
import { questPhase, travel, type QuestContext } from './shared';
import { foodItem, ikovKnifeOptions, prepareIkovRangedLoadout } from './temple-of-ikov-supplies';

export const ikovWarriorRangedLevel = 40;
const trainingStock = 100;
const trainingReserve = 8;
const varrockSouthRoad = [3222, 3370] as const;
const chickenPen = [3233, 3297] as const;
const chickenTypes = [41, 1017];

export async function recoverIkovProjectiles(ctx: QuestContext, ids: readonly number[], radius: number, limit = Infinity) {
    const piles = await scanCombatProjectiles(ctx, new Set(ids), radius);
    let recovered = 0;
    for (const pile of piles.slice(0, limit)) {
        const { action, recovered: gained } = await pickUpCombatProjectile(ctx, pile);
        recovered += gained;
        auditEvent(gained > 0 ? 'check' : 'setback', 'ikov-recover-projectiles', {
            id: pile.id, tile: [pile.x, pile.z], action, recovered: gained,
        });
    }
    return recovered;
}

async function trainWithKnives(ctx: QuestContext, ready: () => boolean) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const xp = () => sdk.getSkill('Ranged')?.experience ?? 0;
    const startXp = xp();
    let recovered = 0;
    let lastLevel = questSkill(ctx, 'Ranged');
    const equipped = () => sdk.getEquipment().find(item => knives.includes(item.id) && item.count > 0);
    function state() {
        throwIfExecutionAborted();
        const current = sdk.getState();
        if (!current?.inGame || !current.player || current.player.isDead || current.player.lifeId !== life) {
            throw new Error('Lost the character during Temple of Ikov Ranged training.');
        }
        return current;
    }
    const report = () => questPhase('temple-of-ikov-ranged-training', { level: questSkill(ctx, 'Ranged'), target: ikovWarriorRangedLevel },
        `Train Ranged with throwing knives (${questSkill(ctx, 'Ranged')}/${ikovWarriorRangedLevel})`);

    report();
    const start = state().player!;
    if (start.worldZ >= 3365 && start.worldX >= 3092 && start.worldX < 3215) {
        // Stay east of the Champions' Guild entrance when coming from west Varrock.
        await travel(ctx, ...varrockSouthRoad, 2);
    }
    await travel(ctx, ...chickenPen, 0);
    while (!ready() && throwingKnivesHeld(ctx) >= trainingReserve) {
        state();
        const worn = equipped();
        if (!worn || worn.count < trainingReserve) {
            const spare = sdk.getInventory().filter(item => knives.includes(item.id))
                .sort((a, b) => Number(b.id === worn?.id) - Number(a.id === worn?.id) || b.count - a.count)[0];
            if (spare && (!worn || spare.id === worn.id || spare.count > worn.count)) {
                const result = await bot.equipItem(spare);
                if (!result.success && !equipped()) throw new Error(`Could not equip training knives: ${result.message}`);
            }
        }
        if (!equipped()) {
            await sdk.waitForTicks(2);
            recovered += await recoverIkovProjectiles(ctx, knives, 8);
            continue;
        }
        const combat = sdk.getState()?.combatStyle;
        const rapid = combat?.styles.find(style => style.type === 'Rapid');
        if (rapid && combat?.currentStyle !== rapid.index) {
            const action = await sdk.sendSetCombatStyle(rapid.index);
            if (action.success) await sdk.waitForTicks(1);
        }
        const current = state();
        const target = chickenTypes.map(id => availableQuestTarget(current, id))
            .filter(npc => npc !== undefined)
            .sort((a, b) => a.distance - b.distance)[0];
        if (!target) {
            await travel(ctx, ...chickenPen, 2);
            await sdk.waitForTicks(4);
            continue;
        }
        const attack = await bot.attack(target, 4_000);
        if (!attack.success) {
            state();
            auditEvent('setback', 'ikov-ranged-training-attack', { target: target.index, attack });
            await sdk.waitForTicks(2);
            continue;
        }

        let lastShot = state().tick;
        let previous = throwingKnivesHeld(ctx);
        while (!ready() && (equipped()?.count ?? 0) > 2) {
            const frame = state();
            const p = frame.player!;
            const live = frame.nearbyNpcs.find(npc => npc.index === target.index && npc.id === target.id);
            if (!live || live.hp === 0) break;
            const held = throwingKnivesHeld(ctx);
            if (held !== previous) {
                lastShot = frame.tick;
                previous = held;
            }
            if (frame.tick - lastShot >= 12) break;
            if (p.hp <= Math.max(3, Math.ceil(p.maxHp * 0.45))) {
                const food = sdk.getInventory().find(foodItem);
                if (food) await bot.eatFood(food);
            }
            await sdk.waitForTicks(1);
        }

        // Delayed projectile drops can appear after the target disappears.
        await sdk.waitForTicks(2);
        recovered += await recoverIkovProjectiles(ctx, knives, 8);
        const level = questSkill(ctx, 'Ranged');
        if (level !== lastLevel) {
            lastLevel = level;
            report();
        }
    }
    auditEvent('check', 'ikov-ranged-training-batch', { xpGained: xp() - startXp, recovered, knives: throwingKnivesHeld(ctx) });
}

export async function ensureIkovWarriorRanged(ctx: QuestContext, leaveTemple: () => Promise<void>) {
    const ready = () => questSkill(ctx, 'Ranged') >= ikovWarriorRangedLevel;
    if (ready()) return;
    await leaveTemple();
    await prepareIkovRangedLoadout(ctx);

    const options = ikovKnifeOptions(ctx);
    let bankMayHaveKnives = true;
    while (!ready()) {
        throwIfExecutionAborted();
        const supply = await resolveItemSupply(ctx, {
            name: 'Ikov training knives', target: trainingReserve, count: () => throwingKnivesHeld(ctx),
            sources: [
                { id: 'withdraw-training-knives', unavailable: () => bankMayHaveKnives ? undefined : 'Bank exhausted',
                    async acquire() {
                        const result = await withdrawThrowingKnives(ctx, trainingStock, options);
                        bankMayHaveKnives = result.acquired > 0 && result.hasMore;
                    } },
                { id: 'smith-training-knives', acquire: () => smithThrowingKnives(ctx, trainingStock, options) },
            ],
        });
        if (supply.shortage) throw new Error('Could not resolve Ranged training supplies for the Fire Warrior.');
        await trainWithKnives(ctx, ready);
    }
    auditEvent('milestone', 'ikov-warrior-ranged-ready', { ranged: questSkill(ctx, 'Ranged'), knives: throwingKnivesHeld(ctx) });
}
