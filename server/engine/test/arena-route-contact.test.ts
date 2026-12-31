import { expect, test } from 'bun:test';
import { arenaRouteContact } from '../tools/lockstep/route-progress.js';

test('Arena Escape routing sees incoming hits only within the current round', () => {
    const engaged = arenaRouteContact();
    expect(engaged([])).toBe(false);
    expect(engaged([{ type: 'damage_dealt' }])).toBe(false);
    expect(engaged([{ type: 'damage_taken' }])).toBe(true);
    expect(engaged([])).toBe(true);
    expect(arenaRouteContact()([])).toBe(false);
});
