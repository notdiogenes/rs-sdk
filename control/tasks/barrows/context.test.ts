import { expect, test } from 'bun:test';
import { decodeProgress, progress, TARGET, type BarrowsContext } from './context';
import { nextCrypt } from './crypts';

test('The counter can include ordinary monsters. Only individual flags give brother credit.', () => {
    for (let tunnel = 0; tunnel < 6; tunnel++) {
        const layout = (1 << tunnel) | (0xb423 << 10) | (3 << 29);
        let killed = 0;
        for (let n = 0; n < 5; n++) {
            const next = nextCrypt(killed, tunnel);
            expect(next).not.toBe(tunnel);
            expect(killed & (1 << next)).toBe(0);
            killed |= 1 << next;
        }
        expect(nextCrypt(killed, tunnel)).toBe(tunnel);
        expect(decodeProgress({ layout, kills: killed | (1000 << 6) | (32 << 17) })).toEqual({
            kills: killed, levels: 1000, brothers: 5, count: 32, potential: 1010,
            tunnel, locked: 0xb423, looted: false, puzzleSolved: true,
        });
        expect(decodeProgress({ layout, kills: 63 | (1000 << 6) | (34 << 17) }).potential).toBe(TARGET);
        expect(decodeProgress({ layout: layout | (1 << 26), kills: 63 }).looted).toBe(true);
    }
    expect(decodeProgress({ layout: 0, kills: 0 }).tunnel).toBe(-1);
});

test('Missing progress stops a run without guessing the client version', () => {
    const ctx = { sdk: { getState: () => ({}) } } as unknown as BarrowsContext;
    expect(() => progress(ctx)).toThrow('missing Barrows progress');
    expect(() => progress(ctx)).toThrow('layout and kills');
    const partial = { sdk: { getState: () => ({ barrows: { kills: 0 } }) } } as unknown as BarrowsContext;
    expect(() => progress(partial)).toThrow('missing Barrows progress (layout)');
    const invalid = { sdk: { getState: () => ({ browserRevision: '1234abcd', barrows: { layout: 0, kills: 1.5 } }) } } as unknown as BarrowsContext;
    expect(() => progress(invalid)).toThrow('Browser 1234abcd is missing Barrows progress (kills)');
});
