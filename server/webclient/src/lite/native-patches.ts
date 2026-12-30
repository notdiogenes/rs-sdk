import type { BotWorldState } from '../bot/types.js';
import { expandChat, expandRows, type RowPatches } from '../../../../sdk/state-stream.js';

type Patch = { chatTail?: [number, BotWorldState['gameMessages']]; patch: Partial<BotWorldState>; rows?: RowPatches; removed?: string[] };

export function expandNativeTick(last: BotWorldState, message: Patch, counts?: { reused: number; changed: number }) {
    if (!last || !message.patch || typeof message.patch !== 'object') throw Error('Native tick is missing its initial state');
    const state = { ...last, ...message.patch } as BotWorldState;
    const removed = message.removed ?? [];
    if (message.chatTail !== undefined && !expandChat(last, state, message.chatTail, message.patch, removed, true)) {
        throw Error('Invalid native chat patch');
    }
    if (message.rows !== undefined && !expandRows(last, state, message.rows, message.patch, removed, true, counts)) {
        throw Error('Invalid native row patch');
    }
    for (const field of removed) Reflect.deleteProperty(state, field);
    return state;
}
