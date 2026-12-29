import { expect, test } from 'bun:test';
import { createSaveData } from './utils/save-generator';

test('a checkpoint save preserves Regicide progress at varp 328', () => {
    const save = createSaveData({ varps: { 165: 29, 328: 9 } });
    const view = new DataView(save.buffer, save.byteOffset, save.byteLength);
    const varpCountOffset = 28 + 21 * 5; // Legacy header followed by 21 skill records.
    const varpOffset = varpCountOffset + 2;

    expect(view.getUint16(varpCountOffset)).toBe(1005);
    expect(view.getInt32(varpOffset + 1004 * 4)).toBe(1);
    expect(view.getInt32(varpOffset + 165 * 4)).toBe(29);
    expect(view.getInt32(varpOffset + 281 * 4)).toBe(1000);
    expect(view.getInt32(varpOffset + 328 * 4)).toBe(9);
});

test('a legacy save can request migration and preserve later variables', () => {
    const save = createSaveData({ varps: { 1004: 0, 1010: 42 } });
    const view = new DataView(save.buffer, save.byteOffset, save.byteLength);
    const count = 28 + 21 * 5;
    expect(view.getUint16(count)).toBe(1011);
    expect(view.getInt32(count + 2 + 1004 * 4)).toBe(0);
    expect(view.getInt32(count + 2 + 1010 * 4)).toBe(42);
});
