import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { createPlayerLocationReader, type PlayerLocationLookup } from '../sdk/player-locations';
import { executeFleetCommand, runManualRecipientTrade } from './dashboard-command-actions';
import type { BotSDK } from '../sdk';
import type { BotActions } from '../sdk/actions';
import type { BotWorldState, InventoryItem, TradeOptions, TradeResult } from '../sdk/types';
import { executionContext } from '../sdk/execution-context';
import { parseFleetCommand, replaceCommandSettings } from './dashboard-commands';

const pirate = { name: 'A Pirate', x: 2740, z: 9510, level: 0 };
const shark = { id: 385, name: 'Shark', slot: 0, count: 1 } as InventoryItem;
const orders = [{ item: '385', quantity: 1, noted: false }];
const catalog = { notes: new Map<number, number>(), stackable: new Set<number>() };

test('world lookup coalesces an in-flight roster read, normalizes names, and does not claim offline after failure', async () => {
    let calls = 0, now = 1000;
    const reader = createPlayerLocationReader((async () => {
        calls++;
        return calls === 1 ? Response.json([pirate]) : new Response(null, { status: 503 });
    }) as typeof fetch, 'https://example.test/playerpositions', () => now);
    const [active, absent] = await Promise.all([reader.getPlayerLocation(' a PIRATE '), reader.getPlayerLocation('Other')]);
    assert.deepEqual(active, { status: 'online', sampledAt: 1000, position: pirate });
    assert.deepEqual(absent, { status: 'offline', sampledAt: 1000 });
    assert.equal(calls, 1);
    now = 2200;
    assert.deepEqual(await reader.getPlayerLocation('A Pirate'), { status: 'unknown' });
    assert.equal(calls, 2);
});

test('malformed world records return unknown instead of reporting a player offline', async () => {
    const reader = createPlayerLocationReader((async () => Response.json([{ ...pirate, level: 9 }])) as typeof fetch);
    assert.deepEqual(await reader.getPlayerLocation(pirate.name), { status: 'unknown' });
});

function fixture(result: TradeResult = { success: true, message: 'Trade complete', partner: pirate.name, gave: [shark], received: [] }) {
    let reachable = false, position = { worldX: 2586, worldZ: 3418, level: 0, isDead: false };
    const travelled: { x: number; z: number; level: number }[] = [];
    const report: string[] = [];
    let offer: TradeOptions | undefined, target: RegExp | undefined, effects = 0, pauses = 0;
    const sdk = {
        getInventory: () => [shark],
        getState: () => ({ inGame: true, player: position, tick: 1, revision: 1, bank: { isOpen: false }, nearbyPlayers: [] }) as unknown as BotWorldState,
        getStateAge: () => 10,
        findNearbyPlayer: () => reachable ? { name: pirate.name, index: 8, x: position.worldX, z: position.worldZ, distance: 1, reachable: true } : null,
    } as unknown as BotSDK;
    const bot = {
        async travelTo(tile: { x: number; z: number; level: number }) {
            travelled.push(tile);
            if (travelled.length === 1) return { success: false, message: 'Destination changed', reason: 'no_path' };
            position = { worldX: tile.x, worldZ: tile.z, level: tile.level, isDead: false };
            reachable = true;
            return { success: true, message: 'Arrived' };
        },
        async trade(pattern: RegExp, options: TradeOptions) { target = pattern; offer = options; return result; },
    } as unknown as BotActions;
    return { giver: { name: 'A Vagrant', sdk, bot }, travelled, report, get offer() { return offer; }, get target() { return target; },
        get effects() { return effects; }, get pauses() { return pauses; }, effect: () => { effects++; },
        pause: async () => { pauses++; }, message: (msg: string) => { report.push(msg); } };
}

test('manual delivery waits for presence, re-queries a moving recipient, and verifies one side of the exact exchange', async () => {
    const f = fixture();
    const moved = { ...pirate, z: 9508 };
    const samples: PlayerLocationLookup[] = [
        { status: 'unknown' }, { status: 'offline', sampledAt: 1 },
        { status: 'online', sampledAt: 2, position: pirate },
        { status: 'online', sampledAt: 3, position: moved },
        { status: 'online', sampledAt: 3, position: moved },
    ];
    const result = await runManualRecipientTrade(f.giver, pirate.name, orders, catalog, f.effect, f.message, f.message,
        async () => samples.shift()!, f.pause);
    assert.equal(result.status, 'succeeded');
    assert.equal(f.pauses, 2);
    assert.deepEqual(f.travelled, [{ x: 2740, z: 9510, level: 0 }, { x: 2740, z: 9508, level: 0 }]);
    assert.equal(f.effects, 1);
    assert.equal(f.target?.test('A Pirate'), true);
    assert.equal(f.target?.test('A Pirate2'), false);
    assert.deepEqual(f.offer?.give, [{ item: 385, amount: 1 }]);
    assert.equal(f.offer?.accept?.([]), true);
    assert.equal(f.offer?.accept?.([shark]), false);
});

test('manual recipient lookup can be stopped without attempting a trade', async () => {
    const f = fixture();
    const controller = new AbortController();
    await assert.rejects(executionContext.run({ signal: controller.signal }, () => runManualRecipientTrade(
        f.giver, pirate.name, orders, catalog, f.effect, f.message, f.message,
        async () => { controller.abort(new Error('Stopped')); return { status: 'unknown' }; }, f.pause)), /Stopped/);
    assert.equal(f.effects, 0);
    assert.equal(f.travelled.length, 0);
});

test('an inaccessible stationary recipient reports the actual failed route without trading', async () => {
    const f = fixture();
    const locate = async (): Promise<PlayerLocationLookup> => ({ status: 'online', sampledAt: 1, position: pirate });
    await assert.rejects(runManualRecipientTrade(f.giver, pirate.name, orders, catalog, f.effect, f.message, f.message, locate, f.pause),
        /Could not reach A Pirate.*Destination changed/);
    assert.equal(f.effects, 0);
    assert.equal(f.travelled.length, 1);
});

test('manual recipient parsing is explicit and does not allow recipient inventory mutation', () => {
    const command = { action: 'trade', partner: pirate.name, items: orders, manualRecipient: true } as const;
    assert.deepEqual(parseFleetCommand(command), command);
    assert.equal(parseFleetCommand({ ...command, bankRecipientItems: true }), null);
    assert.equal(parseFleetCommand({ ...command, manualRecipient: 'true' }), null);
    const managed = parseFleetCommand({ ...command, manualRecipient: false })!;
    assert.equal(managed.action, 'trade');
    assert.throws(() => replaceCommandSettings(parseFleetCommand(command)!, managed), /control mode/);
});

test('manual trade dispatch rejects a recipient profile before connecting to anyone', async () => {
    const result = await executeFleetCommand({ action: 'trade', partner: pirate.name, items: orders, manualRecipient: true },
        [{ name: 'A Vagrant', directory: '/nonexistent' }, { name: pirate.name, directory: '/nonexistent' }],
        { immediate: true, report: () => {}, log: () => {} }, { toolkitPlannerSocket: null });
    assert.equal(result.status, 'failed');
    assert.equal(result.message, 'Manual delivery may control only the sender.');
});
