import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BotAction } from '#/bot/types.js';
import JString from '#/datastruct/JString.js';
import JagFile from '#/io/JagFile.js';
import Packet from '#/io/Packet.js';
import WordFilter from '#/wordfilter/WordFilter.js';

type Dictionary = ReturnType<typeof WordFilter.forArchive>;
// Existing sessions retain their immutable dictionary through their closure.
const dictionaries = new Map<number, Promise<Dictionary>>();

export async function nativeChat(cacheDir: string, enabled: boolean): Promise<(s: string) => string> {
    const crc = (await readFile(join(cacheDir, 'crc'))).readUInt32BE(7 * 4);
    let pending = dictionaries.get(crc);
    if (!pending) {
        pending = readFile(join(cacheDir, `wordenc${crc}.jag`)).then(data => {
            if ((Packet.getcrc(data, 0, data.length) >>> 0) !== crc) throw new Error('Native chat dictionary checksum mismatch');
            return WordFilter.forArchive(new JagFile(data));
        });
        dictionaries.set(crc, pending);
        if (dictionaries.size > 4) dictionaries.delete(dictionaries.keys().next().value!);
        const created = pending;
        void created.catch(() => { if (dictionaries.get(crc) === created) dictionaries.delete(crc); });
    }
    const filter = await pending;
    // The same 50 messages can be published on many game ticks.
    const previous = new Map<string, string>();
    return input => {
        const cached = previous.get(input);
        if (cached !== undefined) return cached;
        const text = filter(input, enabled);
        previous.set(input, text);
        if (previous.size > 64) previous.delete(previous.keys().next().value!);
        return text;
    };
}

export function chatForAction(action: BotAction, cap: number, filter: (s: string) => string) {
    if (action.type !== 'say' && action.type !== 'privateMessage') return action;
    if (action.type === 'say' && action.message.startsWith('::')) return action;
    const text = action.message.substring(0, cap);
    const cased = JString.toSentenceCase(text);
    const finalText = filter(cased);
    return { ...action, nativeChat: { finalText, filtered: finalText !== cased, truncated: text.length < action.message.length, maxMessageLength: cap } };
}
