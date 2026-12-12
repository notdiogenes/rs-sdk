import { randomUUID } from 'node:crypto';
import { expect, test } from 'bun:test';
import { dungeonFixture } from './eel-dungeon-fixture';
import { exchange, openHeroesPartner, partnerReader, syncHeroesPartner } from './gang-partner-sync';
import { gangResume } from './gang-route';
import { defeatHeroesGrip } from './phoenix-grip';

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
    expect(gangResume(stage5, at(2780, 3198, 1586))).toBe('grip');
    expect(gangResume(stage5, at(2781, 3196, 1586))).toBe('receive-candle');
    expect(gangResume(stage5, at(2775, 3234, 1577))).toBe('phoenix-return');
    expect(gangResume(stage11, at(2774, 3192))).toBe('misc-key');
    expect(gangResume(stage11, at(2774, 3192, 1586))).toBe('give-key');
    expect(gangResume(stage11, at(2777, 3198))).toBe('keyring');
    expect(gangResume(stage11, at(2777, 3198, 1588))).toBe('keyring');
    expect(gangResume(stage11, at(2775, 3197, 1588))).toBe('keyring');
    expect(gangResume(stage11, at(2774, 3192, 1588))).toBe('treasure');
    expect(gangResume(stage12, at(2775, 3234, 1577))).toBe('black-arm-return');
    expect(gangResume("I gave Straven Scarface Pete's candlestick", at(3246, 9781))).toBe('reward');
    expect(gangResume("I gave Scarface Pete's candlestick to Katrine", at(3186, 3385))).toBe('reward');
    expect(() => gangResume('I have items', at(3186, 3385))).toThrow(/gang assignment/);
});

function clients() {
    const run = randomUUID();
    function client(arm: boolean) {
        const f = dungeonFixture(arm ? 2775 : 2780, arm ? 3197 : 3198);
        const name = arm ? 'BlackArm' : 'Phoenix', other = arm ? 'Phoenix' : 'BlackArm';
        f.pack.push(arm ? 1588 : 1586);
        const original = f.ctx.sdk.getState.bind(f.ctx.sdk);
        const visible = { value: true };
        Object.assign(f.ctx.sdk, { getState: () => ({ ...original(), player: { ...f.player, name },
            nearbyPlayers: visible.value ? [{ name: other }] : [] }) });
        const link = openHeroesPartner(f.ctx, arm ? 'black-arm' : 'phoenix', {
            SERVER: 'test', RS_ACTIVITY_HEROES_PARTNER: other, RS_ACTIVITY_HEROES_RUN: run });
        function arrive() {
            if (arm) f.pack.push(1577, 1577);
            Object.assign(f.player, { worldX: arm ? 2784 : 2785, worldZ: 3185 });
        }
        async function meeting() {
            const current = await partnerReader(f.ctx, link);
            return exchange(f.ctx, current, link, arm ? 'share-candle' : 'receive-candle',
                p => p.signal === (arm ? 'receive-candle' : 'share-candle'), () => {});
        }
        return { ...f, link, arrive, meeting, visible };
    }
    return { arm: client(true), phoenix: client(false) };
}

test('J5 and a recovered ring reconcile at the window without a second fight', async () => {
    const { arm, phoenix } = clients();
    const [defeat, pickup] = await Promise.all([
        defeatHeroesGrip(phoenix.ctx, 5), syncHeroesPartner(arm.ctx, 'keyring-ready')]);
    expect(defeat).toMatchObject({ resumed: true, stage: 5 });
    expect(pickup).toBe('ready');
    expect(phoenix.attacks).toEqual([]);
});

test('a missed drop after restart needs a new lure handshake before either side acts', async () => {
    const { arm, phoenix } = clients();
    arm.pack.splice(arm.pack.indexOf(1588), 1);
    expect(await Promise.all([syncHeroesPartner(arm.ctx, 'cupboard-ready'),
        syncHeroesPartner(phoenix.ctx, 'grip-defeated')])).toEqual(['retry', 'retry']);
    expect(await Promise.all([syncHeroesPartner(arm.ctx, 'cupboard-ready'),
        syncHeroesPartner(phoenix.ctx, 'phoenix-ready')])).toEqual(['ready', 'ready']);
});

for (const side of ['arm', 'phoenix'] as const) {
    test('restart at the window while ' + side + ' waits at the candle meeting', async () => {
        const pair = clients();
        const first = pair[side], late = side === 'arm' ? pair.phoenix : pair.arm;
        first.arrive();
        first.visible.value = late.visible.value = false;
        const read = await partnerReader(first.ctx, first.link);
        first.link.publish(await read(), side === 'arm' ? 'share-candle' : 'receive-candle', 'prior');
        const resumed = async () => {
            if (side === 'arm') expect(await defeatHeroesGrip(late.ctx, 5)).toMatchObject({ resumed: true });
            else expect(await syncHeroesPartner(late.ctx, 'keyring-ready')).toBe('ready');
            // The old notice alone cannot redirect the restarted player.
            expect(late.d.tick).toBeGreaterThan(3);
            late.arrive();
            first.visible.value = late.visible.value = true;
            return late.meeting();
        };
        const delayed = new Promise<void>(resolve => {
            late.d.advance = () => { if (late.d.tick === 4) resolve(); };
        });
        const [a, b] = await Promise.all([delayed.then(first.meeting), resumed()]);
        expect([a.signal, b.signal].sort()).toEqual(['receive-candle', 'share-candle']);
    });
}

test('a stop beyond the initial room still requires the preceding handoff', () => {
    expect(gangResume(stage11, at(2775, 3197), 'keyring')).toBe('cupboard');
    expect(gangResume(stage11, at(2774, 3192), 'cupboard')).toBe('cupboard');
    expect(gangResume(stage11, at(2777, 3198), 'treasure')).toBe('keyring');
    expect(gangResume(stage11, at(2777, 3198, 1588), 'treasure')).toBe('treasure');
    expect(gangResume(stage12, at(2793, 3188, 1577), 'katrine')).toBe('black-arm-return');
});
