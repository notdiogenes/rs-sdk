import { expect, test } from 'bun:test';
import { carriedWeightGrams, itemWeightGrams, observedWeightGrams } from '../item-weight';

const item = (id: number, count = 1) => ({ id, count });

test('weight mirrors server grams, worn variants, certificates and stackable exemption', () => {
    expect(itemWeightGrams(88)).toBe(340);
    expect(itemWeightGrams(89)).toBe(-4535);
    expect(itemWeightGrams(385)).toBe(650);
    expect(carriedWeightGrams([item(864, 200), item(78, 500), item(7, 200), item(385, 3)], [item(89)])).toBe(-2585);
});

test('zero kilogram packet represents either sign; reject unknown or mismatched metadata', () => {
    const inventory = [item(855), item(385, 3), item(225, 20), item(86)];
    expect(observedWeightGrams(inventory, [item(89)], 0)).toBe(-621);
    expect(observedWeightGrams([item(385)], [], 0)).toBe(650);
    expect(observedWeightGrams(inventory, [item(89)], 1)).toBeUndefined();
    expect(observedWeightGrams([item(999999)], [], 0)).toBeUndefined();
    expect(observedWeightGrams(inventory, [item(89)], undefined)).toBeUndefined();
});

test('committed weight metadata matches current server object definitions', () => {
    const result = Bun.spawnSync([process.execPath, new URL('../generate-item-weights.ts', import.meta.url).pathname, '--check']);
    expect(result.exitCode).toBe(0);
});
