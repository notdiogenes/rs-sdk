// Run with compact-sdk.sh. Use actual release modules on both sides of the comparison.
import * as stream from '../../sdk/state-stream';
import { expandNativeTick } from '../../server/webclient/src/lite/native-patches';
import { deepStrictEqual } from 'node:assert/strict';
import type { BotWorldState } from '../../server/webclient/src/bot/types';

const dir = Bun.argv[2]!;
const versions = [
    { stream: await import(dir + '/sdk/state-stream.ts') as typeof stream,
      expand: (await import(dir + '/server/webclient/src/lite/native-patches.ts')).expandNativeTick as typeof expandNativeTick },
    { stream, expand: expandNativeTick }
];

function replay(version: typeof versions[number], lines: string[], expected?: string[]) {
    const publisher = new version.stream.StatePublisher(true, true, true);
    const receiver = new version.stream.StateReceiver<BotWorldState>();
    let last: BotWorldState | undefined, delivered: BotWorldState | null = null;
    let bytes = 0;
    for (const [i, line] of lines.entries()) {
        const input = JSON.parse(line);
        last = input.state ?? version.expand(last!, input);
        const frame = structuredClone(publisher.next(last!, true));
        if (frame.type === 'state') {
            delivered = frame.state as BotWorldState;
            receiver.snapshot(frame.sequence, delivered);
        } else {
            delivered = receiver.patch(delivered, frame, () => { throw Error('Unexpected resync'); });
            if (expected) bytes += Buffer.byteLength(JSON.stringify(frame));
        }
        if (expected) {
            const full = JSON.parse(expected[i]!);
            deepStrictEqual(last, full);
            deepStrictEqual(delivered, full);
        }
    }
    return Math.round(bytes / (lines.length - 1));
}

for (const count of [33, 84]) {
    const load = async (name: string) => (await Bun.file(dir + '/' + name + '-' + count + '.jsonl').text()).trim().split('\n');
    const lines = await load('players'), expected = await load('world');
    if (lines.length !== 150 || lines.length !== expected.length) throw Error('Incomplete replay');
    const patchBytes = versions.map(v => replay(v, lines, expected));
    const times: number[][] = [[], []];
    for (let round = 0; round < 9; round++) for (const index of round % 2 ? [1, 0] : [0, 1]) {
        const start = process.cpuUsage();
        for (let n = 0; n < 14; n++) replay(versions[index]!, lines);
        const cpu = process.cpuUsage(start);
        if (round >= 2) times[index]!.push((cpu.user + cpu.system) / 1000 / lines.length);
    }
    console.log({ players: count, ticks: lines.length, patchBytes, medianCpuMsPer14: times.map(t => t.sort((a,b) => a-b)[3]) });
}
