import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { PlayerState } from '../../../../sdk/types';
import { continueDialog, journalText, questPhase, travel, type QuestContext } from '../shared';
import { onHeroesEntrana } from './fire-feather';
import { freshHeroesState, freshHeroesVoyageState, visibleHeroesPlayer } from './state';

const feather = 1583;
const monkDock = { x: 2834, z: 3336 };
const plank = { id: 2413, x: 3048, z: 3232, optionIndex: 1 };
const sail = /^Yes, I'm ready to go\.$/i;
const journey = 3281;
const atMonk = (p: PlayerState) => p.level === 0 &&
    Math.max(Math.abs(p.worldX - monkDock.x), Math.abs(p.worldZ - monkDock.z)) <= 8;
const boarded = (p: PlayerState) => p.level === 1 && p.worldX === 3048 && p.worldZ === 3231;
type Snapshot = Awaited<ReturnType<typeof freshHeroesState>>;

export class LostFireFeather extends Error {}

export function sarimReturnPosition(p: PlayerState) {
    const { worldX: x, worldZ: z, level } = p;
    if (level === 1 && Math.abs(x - plank.x) <= 1 && z >= 3229 && z <= plank.z) return 'aboard';
    if (level !== 0) return;
    if (x === 3048 && z === 3234) return 'mainland';
    if (onHeroesEntrana(p)) return 'entrana';
}

// The caller owns the life scope and rechecks the bank and bird if the feather disappears.
export async function continueHeroesSarimReturn(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const lifeId = (await freshHeroesState(ctx)).player.lifeId;
    const entry = await freshHeroesVoyageState(ctx, lifeId);
    const { questPoints } = entry;
    const source = sarimReturnPosition(entry.player);
    if (!source) throw new Error('Unexpected location for the Port Sarim return.');
    const count = countItems(entry.inventory, feather);
    if (!count) throw new LostFireFeather('Missing fire feather for Port Sarim.');
    const observe = () => executionWait<void>(resolve => sdk.onStateUpdate(() => resolve()));
    const blocked = (s: Snapshot) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen ||
        s.modalInterface !== -1 || sdk.isBankOpen();

    async function current() {
        // set_sail temporarily removes the quest tab until the telejump.
        const s = await freshHeroesVoyageState(ctx, lifeId);
        throwIfExecutionAborted();
        if (s.player.lifeId !== lifeId || s.questPoints !== questPoints || s.questJournal?.[7363] !== 'in-progress')
            throw new Error('Player or quest changed during the return to Port Sarim.');
        if (countItems(s.inventory, feather) !== count)
            throw new LostFireFeather('Lost fire feather during the return to Port Sarim.');
        return s;
    }
    function proof(s: Snapshot) {
        const { worldX: x, worldZ: z, level } = s.player;
        return { source, tick: s.tick, lifeId, questPoints, itemId: feather, count, position: { x, z, level } };
    }

    const start = await current();
    questPhase('heroes-sarim-return', { ...proof(start), state: auditState(start) },
        'Returning to Port Sarim with the fire feather');
    if (source === 'entrana') {
        if (start.modalInterface !== journey) {
            if (start.dialog.isOpen || start.dialog.isWaiting) {
                await sdk.sendCloseModal();
                while ((await current()).dialog.isOpen || sdk.getDialog()?.isWaiting) await observe();
            }
            if ((await current()).modalOpen) await bot.closeInterface();
            if (!atMonk((await current()).player)) await travel(ctx, monkDock.x, monkDock.z, 3);
        }
        let pending: number | undefined;
        for (;;) {
            const s = await current();
            if (boarded(s.player)) break;
            if (!atMonk(s.player)) throw new Error('Unexpected location during the Entrana departure.');
            if (s.dialog.isOpen || s.dialog.isWaiting) {
                await continueDialog(ctx, [sail]);
                pending = (await current()).tick;
                continue;
            }
            // The native journey lasts 14 ticks. Never interrupt its modal to repeat a request.
            if (blocked(s) || (pending !== undefined && s.tick < pending + 20)) {
                await observe();
                continue;
            }
            const npc = s.nearbyNpcs.filter(n => n.id === 658 && /^Monk of Entrana$/i.test(n.name) &&
                n.reachable !== false && n.optionsWithIndex.some(o => o.opIndex === 1 && /^Talk-to$/i.test(o.text)))
                .sort((a, b) => a.distance - b.distance)[0];
            if (!npc) {
                await observe();
                continue;
            }
            pending = s.tick;
            const sent = await sdk.sendTalkToNpc(npc.index);
            auditEvent('check', 'heroes-sarim-monk', { ...proof(s), command: 'talkToNpc', id: npc.id,
                index: npc.index, x: npc.x, z: npc.z, optionIndex: 1, success: sent.success, state: auditState(s) });
        }
    }

    if (source !== 'mainland') {
        const deck = await current();
        if (sarimReturnPosition(deck.player) !== 'aboard') throw new Error('Missing Port Sarim deck landing.');
        auditEvent('milestone', 'heroes-sarim-boarded', { ...proof(deck), state: auditState(deck) });
        await continueDialog(ctx);
        let pending: number | undefined;
        for (;;) {
            const s = await current();
            const position = sarimReturnPosition(s.player);
            if (position === 'mainland' && pending !== undefined) break;
            if (position !== 'aboard') throw new Error('Unexpected Port Sarim gangplank landing.');
            if (blocked(s) || (pending !== undefined && (s.tick < pending + 6 || s.player.animId >= 0))) {
                await observe();
                continue;
            }
            const loc = (await sdk.scanNearbyLocs(6)).find(l => l.id === plank.id && l.level === 1 &&
                l.x === plank.x && l.z === plank.z && l.reachable !== false &&
                l.optionsWithIndex.some(o => o.opIndex === 1 && /^Cross$/i.test(o.text)));
            if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
            const before = await current();
            if (sarimReturnPosition(before.player) !== 'aboard' || blocked(before)) continue;
            if (!loc) {
                await observe();
                continue;
            }
            pending = before.tick;
            const sent = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, plank.optionIndex);
            auditEvent('check', 'heroes-sarim-plank', { ...proof(before), ...plank, command: 'interactLoc',
                success: sent.success, state: auditState(before) });
        }
    }

    if (sarimReturnPosition((await current()).player) !== 'mainland')
        throw new Error('Missing Port Sarim landing.');
    const objectives = await journalText(ctx, 7363, /^Heroes' Quest$/i);
    const after = await current();
    if (sarimReturnPosition(after.player) !== 'mainland' || blocked(after) ||
        !/Entranan firebird feather - I now have one!/i.test(objectives))
        throw new Error('Could not verify the Port Sarim handoff and Heroes’ Quest journal.');
    const result = { next: 'eel-kit' as const, ...proof(after) };
    auditEvent('milestone', 'heroes-sarim-ready', { ...result, journal: after.questJournal?.[7363],
        objectives, state: auditState(after) });
    return result;
}
