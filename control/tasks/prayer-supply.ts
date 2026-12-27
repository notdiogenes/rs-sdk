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

export async function restorePrayerAtAltar(ctx: QuestContext, phase: string, verify?: () => BotWorldState,
    route: 'guthix' | 'burthorpe' = 'guthix') {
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
    // The outdoor Guthix altar has a reliable south approach. Burthorpe
    // callers can try their local altar first. Skip unreachable locations.
    const guthix = { id: 410, name: 'Guthix', x: 2925, z: 3483, standZ: 3482, tolerance: 0 };
    const chaos = { id: 411, name: 'Chaos', x: 2932, z: 3513, standZ: 3513, tolerance: 2 };
    const sources = route === 'burthorpe' ? [chaos, guthix] : [guthix];
    for (const source of sources) {
        const { id, x, z, standZ, tolerance, name } = source;
        questPhase(phase, 'Restoring Prayer at the ' + name + ' altar');
        // The western approach can open wilderness_warning even on a successful
        // walk. Cancel only this warning, verify closure and leave for Guthix.
        async function skipWarning() {
            if (source !== chaos) return false;
            const warning = current();
            if (warning.modalInterface !== 1908) return false;
            if (warning.player?.level !== 0 || Math.max(Math.abs(warning.player.worldX - x),
                Math.abs(warning.player.worldZ - z)) > tolerance) {
                throw new Error('Unexpected warning outside the Chaos altar approach.');
            }
            if (warning.dialog.isOpen || warning.dialog.isWaiting || sdk.isBankOpen()) {
                throw new Error('Unexpected interface at the Chaos altar.');
            }
            const closed = await sdk.sendCloseModal();
            if (!closed.success) throw new Error(closed.message);
            await sdk.waitForCondition(s => s.modalInterface === -1 && !s.modalOpen, 4000);
            const after = current();
            if (after.modalInterface !== -1 || after.modalOpen || after.dialog.isOpen || after.dialog.isWaiting || sdk.isBankOpen()) {
                throw new Error('Could not verify closure of the Chaos altar warning.');
            }
            auditEvent('setback', phase, { loc: id, outcome: 'warning-closed', tick: after.tick });
            return true;
        }
        if (await skipWarning()) continue;
        try {
            await travel(ctx, x, standZ, tolerance);
        } catch (error) {
            if (source === guthix || !(error instanceof Error) || !error.message.startsWith('Could not travel to ')) throw error;
            if (await skipWarning()) continue;
            const state = current();
            if (state.modalOpen || state.modalInterface !== -1 || state.dialog.isOpen || state.dialog.isWaiting || sdk.isBankOpen()) throw error;
            auditEvent('setback', phase, { loc: id, x, z, outcome: 'approach-failed', tick: state.tick });
            continue;
        }
        function atAltar() {
            const s = current();
            if (s.player?.level !== 0 || Math.max(Math.abs(s.player.worldX - x), Math.abs(s.player.worldZ - standZ)) > tolerance ||
                s.modalInterface !== -1 || s.modalOpen || s.dialog.isOpen || s.dialog.isWaiting || sdk.isBankOpen())
                throw new Error('Could not verify the approach to the ' + name + ' altar.');
            return s;
        }
        if (await skipWarning()) continue;
        atAltar();
        const altar = (await sdk.scanNearbyLocs(8)).find(loc =>
            loc.id === id && loc.level === 0 && loc.x === x && loc.z === z && loc.reachable === true &&
            loc.optionsWithIndex.some(o => o.opIndex === 1 && /^pray-at$/i.test(o.text)));
        if (await skipWarning()) continue;
        const start = atAltar();
        if (!altar) {
            if (source === guthix) throw new Error('Could not find a reachable Guthix altar.');
            auditEvent('setback', phase, { loc: id, x, z, outcome: 'unreachable', tick: start.tick });
            continue;
        }
        const action = await bot.interactLoc(altar, /^pray-at$/i);
        await sdk.waitForCondition(s => s.prayers.prayerPoints >= s.prayers.prayerLevel, 8000,
            { expectedTimeout: true }).catch(error => {
                throwIfExecutionAborted();
                if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            });
        const after = current().prayers;
        const restored = after.prayerPoints >= after.prayerLevel;
        auditEvent('check', phase, { before: before.prayerPoints, after: after.prayerPoints,
            loc: id, x, z, lifeId: start.player?.lifeId, state: auditState(start),
            message: action.message, tick: current().tick, outcome: restored ? 'complete' : 'failed' });
        if (restored) return;
    }
    throw new Error('Guthix altar did not restore Prayer.');
}
