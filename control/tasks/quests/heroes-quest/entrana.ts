import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import type { PlayerState } from '../../../../sdk/types';
import { onEntrana } from '../../food-ingredients';
import { continueDialog, journalText, questPhase, type QuestContext } from '../shared';
import { entranaRestricted, prepareEntranaKit } from './entrana-kit';
import { freshHeroesState, freshHeroesVoyageState, visibleHeroesPlayer } from './state';

const dock = { x: 3047, z: 3235 };
const catherbyPassage = { x: 2833, z: 3435 };
const plank = { x: 2834, z: 3333, id: 2415, optionIndex: 1 };
const passage = /^Yes, okay, I'm ready to go\.$/i;
const voyage = 3281; // ship_journey in sail.rs2
type Snapshot = Awaited<ReturnType<typeof freshHeroesState>>;
const atDock = (p: PlayerState) => p.level === 0 &&
    Math.max(Math.abs(p.worldX - dock.x), Math.abs(p.worldZ - dock.z)) <= 8;
const onDeck = (p: PlayerState) => p.level === 1 && Math.abs(p.worldX - plank.x) <= 1 &&
    p.worldZ >= 3329 && p.worldZ <= plank.z;
const arrived = (p: PlayerState) => p.level === 1 && p.worldX === 2834 && p.worldZ === 3331;

// The caller owns the execution scope for this life. Reconcile the actual
// deck and shore before issuing any further travel or interaction.
export async function continueHeroesEntrana(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    const { questPoints } = await freshHeroesVoyageState(ctx, lifeId);
    const observe = () => executionWait<void>(resolve => sdk.onStateUpdate(() => resolve()));
    async function check() {
        const s = await freshHeroesVoyageState(ctx, lifeId);
        if (s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== questPoints)
            throw new Error('Heroes’ Quest changed during the Entrana crossing.');
        if (countItems(s.inventory, 1583)) throw new Error('Already carrying a fire feather.');
        return s;
    }
    const blocked = (s: Snapshot) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen ||
        s.modalInterface !== -1 || sdk.isBankOpen();
    const start = await check();
    const source = onDeck(start.player) ? 'aboard' : onEntrana(ctx) ? 'ashore' : 'mainland';
    if (source === 'mainland' && start.player.level !== 0) throw new Error('Unexpected plane for the Entrana ferry.');
    questPhase('heroes-entrana', { lifeId, source, state: auditState(start) }, 'Arranging passage to Entrana');
    function proof(s: Snapshot) {
        const gloves = s.equipment.find(item => item.slot === 9)?.id;
        const restricted = [...s.inventory, ...s.equipment].filter(item => entranaRestricted(item.id)).map(item => item.id);
        const freeSlots = 28 - s.inventory.length;
        if (gloves !== 1580 || restricted.length || freeSlots < 1)
            throw new Error('Lost the verified Entrana kit or the free feather slot.');
        const { worldX: x, worldZ: z, level } = s.player;
        return { source, tick: s.tick, lifeId, position: { x, z, level }, gloves, freeSlots, restricted, questPoints };
    }
    async function current() {
        const s = await check();
        proof(s);
        return s;
    }

    // An interrupted voyage can leave a live journey interface for 13 ticks.
    // Never close it or try to bank while the teleport is still pending.
    if (start.modalInterface === voyage && atDock(start.player)) {
        while (!arrived((await current()).player)) await observe();
    } else {
        if (start.dialog.isOpen || start.dialog.isWaiting) {
            await sdk.sendCloseModal();
            while ((await check()).dialog.isOpen || sdk.getDialog()?.isWaiting) await observe();
        }
        if ((await check()).modalOpen) await bot.closeInterface();
        await check();
        await prepareEntranaKit(ctx, { allowBank: source === 'mainland' });
    }
    const prepared = await current();
    auditEvent('milestone', 'heroes-entrana-prepared', { ...proof(prepared), state: auditState(prepared) });

    if (source === 'mainland' && !arrived(prepared.player)) {
        // The verified starting bank and the port share the surface. The
        // transport planner can otherwise send this walk back to the glider.
        if (!atDock(prepared.player)) {
            const p = prepared.player;
            if (p.worldX >= 2800 && p.worldX < catherbyPassage.x && p.worldZ >= 3435 && p.worldZ <= 3446) {
                // Leave the bank side by the passage used on the Catherby bank approach.
                const exit = await bot.walkTo(catherbyPassage.x, catherbyPassage.z, 0);
                const beyond = await current();
                auditEvent('check', 'heroes-entrana-catherby-exit', { ...proof(beyond), success: exit.success,
                    message: exit.message, state: auditState(beyond) });
                if (beyond.player.worldX !== catherbyPassage.x || beyond.player.worldZ !== catherbyPassage.z ||
                    beyond.player.level !== 0) throw new Error('Could not cross the Catherby passage. ' + exit.message);
            }
            const walk = await bot.walkTo(dock.x, dock.z, 3);
            const reached = await current();
            auditEvent('check', 'heroes-entrana-dock', { ...proof(reached), success: walk.success,
                message: walk.message, state: auditState(reached) });
            if (!atDock(reached.player)) throw new Error('Could not reach the Port Sarim dock. ' + walk.message);
        }
        let pending: number | undefined;
        for (;;) {
            const s = await current();
            if (arrived(s.player)) break;
            if (!atDock(s.player)) throw new Error('Unexpected Port Sarim ferry position.');
            if (s.dialog.isOpen || s.dialog.isWaiting) {
                await continueDialog(ctx, [passage]);
                pending = (await current()).tick;
                continue;
            }
            if (blocked(s) || (pending !== undefined && s.tick < pending + 18)) {
                await observe();
                continue;
            }
            const npc = s.nearbyNpcs.filter(n => n.id === 657 && /^Monk of Entrana$/i.test(n.name) &&
                n.reachable !== false && n.optionsWithIndex.some(o => o.opIndex === 1 && /^Talk-to$/i.test(o.text)))
                .sort((a, b) => a.distance - b.distance)[0];
            if (!npc) {
                await observe();
                continue;
            }
            pending = s.tick;
            const sent = await sdk.sendTalkToNpc(npc.index);
            auditEvent('check', 'heroes-entrana-monk', { ...proof(s), command: 'talkToNpc',
                id: npc.id, index: npc.index, x: npc.x, z: npc.z, optionIndex: 1, success: sent.success, state: auditState(s) });
        }
    }

    if (source !== 'ashore') {
        const aboard = await current();
        if (!(source === 'mainland' ? arrived(aboard.player) : onDeck(aboard.player)))
            throw new Error('Missing Entrana ferry landing.');
        auditEvent('milestone', 'heroes-entrana-boarded', { ...proof(aboard), state: auditState(aboard) });
        // set_sail opens a final arrival message after the telejump.
        await continueDialog(ctx);
        let pending: number | undefined;
        for (;;) {
            const s = await current();
            const p = s.player;
            if (p.level === 0) {
                // m44_52, angle north. gangplank.rs2 moves +1 then +2
                // from the south approach before dropping one plane.
                if (pending === undefined || p.worldX !== 2834 || p.worldZ !== 3335)
                    throw new Error('Unexpected Entrana gangplank landing.');
                break;
            }
            if (!onDeck(p)) throw new Error('Left the Entrana ferry deck.');
            if (blocked(s) || (pending !== undefined && (s.tick < pending + 6 || p.animId >= 0))) {
                await observe();
                continue;
            }
            const loc = (await sdk.scanNearbyLocs(6)).find(l => l.id === plank.id && l.level === 1 &&
                l.x === plank.x && l.z === plank.z && l.reachable !== false &&
                l.optionsWithIndex.some(o => o.opIndex === 1 && /^Cross$/i.test(o.text)));
            if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
            const before = await current();
            if (!onDeck(before.player) || blocked(before)) continue;
            if (!loc) {
                await observe();
                continue;
            }
            pending = before.tick;
            const sent = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, plank.optionIndex);
            auditEvent('check', 'heroes-entrana-plank', { ...proof(before), ...plank, command: 'interactLoc',
                success: sent.success, state: auditState(before) });
        }
    }

    await current();
    if (!onEntrana(ctx)) throw new Error('Missing Entrana shore.');
    const objectives = await journalText(ctx, 7363, /^Heroes' Quest$/i);
    const after = await current();
    if (!onEntrana(ctx) || blocked(after) || !/Entranan firebird feather\./i.test(objectives) ||
        !/I obtained ice gloves from the Ice Queen/i.test(objectives))
        throw new Error('Could not verify the Entrana handoff and Heroes’ Quest journal.');
    const result = { next: 'fire-feather' as const, ...proof(after) };
    auditEvent('milestone', 'heroes-entrana-ready', { ...result, journal: after.questJournal?.[7363],
        objectives, state: auditState(after) });
    return result;
}
