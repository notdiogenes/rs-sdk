// Reference publisher for the Rust integration test. One deterministic cycle
// runs per PLAYER_INFO, followed by the same snap used by LiteClient.pumpPackets.
import { join } from 'node:path';
import '../../webclient/src/lite/dom-shim.js';
import { loadCache } from '../../webclient/src/lite/cache.js';
import { LiteClient } from '../../webclient/src/lite/LiteClient.js';
import type { GameConnection } from '../../webclient/src/lite/net/GameConnection.js';
import { dispatch } from '../../webclient/src/lite/protocol/incoming.js';
import { LocIndex } from '../../webclient/src/lite/world/LocIndex.js';
import Packet from '../../webclient/src/io/Packet.js';
import { ServerProt } from '../../webclient/src/io/ServerProt.js';
import { fixture, type Capture } from './projection-fixture.js';

const [cacheDir, capturePath] = process.argv.slice(2);
const origin = 'http://fixture.invalid';
globalThis.fetch = (async (url: string) => {
    if (url !== origin + '/crc') throw Error('Missing prepared game cache asset: ' + url);
    return new Response(Bun.file(join(cacheDir!, 'crc')));
}) as typeof fetch;
const { checksums } = await loadCache({ origin, cacheDir: cacheDir!, quiet: true });
const locIndex = await LocIndex.load({ origin, cacheDir: cacheDir!, versionlistCrc: checksums[5]!, quiet: true });
const capture: Capture = capturePath ? await Bun.file(capturePath).json() : fixture();
const client = new LiteClient({ connection: { isClosed: false } as GameConnection, locIndex, username: capture.account, password: '' });
console.log(JSON.stringify({ name: capture.account }));
let tick = 0;
for (const frame of capture.frames) {
    const body = Uint8Array.from(Buffer.from(frame.body, 'base64'));
    dispatch(client, frame.opcode, new Packet(body), body.length);
    if (frame.opcode === ServerProt.PLAYER_INFO) {
        client.tickCycle();
        // Tests feed the public post-login dispatcher directly, so snap at the
        // controlled packet-batch boundary as pumpPackets would.
        (client as unknown as { snapEntities(): void }).snapEntities();
        console.log(JSON.stringify({ opcode: frame.opcode, body: [...body], state: client.collectBotState(++tick) }));
    } else {
        console.log(JSON.stringify({ opcode: frame.opcode, body: [...body] }));
    }
}
