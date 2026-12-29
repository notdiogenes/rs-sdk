// Deterministic post-login RS289 payloads. No sockets or accounts are used.
import { ServerProt as P } from '../../webclient/src/io/ServerProt.js';

export type Frame = { opcode: number; body: string };
export type Capture = { account: string; frames: Frame[] };

function short(value: number): number[] {
    return [(value >>> 8) & 255, value & 255];
}

function bits(fields: Array<[number, number]>): number[] {
    const result: number[] = [];
    let bit = 0;
    for (const [width, value] of fields) {
        for (let i = width - 1; i >= 0; i--, bit++) {
            const byte = bit >> 3;
            result[byte] = (result[byte] ?? 0) | (((value >>> i) & 1) << (7 - (bit % 8)));
        }
    }
    return result;
}

function appearance(name: string, weapon?: number): number[] {
    let encoded = 0n;
    for (const c of name.toLowerCase()) encoded = 37n * encoded + BigInt(c.charCodeAt(0) - 96);
    const nameBytes = Buffer.alloc(8);
    nameBytes.writeBigUInt64BE(encoded);
    // gender, headicons, 12 equipment kits, 5 colors, 7 sequence IDs,
    // base-37 name, combat and total level.
    return [
        0,
        2,
        0,
        0,
        0,
        ...(weapon === undefined ? [0] : short(512 + weapon)),
        ...Array(8 + 5).fill(0),
        ...Array(14).fill(255),
        ...nameBytes,
        12,
        0,
        0,
    ];
}

export function fixture(): Capture {
    const frames: Frame[] = [];
    function send(opcode: number, bytes: number[] = []): void {
        frames.push({ opcode, body: Buffer.from(bytes).toString('base64') });
    }
    const text = (id: number, message: string) => send(P.IF_SETTEXT, [...short(id), ...Buffer.from(message), 10]);
    function inventory(id: number, slots: Array<[number, number]>): void {
        const entries = slots.flatMap(([obj, n]) => [...short(obj + 1), ...(n < 255 ? [n] : [255, ...short(n >>> 16), ...short(n)])]);
        send(P.UPDATE_INV_FULL, [...short(id), ...short(slots.length), ...entries]);
    }
    const endTick = () =>
        send(
            P.PLAYER_INFO,
            bits([
                [1, 0],
                [8, 1],
                [1, 0],
            ]),
        );
    const modal = (id: number) => send(P.IF_OPENMAIN, short(id));

    send(P.UPDATE_PID, [0, 1, 1]);
    send(P.REBUILD_NORMAL, [...short(386), ...short(388)]);
    for (const [id, level] of [
        [0, 1],
        [3, 10],
        [5, 1],
    ])
        send(P.UPDATE_STAT, [id, 0, 0, 0, 0, level]);
    send(P.UPDATE_RUNENERGY, [99]);
    send(P.MESSAGE_GAME, [...Buffer.from('Welcome.'), 10]);
    const self = appearance('Fixture');
    send(P.PLAYER_INFO, [
        ...bits([
            [1, 1],
            [2, 3],
            [2, 0],
            [7, 54],
            [7, 50],
            [1, 1],
            [1, 1],
            [8, 0],
            [11, 2047],
        ]),
        1,
        self.length,
        ...self,
    ]);

    // Two NPCs at distinct distances; one multi-tile with a hit/target mask.
    send(P.NPC_INFO, [
        ...bits([
            [8, 0],
            [14, 400],
            [11, 50],
            [5, 1],
            [5, 0],
            [1, 1],
            [1, 1],
            [14, 12],
            [11, 945],
            [5, 2],
            [5, 1],
            [1, 1],
            [1, 0],
            [14, 16383],
        ]),
        0x14,
        ...short(32770),
        5,
        1,
        17,
        20,
    ]);
    send(P.UPDATE_ZONE_PARTIAL_FOLLOWS, [48, 48]);
    send(P.OBJ_ADD, [0x62, ...short(995), ...short(12)]);
    send(P.OBJ_ADD, [0x62, ...short(1277), ...short(1)]);
    send(P.LOC_ADD_CHANGE, [0x52, (10 << 2) | 1, ...short(2091)]);
    inventory(3214, [
        [995, 7000],
        [1277, 1],
    ]);
    inventory(1688, [
        [-1, 0],
        [-1, 0],
        [-1, 0],
        [1277, 1],
    ]);
    send(P.IF_OPENCHAT, short(2459));
    text(2461, 'Tell me about the island.');
    text(2462, 'I have to go.');
    const visitor = appearance('Visitor', 1277);
    send(P.PLAYER_INFO, [
        ...bits([
            [1, 0],
            [8, 0],
            [11, 72],
            [5, 1],
            [5, 1],
            [1, 1],
            [1, 1],
            [11, 2047],
        ]),
        1,
        visitor.length,
        ...visitor,
    ]);
    text(2461, 'What else can I do?');
    endTick();
    // Replay the actual puzzle components, then change an answer without reopening it.
    send(P.IF_SETICON, [...short(12855), 6]);
    modal(30820);
    for (const [id, model] of [[30822, 6716], [30823, 6717], [30824, 6718], [30827, 6713], [30828, 6714], [30829, 6715]]) {
        send(P.IF_SETMODEL, [...short(id), ...short(model)]);
    }
    endTick();
    send(P.IF_SETICON, [...short(1151), 6]);
    send(P.IF_SETMODEL, [...short(30827), ...short(6715)]);
    endTick();
    modal(3824);
    text(3901, 'General Store');
    inventory(3900, [
        [1277, 3],
        [995, 60],
    ]);
    inventory(3823, [[1277, 1]]);
    send(P.OBJ_ADD, [0x52, ...short(995), 0, 0]);
    endTick();
    modal(5292);
    inventory(5382, [
        [995, 500000],
        [1277, 1],
    ]);
    send(P.VARP_SMALL, [...short(115), 1]);
    endTick();
    modal(3323);
    text(3417, 'Trading With: Visitor');
    text(3431, 'Other player has accepted.');
    inventory(3415, [[995, 200]]);
    inventory(3416, [[1277, 1]]);
    endTick();
    modal(3443);
    inventory(3531, [[995, 200]]);
    inventory(3532, [[1277, 1]]);
    endTick();
    send(P.UPDATE_INV_STOP_TRANSMIT, short(5382));
    send(P.IF_CLOSE);
    send(P.UPDATE_ZONE_FULL_FOLLOWS, [48, 48]);
    send(P.MESSAGE_GAME, [...Buffer.from('Ready.'), 10]);
    send(
        P.NPC_INFO,
        bits([
            [8, 2],
            [1, 1],
            [2, 3],
            [1, 1],
            [2, 3],
        ]),
    );
    send(
        P.PLAYER_INFO,
        bits([
            [1, 0],
            [8, 1],
            [1, 1],
            [2, 3],
        ]),
    );
    return { account: 'Fixture', frames };
}
