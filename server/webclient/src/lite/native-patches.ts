import type { BotWorldState } from '../bot/types.js';
import { expandRows, type RowPatches } from '../../../../sdk/state-stream.js';

type Patch = { chatTail?: [number, BotWorldState['gameMessages']]; patch: Partial<BotWorldState>; rows?: RowPatches; removed?: string[] };
const playerNumbers = new Set(['x', 'z', 'distance', 'combatTargetIndex', 'animId', 'spotanimId', 'hp', 'maxHp']);

// Only the native pipe negotiates these deltas. Replace them with ordinary
// player rows before expandRows records a transition for SDK subscribers.
function restorePlayers(before: BotWorldState['nearbyPlayers'], rows: RowPatches[string]) {
    for (let i = 0; i < rows.length; i++) {
        const entry = rows[i];
        if (!Array.isArray(entry)) continue;
        const [index, changes] = entry;
        if (entry.length !== 2 || !Number.isSafeInteger(index) || index < 0 || !before?.[index] ||
            !changes || typeof changes !== 'object' || Array.isArray(changes)) return false;
        const base = before[index]!;
        let changed = false;
        for (const field in changes) {
            if (!Object.hasOwn(changes, field) || !Object.hasOwn(base, field)) return false;
            const value = changes[field];
            if (field === 'inCombat' || field === 'reachable') {
                if (typeof value !== 'boolean') return false;
            } else if (field === 'combatTargetType') {
                if (value !== 'none' && value !== 'npc' && value !== 'player') return false;
            } else if (!playerNumbers.has(field) || (!Number.isSafeInteger(value) &&
                !(value === null && (field === 'hp' || field === 'maxHp')))) return false;
            changed = true;
        }
        if (!changed) return false;
        rows[i] = { ...base, ...changes };
    }
    return true;
}

export function expandNativeTick(last: BotWorldState, message: Patch, counts?: { reused: number; changed: number }) {
    if (!last || !message.patch || typeof message.patch !== 'object') throw Error('Native tick is missing its initial state');
    const state = { ...last, ...message.patch } as BotWorldState;
    if (message.chatTail !== undefined) {
        const tail = message.chatTail;
        if (!Array.isArray(tail) || tail.length !== 2 || !Number.isSafeInteger(tail[0]) || tail[0] < 1 ||
            !Array.isArray(last.gameMessages) || tail[0] > last.gameMessages.length || !Array.isArray(tail[1]) ||
            tail[0] + tail[1].length > 50 || Object.hasOwn(message.patch, 'gameMessages') ||
            message.removed?.includes('gameMessages')) throw Error('Invalid native chat patch');
        state.gameMessages = last.gameMessages.slice(-tail[0]).concat(tail[1]);
    }
    const players = message.rows?.nearbyPlayers;
    if (Array.isArray(players) && !restorePlayers(last.nearbyPlayers, players)) throw Error('Invalid native player patch');
    if (message.rows !== undefined && !expandRows(last, state, message.rows, message.patch, message.removed ?? [], true, counts)) {
        throw Error('Invalid native row patch');
    }
    for (const field of message.removed ?? []) Reflect.deleteProperty(state, field);
    return state;
}
