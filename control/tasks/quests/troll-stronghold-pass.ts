import { auditEvent } from '../../../sdk/audit-trace';
import { PRAYER_INDICES, PRAYER_LEVELS } from '../../../sdk/types';
import { position, travel, type Tile } from './burthorpe-quest';
import { questFood, questSkill, withQuestProtection } from './quest-combat';
import { questPhase, type QuestContext } from './shared';

const missiles = 'protect_from_missiles';
export const missilePrayerLevel = PRAYER_LEVELS[PRAYER_INDICES[missiles]]!;
// Sixteen points cover about 48 seconds of the overhead at its base drain rate.
export const crossingPrayerPoints = 16;
export const prayerPotion = /^prayer potion\([1-4]\)$/i;

// The approach and exit sit outside the eight-tile attack range of the five
// throwers in m45_57. The waypoints follow the traversable northern bend.
const eastApproach: Tile = [2913, 3688];
const westExit: Tile = [2876, 3693];
const crossing: readonly Tile[] = [[2905, 3699], [2897, 3702], [2886, 3702], westExit];
const volleyDamage = 5 * 7; // Five throwers, seven damage per rock.
const recoveryFood = 8;
const recoveryHp = 2 * volleyDamage;

// Keep the player moving towards a known safe exit. A bounded local walk
// lets us recheck HP/Prayer even when pathfinding or an action receipt stalls.
async function walkExposed(ctx: QuestContext, tile: Tile, life: NonNullable<ReturnType<typeof position>>['lifeId'], protectedNow: () => boolean) {
    let stalls = 0;
    for (;;) {
        const p = position(ctx);
        if (!p || p.isDead || p.lifeId !== life) throw new Error('Player changed while crossing Trollheim.');
        if (p.worldX === tile[0] && p.worldZ === tile[1]) return;
        if (!protectedNow() && p.hp <= Math.min(recoveryHp, Math.ceil(p.maxHp * 0.7))) {
            const food = ctx.sdk.findInventoryItem(questFood);
            if (food) {
                const result = await ctx.bot.eatFood(food, { urgent: true });
                auditEvent('check', 'troll-stronghold-pass-food', {
                    outcome: result.success ? 'complete' : 'unconfirmed', before: p.hp, after: position(ctx)?.hp,
                });
            }
        }
        const before = position(ctx);
        if (!before || before.isDead || before.lifeId !== life) throw new Error('Player changed while healing in Trollheim.');
        const beforeX = before.worldX, beforeZ = before.worldZ;
        await ctx.bot.walkTo(tile[0], tile[1], 0, { timeout: 2000 });
        const after = position(ctx);
        if (!after || after.isDead || after.lifeId !== life) throw new Error('Player changed while crossing Trollheim.');
        if (after.worldX !== beforeX || after.worldZ !== beforeZ) stalls = 0;
        else if (++stalls >= 5) throw new Error('Trollheim crossing made no progress towards ' + tile.join(', ') + '.');
    }
}

async function restoreCrossingPrayer(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    for (let dose = 0; dose < 4; dose++) {
        const before = sdk.getPrayerState()?.prayerPoints ?? 0;
        if (before >= crossingPrayerPoints) return;
        const potion = sdk.findInventoryItem(prayerPotion);
        if (!potion) return;
        const eaten = await bot.eatFood(potion, { urgent: true });
        const restored = eaten.success && (sdk.getPrayerState()?.prayerPoints ?? 0) > before;
        auditEvent('check', 'troll-stronghold-pass-prayer', {
            outcome: restored ? 'complete' : 'unconfirmed', before, after: sdk.getPrayerState()?.prayerPoints,
        });
        if (!restored) return;
        if ((sdk.getPrayerState()?.prayerPoints ?? 0) < crossingPrayerPoints) await sdk.waitForTicks(3);
    }
}

async function eatBeforeThrowers(ctx: QuestContext, topUp = false) {
    while (true) {
        const player = position(ctx);
        if (!player || player.isDead) throw new Error('The character is unavailable or has died.');
        if (player.hp > Math.max(volleyDamage, Math.ceil(player.maxHp * 0.7)) || player.hp >= player.maxHp) return;
        const hp = player.hp;
        const food = ctx.sdk.findInventoryItem(questFood);
        if (!food || !(await ctx.bot.eatFood(food)).success || !topUp) return;
        const after = position(ctx);
        if (!after || after.isDead || after.lifeId !== player.lifeId) throw new Error('Player changed while eating before the pass.');
        if (after.hp <= hp) return;
        if (after.hp <= Math.max(volleyDamage, Math.ceil(player.maxHp * 0.7))) await ctx.sdk.waitForTicks(3);
        else return;
    }
}

export async function crossThrowerTrolls(ctx: QuestContext, direction: 'west' | 'east' = 'west') {
    const { sdk } = ctx;
    const start = position(ctx);
    if (!start || start.isDead) throw new Error('The character is unavailable or has died.');
    const eastward = direction === 'east';
    if (eastward ? (start.worldX >= eastApproach[0] && start.worldZ <= eastApproach[1]) ||
        (start.worldX >= 2908 && start.worldZ < eastApproach[1]) : start.worldX <= westExit[0]) return;

    const approachingFromCave = !eastward && start.worldX >= 2908 && start.worldZ < eastApproach[1];
    if (approachingFromCave) await travel(ctx, eastApproach, 0);
    const onEntrySide = eastward ? start.worldX <= westExit[0] :
        approachingFromCave || (start.worldX >= 2911 && start.worldZ <= 3690);
    if (eastward && onEntrySide) await travel(ctx, westExit, 0);
    const waypoints: readonly Tile[] = eastward ? [...crossing.slice(0, -1)].reverse().concat([eastApproach]) : crossing;
    const exit = eastward ? eastApproach : westExit;
    const canPray = questSkill(ctx, 'Prayer') >= missilePrayerLevel;
    questPhase('troll-stronghold-throwers', 'Cross the Trollheim thrower-troll pass');

    if (canPray) await restoreCrossingPrayer(ctx);
    const points = sdk.getPrayerState()?.prayerPoints ?? 0;
    // A depleted retreat must not require an inaccessible altar on the far
    // side. An outbound attempt still requires enough Prayer when eligible.
    const foodBackedRetreat = eastward && points < crossingPrayerPoints;
    if (canPray && onEntrySide && points < crossingPrayerPoints && !foodBackedRetreat) {
        throw new Error(`Bring a Prayer potion or replenish Prayer before crossing Trollheim (need ${crossingPrayerPoints} points, have ${points}).`);
    }
    if (onEntrySide && canPray && !eastward) {
        // Protection covers the rocks, not incoming melee on either side.
        await eatBeforeThrowers(ctx, true);
        const ready = position(ctx);
        if (!ready || ready.isDead || ready.lifeId !== start.lifeId || ready.hp <= Math.min(volleyDamage, ready.maxHp - 1)) {
            throw new Error('Not enough health to enter the protected Trollheim crossing.');
        }
    }
    if (onEntrySide && (!canPray || foodBackedRetreat)) {
        await eatBeforeThrowers(ctx, true);
        const p = position(ctx);
        if (!p || p.isDead || p.lifeId !== start.lifeId) throw new Error('Player changed preparing for Trollheim.');
        if (foodBackedRetreat ? p.hp <= recoveryHp || sdk.countInventoryItems(questFood) < recoveryFood :
            p.hp <= volleyDamage || sdk.countInventoryItems(questFood) < 4) {
            throw new Error(foodBackedRetreat
                ? 'Unprotected Trollheim retreat needs over 70 Hitpoints and at least eight pieces of food.'
                : 'Crossing Trollheim below 40 Prayer needs over 35 Hitpoints and at least four pieces of food.');
        }
    }

    await withQuestProtection(ctx, [missiles], async () => {
        const protectedNow = () => {
            const prayer = sdk.getPrayerState();
            return !!prayer && prayer.prayerPoints > 0 && prayer.activePrayers[PRAYER_INDICES[missiles]] === true;
        };
        auditEvent('check', 'troll-stronghold-pass-crossing', {
            outcome: protectedNow() ? 'protected' : foodBackedRetreat ? 'food-backed-retreat' : 'unprotected', from: position(ctx), exit, direction,
            prayerLevel: questSkill(ctx, 'Prayer'), prayerPoints: sdk.getPrayerState()?.prayerPoints,
        });
        if (canPray && onEntrySide && !foodBackedRetreat && !protectedNow()) {
            throw new Error('Could not verify Protect from Missiles before crossing Trollheim.');
        }
        for (const tile of waypoints) {
            // Resume in either direction without retracing the exposed bend.
            const x = position(ctx)?.worldX;
            if (x !== undefined && (eastward ? x > tile[0] : x < tile[0])) continue;
            await walkExposed(ctx, tile, start.lifeId, protectedNow);
        }
        const landed = position(ctx);
        if (!landed || landed.isDead || landed.lifeId !== start.lifeId ||
            (eastward ? landed.worldX < exit[0] || landed.worldZ > exit[1] : landed.worldX > exit[0])) {
            throw new Error('Could not confirm the Trollheim pass exit.');
        }
        auditEvent('check', 'troll-stronghold-pass-exit', { outcome: 'complete', direction,
            health: landed.hp, lifeId: landed.lifeId, prayerPoints: sdk.getPrayerState()?.prayerPoints });
    });
}

