import { expect, test } from 'bun:test';
import { createSaveData } from './utils/save-generator';

test('a checkpoint save preserves Regicide progress at varp 328', () => {
    const save = createSaveData({ varps: { 165: 29, 328: 9 } });
    const view = new DataView(save.buffer, save.byteOffset, save.byteLength);
    const varpCountOffset = 28 + 21 * 5; // Legacy header followed by 21 skill records.
    const varpOffset = varpCountOffset + 2;

    expect(view.getUint16(varpCountOffset)).toBe(329);
    expect(view.getInt32(varpOffset + 165 * 4)).toBe(29);
    expect(view.getInt32(varpOffset + 281 * 4)).toBe(1000);
    expect(view.getInt32(varpOffset + 328 * 4)).toBe(9);
});
