import { describe, expect, test } from 'bun:test';
import type JagFile from '#/io/JagFile.js';
import WordFilter from '#/wordfilter/WordFilter.js';
import { chatForAction } from './native-chat.js';

function dictionary(word: string): JagFile {
    // Exercise the stock WordFilter.unpack entry point with a different
    // documented wordenc file for each simulated game revision.
    return {
        read(name: string) {
            if (name === 'badenc.txt') return Uint8Array.from([0, 0, 0, 1, word.length, ...Buffer.from(word), 0]);
            return new Uint8Array(4);
        }
    } as JagFile;
}

describe('native game chat', () => {
    test('worlds with different dictionaries and account settings stay isolated', () => {
        const a = WordFilter.forArchive(dictionary('flower'));
        const b = WordFilter.forArchive(dictionary('basket'));
        const globalSetting = WordFilter.enabled;
        expect(a('Flower basket', true)).toBe('****** basket');
        expect(b('Flower basket', true)).toBe('Flower ******');
        expect(a('Flower basket', false)).toBe('Flower basket');
        expect(a('Flower basket', true)).toBe('****** basket');
        expect(WordFilter.enabled).toBe(globalSetting);
    });

    test('local echo applies the account length cap before the dictionary; game commands bypass both', () => {
        const filter = WordFilter.forArchive(dictionary('flower'));
        const say = { type: 'say', message: 'FLOWER garden', reason: 'chat' } as const;
        expect(chatForAction(say, 6, s => filter(s, true))).toEqual({
            ...say, nativeChat: { finalText: '******', filtered: true, truncated: true, maxMessageLength: 6 }
        });
        const cheat = { ...say, message: '::flower' };
        expect(chatForAction(cheat, 1, s => filter(s, true))).toBe(cheat);
    });
});
