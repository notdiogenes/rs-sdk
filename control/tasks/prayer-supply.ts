import { auditEvent, auditState } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState } from '../../sdk/types';
import type { Tile } from '../bank-locations';
import { advanceBankedRequirement } from './resolve-activity';
import { openNearestQuestBank, questPhase, travel, type QuestContext } from './quests/shared';

/** Use only before assembling the quest kit. The trainer may deposit the pack. */
export async function ensurePrayerLevel(ctx: QuestContext, level: number, returnTo: Tile,
    alternativeInBank?: () => boolean) {
    const trained = () => (ctx.sdk.getSkill('Prayer')?.baseLevel ?? 0) >= level;
    if (trained()) return;
    await openNearestQuestBank(ctx);
    try {
        if (alternativeInBank?.()) return;
        await advanceBankedRequirement(ctx, [{ type: 'level', skill: 'Prayer', level }], returnTo);
    } finally {
        if (ctx.sdk.isBankOpen()) await ctx.bot.closeBank();
    }
    if (!trained()) throw new Error('Could not confirm Prayer ' + level + ' after training.');
}

export async function restorePrayerAtAltar(ctx: QuestContext, phase: string, verify?: () => BotWorldState) {
    const life = ctx.sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const state = verify ? verify() : ctx.sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || ctx.sdk.getStateAge() > 10_000)
            throw new Error('Prayer restoration requires a fresh living player in the same life.');
        return state;
    }
    const { sdk, bot } = ctx;
    if (current().prayers.activePrayers.some(Boolean)) {
        if (current().player?.combat.inCombat) throw new Error('Cannot suspend protection during combat.');
        const result = await bot.deactivateAllPrayers();
        if (current().prayers.activePrayers.some(Boolean)) throw new Error(result.message);
    }
    const before = current().prayers;
    if (before.prayerPoints >= before.prayerLevel) return;
    // m45_54, local (45,27). Approach the outdoor 2x2 Guthix altar from
    // the south. The Chaos altar at (2932,3513) triggers wilderness_warning.
    questPhase(phase, 'Restoring Prayer at the altar of Guthix in Taverley');
    await travel(ctx, 2925, 3482, 0);
    function atAltar() {
        const s = current();
        if (s.player?.level !== 0 || s.player.worldX !== 2925 || s.player.worldZ !== 3482 ||
            s.modalInterface !== -1 || s.modalOpen || s.dialog.isOpen || s.dialog.isWaiting || sdk.isBankOpen())
            throw new Error('Could not verify the south approach to the Guthix altar.');
        return s;
    }
    atAltar();
    const altar = (await sdk.scanNearbyLocs(8)).find(loc =>
        loc.id === 410 && loc.level === 0 && loc.x === 2925 && loc.z === 3483 && loc.reachable === true &&
        loc.optionsWithIndex.some(o => o.opIndex === 1 && /^pray-at$/i.test(o.text)));
    const start = atAltar();
    if (!altar) throw new Error('Could not find a reachable Guthix altar.');
    const action = await bot.interactLoc(altar, /^pray-at$/i);
    await sdk.waitForCondition(s => s.prayers.prayerPoints >= s.prayers.prayerLevel, 8000,
        { expectedTimeout: true }).catch(error => {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
        });
    const after = current().prayers;
    auditEvent('check', phase, { before: before.prayerPoints, after: after.prayerPoints,
        loc: altar.id, x: altar.x, z: altar.z, lifeId: start.player?.lifeId, state: auditState(start),
        message: action.message, tick: current().tick });
    if (after.prayerPoints < after.prayerLevel) throw new Error('Guthix altar did not restore Prayer.');
}
