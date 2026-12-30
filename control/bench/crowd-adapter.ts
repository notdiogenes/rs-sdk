// bun control/bench/crowd-adapter.ts <old replay directory> <new replay directory>
import { expandNativeTick } from '../../server/webclient/src/lite/native-patches';
import { StatePublisher, applyPatch, expandRows } from '../../sdk/state-stream';
import { deepStrictEqual } from 'node:assert/strict';
import type { BotWorldState } from '../../server/webclient/src/bot/types';

function replay(lines: string[], legacy: boolean, expected?: string[]) {
    const subscriber = new StatePublisher(true, true);
    let previous: BotWorldState | undefined, delivered: object | null = null;
    for (let i = 0; i < lines.length; i++) {
        const msg = JSON.parse(lines[i]!);
        let state = msg.state;
        if (!state && legacy) {
            state = { ...previous, ...msg.patch };
            if (msg.rows && !expandRows(previous!, state, msg.rows, msg.patch, msg.removed ?? [], true)) throw Error('Invalid rows');
            for (const key of msg.removed ?? []) Reflect.deleteProperty(state, key);
        } else if (!state) state = expandNativeTick(previous!, msg);
        previous = state;
        const frame = structuredClone(subscriber.next(state, true));
        delivered = frame.type === 'state' ? frame.state : applyPatch(delivered, i, frame);
        if (!delivered) throw Error('Bad SDK frame');
        if (expected) {
            const full = JSON.parse(expected[i]!);
            deepStrictEqual(state, full);
            deepStrictEqual(delivered, full);
        }
    }
}

for (const count of [33,84]) {
    const load = async (path: string, prefix: string) =>
        (await Bun.file(path + '/' + prefix + '-' + count + '.jsonl').text()).trim().split('\n');
    const [oldDir, newDir] = Bun.argv.slice(2) as [string, string];
    const expected = await load(oldDir, 'world');
    deepStrictEqual(await load(newDir, 'world'), expected);
    const inputs = [await load(oldDir, 'players'), await load(newDir, 'players')];
    const times: number[][] = [[], []];
    for (const [i, lines] of inputs.entries()) {
        if (lines.length !== expected.length || !lines.length) throw Error('Incomplete replay');
        replay(lines, i === 0, expected);
    }
    for (let round = 0; round < 8; round++) for (const i of round % 2 ? [1,0] : [0,1]) {
        const start = process.cpuUsage();
        for (let account = 0; account < 14; account++) replay(inputs[i]!, i === 0);
        const cpu = process.cpuUsage(start);
        if (round) times[i]!.push((cpu.system + cpu.user) / 1000 / expected.length);
    }
    console.log({ players: count, ticks: expected.length, cpuMsPer14: times.map(row => row.sort((a,b)=>a-b)[3]) });
}
