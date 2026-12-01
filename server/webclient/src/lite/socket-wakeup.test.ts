import './dom-shim.js';
import { expect, test } from 'bun:test';
import ClientStream from '#/io/ClientStream.js';
import ClientPlayer from '#/dash3d/ClientPlayer.js';
import Packet from '#/io/Packet.js';
import { ServerProt } from '#/io/ServerProt.js';
import { LiteClient } from './LiteClient.js';
import { dispatch } from './protocol/incoming.js';
import { startLitePacketLoop } from './session.js';

class GameSocket {
    onmessage?: (event: MessageEvent) => void;
    close() {}

    receive(...bytes: number[]) {
        this.onmessage?.(new MessageEvent('message', { data: Uint8Array.from(bytes).buffer }));
    }
}

test('PLAYER_INFO publishes the decoded local tile before the packet drain ends', () => {
    const player = new ClientPlayer();
    player.teleport(true, 12, 7);
    const client: LiteClient = Object.assign(Object.create(LiteClient.prototype), {
        localPlayer: player, mapBuildBaseX: 2550, mapBuildBaseZ: 3350,
        playerCount: 0, entityRemovalIds: [], entityUpdateIds: [], activate() {},
    });
    const positions: number[][] = [];
    client.setOnGameTickCallback(() => positions.push([player.x >> 7, player.z >> 7]));
    // Local player changed, walked east, no extended block, no other players.
    const payload = Uint8Array.of(0b10110000, 0);
    dispatch(client, ServerProt.PLAYER_INFO, new Packet(payload), payload.length);
    expect(positions).toEqual([[13, 7]]);
});

test('socket wakeup resumes a split NPC packet without waiting for another client cycle', async () => {
    const socket = new GameSocket();
    const stream = new ClientStream(socket as unknown as WebSocket);
    stream.enableReceiveTiming();
    const connection = {
        stream, in: Packet.alloc(1), out: Packet.alloc(1), randomIn: { nextInt: 0 },
        get isClosed() { return stream.isClosed; },
        close: () => stream.close(), flush() {},
    };
    // An empty scene can exercise the real packet decoder without game assets.
    const client: LiteClient = Object.assign(Object.create(LiteClient.prototype), {
        conn: connection, ingame: true, loggedOut: false, packetsReceived: 0, ptype: -1,
        npcCount: 0, playerCount: 0, npcIds: [], npc: [],
        entityRemovalIds: [], entityUpdateIds: [], activate() {},
    });
    const firstCycle = Promise.withResolvers<void>();
    const firstFragment = Promise.withResolvers<void>();
    const npcUpdates = Promise.withResolvers<void>();
    let cycles = 0;
    let updates = 0;
    let readers = 0;
    const receivedAt: (number | undefined)[] = [];
    const pumpPackets = client.pumpPackets.bind(client);
    client.pumpPackets = async () => {
        expect(++readers).toBe(1);
        try {
            await pumpPackets();
            if (client.ptype === ServerProt.NPC_INFO) firstFragment.resolve();
        } finally {
            readers--;
        }
    };
    client.tickCycle = () => {
        cycles++;
        firstCycle.resolve();
    };
    client.setOnNpcUpdateCallback(() => {
        receivedAt.push(client.npcPacketReceivedAt);
        if (++updates === 2) npcUpdates.resolve();
    });
    const session = startLitePacketLoop(client, connection, { username: 'wake-test', socketWakeup: true });
    try {
        await firstCycle.promise;
        socket.receive(ServerProt.NPC_INFO, 0);
        await firstFragment.promise;
        expect(updates).toBe(0);
        socket.receive(1);
        const beforePayload = performance.now();
        socket.receive(0, ServerProt.NPC_INFO, 0, 1, 0);
        const afterPayload = performance.now();
        await npcUpdates.promise;
        expect(cycles).toBe(1);
        expect(client.packetsReceived).toBe(2);
        expect(receivedAt[0]).toBeGreaterThanOrEqual(beforePayload);
        expect(receivedAt[0]).toBeLessThanOrEqual(afterPayload);
        expect(receivedAt[1]).toBe(receivedAt[0]);
    } finally {
        session.stop();
        await session.stopped;
    }
    expect(await session.stopped).toEqual({ reason: 'stopped' });
    expect(stream.isClosed).toBe(true);
});
