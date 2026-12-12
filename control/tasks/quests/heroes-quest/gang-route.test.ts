import { expect, test } from 'bun:test';
import { dungeonFixture } from './eel-dungeon-fixture';
import { gangResume } from './gang-route';

const stage4 = "Charlie told me about a secret door into Scarface Pete's";
const stage5 = 'killed Grip and got the Treasure Room key for them';
const stage11 = 'I presented myself to Grip';
const stage12 = 'With the help of a Phoenix Gang member who killed Grip';

function at(worldX: number, worldZ: number, ...items: number[]) {
    const f = dungeonFixture(worldX, worldZ);
    f.pack.splice(0, f.pack.length, ...items);
    const state = f.ctx.sdk.getState();
    if (!state?.player) throw new Error('Expected a visible test player');
    return { ...state, player: state.player };
}

test('reconcile both balances at the trade tiles even when the local inventory already changed', () => {
    expect(gangResume(stage4, at(2785, 3185, 1586))).toBe('side-key');
    expect(gangResume(stage5, at(2785, 3185, 1577))).toBe('receive-candle');
    expect(gangResume(stage12, at(2784, 3185, 1577))).toBe('share-candle');
    expect(gangResume(stage12, at(2784, 3185, 1577, 1577))).toBe('share-candle');
});

test('route from confirmed item and room progress after the exchange', () => {
    expect(gangResume(stage4, at(2793, 3188, 1586))).toBe('side-room');
    expect(gangResume(stage4, at(2780, 3198))).toBe('grip');
    expect(gangResume(stage5, at(2775, 3234, 1577))).toBe('phoenix-return');
    expect(gangResume(stage11, at(2774, 3192))).toBe('misc-key');
    expect(gangResume(stage11, at(2774, 3192, 1586))).toBe('give-key');
    expect(gangResume(stage11, at(2777, 3198))).toBe('keyring');
    expect(gangResume(stage11, at(2777, 3198, 1588))).toBe('treasure');
    expect(gangResume(stage12, at(2775, 3234, 1577))).toBe('black-arm-return');
    expect(gangResume("I gave Straven Scarface Pete's candlestick", at(3246, 9781))).toBe('reward');
    expect(gangResume("I gave Scarface Pete's candlestick to Katrine", at(3186, 3385))).toBe('reward');
    expect(() => gangResume('I have items', at(3186, 3385))).toThrow(/gang assignment/);
});
