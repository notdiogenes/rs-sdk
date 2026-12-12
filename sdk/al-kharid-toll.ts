import { auditEvent } from './audit-trace';
import type { BotSDK } from './index';
import type { BotWorldState, DialogState, NearbyLoc } from './types';

const gateX = 3268;
const gateRows = [3227, 3228];
const accept = /^yes,?\s+ok\.?$/i;
const decline = /^no thank you,? i.ll walk around\.?$/i;
const ask = /^who does my money go to\??$/i;
const proceed = /^click here to continue$/i;
const narration = /come through this gate|pay a toll of 10 gold coins|you may pass for free/i;

export function isAlKharidTollTile(x: number, z: number): boolean {
    return x === gateX && gateRows.includes(z);
}

function isTollChoice(dialog: DialogState): boolean {
    return [accept, decline, ask].every(choice => dialog.options.some(option => choice.test(option.text)));
}

export function isAlKharidTollDialog(state: BotWorldState): boolean {
    const { dialog, player } = state;
    if (!dialog.isOpen) return false;
    if (dialog.options.length > 1) return isTollChoice(dialog);
    const text = [dialog.text, ...(dialog.allComponents ?? []).map(component => component.text)].join(' ');
    if (text.trim()) return narration.test(text);
    return !!player && player.level === 0 && Math.abs(player.worldX - gateX) <= 2 &&
        gateRows.some(z => Math.abs(player.worldZ - z) <= 2) && narration.test(state.recentDialogs?.[0]?.text.join(' ') ?? '');
}

/** Pathfinding waypoints can skip straight over the door tile. */
export function alKharidTollOnSegment(from: { x: number; z: number }, to: { x: number; z: number }) {
    if ((from.x >= gateX) === (to.x >= gateX)) return undefined;
    const row = from.z + (to.z - from.z) * (gateX - from.x) / (to.x - from.x);
    return isAlKharidTollTile(gateX, row) ? { x: gateX, z: row } : undefined;
}

export async function resolveAlKharidToll(sdk: BotSDK, gate: NearbyLoc, openIndex: number): Promise<'reroute' | 'cant_reach'> {
    const initial = sdk.getState();
    if (!initial?.player || initial.player.level !== 0) return 'cant_reach';
    const coins = (frame: BotWorldState) => frame.inventory.find(item => item.id === 995)?.count ?? 0;
    const before = coins(initial);
    const east = initial.player.worldX >= gateX;
    const crossed = (state: BotWorldState) => state.player?.level === 0 && (state.player.worldX >= gateX) !== east;
    const observe = (predicate: (state: BotWorldState) => boolean) => sdk.waitForCondition(predicate, 6000).catch(error => {
        if (error instanceof Error && error.message === 'waitForCondition timed out') return null;
        throw error;
    });
    let state = initial;
    let startedAtGate = false;
    let accepted = false;
    if (!state.dialog.isOpen) {
        const sent = await sdk.sendInteractLoc(gate.x, gate.z, gate.id, openIndex);
        if (!sent.success) return 'cant_reach';
        const opened = await observe(next => crossed(next) || (next.dialog.isOpen && !next.dialog.isWaiting));
        if (!opened) return 'cant_reach';
        state = opened;
        startedAtGate = true;
    }

    for (let page = 0; page < 6; page++) {
        if (crossed(state)) {
            auditEvent('milestone', 'al-kharid-toll-crossed', {
                east: !east, accepted, gate: gate.id, start: initial.tick, tick: state.tick,
                before, after: coins(state), fromX: initial.player.worldX, toX: state.player!.worldX,
            });
            return 'reroute';
        }
        const { dialog } = state;
        if (!dialog.isOpen || (!startedAtGate && !isAlKharidTollDialog(state))) return 'cant_reach';
        startedAtGate = true;
        const atChoice = !accepted && isTollChoice(dialog);
        const hasToll = state.inventory.some(item => item.id === 995 && item.count >= 10);
        if (atChoice && !hasToll) {
            const closed = await sdk.sendCloseModal();
            if (!closed.success || !await observe(next => !next.dialog.isOpen)) return 'cant_reach';
            for (const row of gateRows) await sdk.sendBlockDoorTemporarily(0, gateX, row, 120_000);
            auditEvent('milestone', 'al-kharid-toll-bypass', { east: !east });
            return 'reroute';
        }

        const clicked = atChoice ? await sdk.clickDialogByText(accept)
            : dialog.options.some(option => proceed.test(option.text)) ? await sdk.clickDialogByText(proceed)
            : dialog.options.length === 0 ? await sdk.sendClickDialog(0) : null;
        if (!clicked?.success) return 'cant_reach';
        if (atChoice) accepted = true;
        const next = await observe(next => crossed(next) || (next.dialog.isOpen && !next.dialog.isWaiting &&
            (next.dialog.pageId !== dialog.pageId || next.dialog.text !== dialog.text)));
        if (!next) return 'cant_reach';
        state = next;
    }
    return 'cant_reach';
}
