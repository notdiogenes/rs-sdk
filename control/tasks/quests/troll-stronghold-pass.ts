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

async function restoreCrossingPrayer({ sdk }: QuestContext) {
    const before = sdk.getPrayerState()?.prayerPoints ?? 0;
    if (before >= crossingPrayerPoints) return;
    const potion = sdk.findInventoryItem(prayerPotion);
    const drink = potion?.optionsWithIndex.find(option => /^drink$/i.test(option.text));
    if (!potion || !drink) return;
    const sent = await sdk.sendUseItem(potion.slot, drink.opIndex);
    const restored = sent.success &&
        !!(await sdk.waitForCondition(state => state.prayers.prayerPoints > before, 5000, { expectedTimeout: true }).catch(() => null));
    auditEvent('check', 'troll-stronghold-pass-prayer', {
        outcome: restored ? 'complete' : 'unconfirmed', before, after: sdk.getPrayerState()?.prayerPoints,
    });
}

async function eatBeforeThrowers(ctx: QuestContext, topUp = false) {
    while (true) {
        const player = position(ctx);
        if (!player || player.isDead) throw new Error('The character is unavailable or has died.');
        if (player.hp > Math.max(volleyDamage, Math.ceil(player.maxHp * 0.7)) || player.hp >= player.maxHp) return;
        const food = ctx.sdk.findInventoryItem(questFood);
        if (!food || !(await ctx.bot.eatFood(food)).success || !topUp) return;
        if ((position(ctx)?.hp ?? 0) <= volleyDamage) await ctx.sdk.waitForTicks(3);
        else return;
    }
}

export async function crossThrowerTrolls(ctx: QuestContext) {
    const { sdk } = ctx;
    const start = position(ctx);
    if (!start || start.isDead) throw new Error('The character is unavailable or has died.');
    if (start.worldX <= westExit[0]) return;

    const approachingFromCave = start.worldX >= 2908 && start.worldZ < eastApproach[1];
    if (approachingFromCave) await travel(ctx, eastApproach, 0);
    const onEastSide = approachingFromCave || (start.worldX >= 2911 && start.worldZ <= 3690);
    const canPray = questSkill(ctx, 'Prayer') >= missilePrayerLevel;
    questPhase('troll-stronghold-throwers', 'Cross the Trollheim thrower-troll pass');

    if (canPray) {
        await restoreCrossingPrayer(ctx);
        const points = sdk.getPrayerState()?.prayerPoints ?? 0;
        if (onEastSide && points < crossingPrayerPoints) {
            throw new Error(`Bring a Prayer potion or replenish Prayer before crossing Trollheim (need ${crossingPrayerPoints} points, have ${points}).`);
        }
    } else if (onEastSide) {
        await eatBeforeThrowers(ctx, true);
        if ((position(ctx)?.hp ?? 0) <= volleyDamage || sdk.countInventoryItems(questFood) < 4) {
            throw new Error('Crossing Trollheim below 40 Prayer needs over 35 Hitpoints and at least four pieces of food.');
        }
    }

    await withQuestProtection(ctx, [missiles], async () => {
        const protectedNow = () => {
            const prayer = sdk.getPrayerState();
            return !!prayer && prayer.prayerPoints > 0 && prayer.activePrayers[PRAYER_INDICES[missiles]] === true;
        };
        auditEvent('check', 'troll-stronghold-pass-crossing', {
            outcome: protectedNow() ? 'protected' : 'unprotected', from: position(ctx), exit: westExit,
            prayerLevel: questSkill(ctx, 'Prayer'), prayerPoints: sdk.getPrayerState()?.prayerPoints,
        });
        if (canPray && onEastSide && !protectedNow()) {
            throw new Error('Could not verify Protect from Missiles before crossing Trollheim.');
        }
        for (const tile of crossing) {
            // Resume westward from the current tile without retracing the bend.
            if ((position(ctx)?.worldX ?? Infinity) <= tile[0]) continue;
            if (!protectedNow()) await eatBeforeThrowers(ctx);
            await travel(ctx, tile, 0);
        }
    });
}
